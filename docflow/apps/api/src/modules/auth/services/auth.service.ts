import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AdminAuditAction,
  AuthenticatedUser,
  ProvisionClientAccountResponse,
  TokenPair,
  TwoFactorSetupResponse,
  UserRole,
  UserType,
} from '@docflow/shared-types';
import { loadConfig } from '../../../config/configuration';
import { UserEntity } from '../entities/user.entity';
import { AuditService } from './audit.service';
import { PasswordService } from './password.service';
import { TokensService } from './tokens.service';
import { TotpService } from './totp.service';
import { UsersService } from './users.service';
import {
  CreateStaffUserDto,
  LoginDto,
  ProvisionClientAccountDto,
} from '../dto/auth.dto';

interface RequestContext {
  userAgent?: string | null;
  ipAddress?: string | null;
}

/**
 * Orchestrates the two login flows and the full account lifecycle (spec 3.1, 3.3).
 * All state transitions that matter to a peer reviewer are written to admin_audit_log.
 */
@Injectable()
export class AuthService {
  private readonly policy = loadConfig().policy;

  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly totp: TotpService,
    private readonly tokens: TokensService,
    private readonly audit: AuditService,
  ) {}

  // ---- Login -------------------------------------------------------------

  async login(dto: LoginDto, ctx: RequestContext): Promise<TokenPair> {
    const user = await this.users.findByEmail(dto.email);
    // Uniform failure to avoid leaking which emails exist; still run a compare below
    // for staff/clients that exist so timing is broadly similar.
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    this.assertNotLocked(user);

    if (!user.isActive) {
      throw new UnauthorizedException('Account is deactivated');
    }

    const passwordOk = await this.passwords.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordOk) {
      await this.registerFailedAttempt(user);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Temporary password that has expired can never be used to log in (spec 3.3).
    if (
      user.mustChangePassword &&
      user.tempPasswordExpiresAt &&
      user.tempPasswordExpiresAt.getTime() < Date.now()
    ) {
      throw new UnauthorizedException(
        'Temporary password has expired — ask your firm contact to re-issue one',
      );
    }

    // Staff: mandatory TOTP 2FA once enabled (spec 3.1). Before 2FA is set up
    // (first staff login), the user is allowed in only to reach the 2FA-setup flow.
    if (user.userType === UserType.STAFF && user.twoFactorEnabled) {
      if (!dto.totpCode || !this.totp.verify(dto.totpCode, user.totpSecret!)) {
        await this.registerFailedAttempt(user);
        throw new UnauthorizedException('Invalid or missing 2FA code');
      }
    }

    await this.resetFailedAttempts(user);
    user.lastLoginAt = new Date();
    await this.users.save(user);

    return this.tokens.issueForUser(user, {
      userAgent: ctx.userAgent,
      ipAddress: ctx.ipAddress,
      stepUp: true, // a fresh full login satisfies step-up
    });
  }

  async refresh(refreshToken: string, ctx: RequestContext): Promise<TokenPair> {
    return this.tokens.rotate(refreshToken, {
      userAgent: ctx.userAgent,
      ipAddress: ctx.ipAddress,
      userResolver: (id) => this.users.getOrThrow(id),
    });
  }

  async logout(user: AuthenticatedUser): Promise<void> {
    await this.tokens.revokeSession(user.sessionId, user.id);
  }

  // ---- Staff account creation (admin only) -------------------------------

  async createStaffUser(
    dto: CreateStaffUserDto,
    actor: AuthenticatedUser,
  ): Promise<ProvisionClientAccountResponse> {
    await this.users.assertEmailAvailable(dto.email);

    const tempPassword = this.passwords.generateTemporaryPassword();
    const expiresAt = this.tempPasswordExpiry();
    const user = await this.users.create({
      email: dto.email,
      fullName: dto.fullName,
      passwordHash: await this.passwords.hash(tempPassword),
      userType: UserType.STAFF,
      role: dto.role,
      clientId: null,
      mustChangePassword: true,
      tempPasswordExpiresAt: expiresAt,
      // 2FA is mandatory but is set up by the staff member on first login.
      twoFactorEnabled: false,
    });

    await this.audit.record({
      action: AdminAuditAction.USER_CREATED,
      actorUserId: actor.id,
      targetUserId: user.id,
      metadata: { role: dto.role, userType: UserType.STAFF },
      ipAddress: null,
    });

    return {
      userId: user.id,
      email: user.email,
      temporaryPassword: tempPassword,
      temporaryPasswordExpiresAt: expiresAt.toISOString(),
    };
  }

  // ---- Client provisioning (staff only, no self-signup — spec 3.1) -------

  async provisionClientAccount(
    dto: ProvisionClientAccountDto,
    actor: AuthenticatedUser,
  ): Promise<ProvisionClientAccountResponse> {
    await this.users.assertEmailAvailable(dto.email);

    if (dto.role === UserRole.CLIENT_DELEGATE && !dto.delegateEngagementId) {
      throw new BadRequestException(
        'A delegate account requires delegateEngagementId (upload-only scope)',
      );
    }

    const tempPassword = this.passwords.generateTemporaryPassword();
    const expiresAt = this.tempPasswordExpiry();
    const user = await this.users.create({
      email: dto.email,
      fullName: dto.fullName,
      passwordHash: await this.passwords.hash(tempPassword),
      userType: UserType.CLIENT,
      role: dto.role,
      clientId: dto.clientId,
      delegateEngagementId: dto.delegateEngagementId ?? null,
      mustChangePassword: true, // must change on first login (spec 3.1)
      tempPasswordExpiresAt: expiresAt,
      twoFactorEnabled: false, // clients have no 2FA (spec 3.1)
    });

    await this.audit.record({
      action: AdminAuditAction.CLIENT_PROVISIONED,
      actorUserId: actor.id,
      targetUserId: user.id,
      metadata: { clientId: dto.clientId, role: dto.role },
    });

    // The temp password is returned ONCE for the staff member to deliver out-of-band;
    // the system itself has no channel to send it (spec 3.1).
    return {
      userId: user.id,
      email: user.email,
      temporaryPassword: tempPassword,
      temporaryPasswordExpiresAt: expiresAt.toISOString(),
    };
  }

  // ---- Password lifecycle ------------------------------------------------

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.users.getOrThrow(userId);
    const ok = await this.passwords.compare(currentPassword, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    this.passwords.assertMeetsPolicy(newPassword);
    if (await this.passwords.compare(newPassword, user.passwordHash)) {
      throw new BadRequestException(
        'New password must differ from the current one',
      );
    }

    user.passwordHash = await this.passwords.hash(newPassword);
    user.mustChangePassword = false;
    user.tempPasswordExpiresAt = null;
    await this.users.save(user);
  }

  /** Staff-assisted reset (spec 3.1): staff issues a new temp password, delivered out-of-band. */
  async resetPasswordByStaff(
    targetUserId: string,
    actor: AuthenticatedUser,
  ): Promise<ProvisionClientAccountResponse> {
    const target = await this.users.getOrThrow(targetUserId);

    const tempPassword = this.passwords.generateTemporaryPassword();
    const expiresAt = this.tempPasswordExpiry();
    target.passwordHash = await this.passwords.hash(tempPassword);
    target.mustChangePassword = true;
    target.tempPasswordExpiresAt = expiresAt;
    target.failedLoginAttempts = 0;
    target.lockedUntil = null;
    await this.users.save(target);

    // Revoke every existing session so an old device can't ride the previous password.
    await this.tokens.revokeAllExcept(target.id, '');

    await this.audit.record({
      action: AdminAuditAction.PASSWORD_RESET,
      actorUserId: actor.id,
      targetUserId: target.id,
      metadata: { userType: target.userType },
    });

    return {
      userId: target.id,
      email: target.email,
      temporaryPassword: tempPassword,
      temporaryPasswordExpiresAt: expiresAt.toISOString(),
    };
  }

  // ---- Two-factor (staff) ------------------------------------------------

  /** Step 1: generate a secret + QR URL. Not yet enabled until a code is verified. */
  async beginTwoFactorSetup(userId: string): Promise<TwoFactorSetupResponse> {
    const user = await this.users.getOrThrow(userId);
    if (user.userType !== UserType.STAFF) {
      throw new ForbiddenException('2FA applies to staff accounts only');
    }
    const secret = this.totp.generateSecret();
    user.totpSecret = secret;
    await this.users.save(user);
    return {
      otpauthUrl: this.totp.buildOtpauthUrl(user.email, secret),
      secret,
    };
  }

  /** Step 2: verify a code against the pending secret and switch 2FA on. */
  async confirmTwoFactor(
    userId: string,
    code: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const user = await this.users.getOrThrow(userId);
    if (!user.totpSecret) {
      throw new BadRequestException('Start 2FA setup first');
    }
    if (!this.totp.verify(code, user.totpSecret)) {
      throw new UnauthorizedException('Invalid 2FA code');
    }
    user.twoFactorEnabled = true;
    await this.users.save(user);
    await this.audit.record({
      action: AdminAuditAction.TWO_FACTOR_ENABLED,
      actorUserId: actor.id,
      targetUserId: user.id,
    });
  }

  // ---- Lockout helpers (spec 3.3) ----------------------------------------

  private assertNotLocked(user: UserEntity): void {
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new UnauthorizedException(
        'Account temporarily locked due to failed attempts — try again later',
      );
    }
  }

  private async registerFailedAttempt(user: UserEntity): Promise<void> {
    user.failedLoginAttempts += 1;
    if (user.failedLoginAttempts >= this.policy.maxFailedLogins) {
      user.lockedUntil = new Date(
        Date.now() + this.policy.lockoutMinutes * 60_000,
      );
      user.failedLoginAttempts = 0;
    }
    await this.users.save(user);
  }

  private async resetFailedAttempts(user: UserEntity): Promise<void> {
    if (user.failedLoginAttempts !== 0 || user.lockedUntil) {
      user.failedLoginAttempts = 0;
      user.lockedUntil = null;
    }
  }

  private tempPasswordExpiry(): Date {
    return new Date(
      Date.now() + this.policy.tempPasswordTtlDays * 24 * 60 * 60 * 1000,
    );
  }
}
