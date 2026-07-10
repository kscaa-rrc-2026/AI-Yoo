import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import {
  ActorSource,
  JwtAccessPayload,
  TokenPair,
  UserType,
} from '@docflow/shared-types';
import { loadConfig } from '../../../config/configuration';
import { SessionEntity } from '../entities/session.entity';
import { UserEntity } from '../entities/user.entity';

interface IssueContext {
  userAgent?: string | null;
  ipAddress?: string | null;
  stepUp?: boolean;
}

/**
 * Issues, refreshes, and revokes tokens. The access token is short-lived; the
 * refresh token (hashed in the sessions table) defines the 8-hour session window
 * and powers the device-aware session list (spec 3.1, 3.3).
 */
@Injectable()
export class TokensService {
  private readonly cfg = loadConfig();

  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(SessionEntity)
    private readonly sessions: Repository<SessionEntity>,
  ) {}

  private accessTtlSeconds(): number {
    return this.durationToSeconds(this.cfg.jwt.accessTtl);
  }

  private refreshTtlSeconds(): number {
    return this.durationToSeconds(this.cfg.jwt.refreshTtl);
  }

  /** Creates a new session + token pair for a freshly authenticated user. */
  async issueForUser(user: UserEntity, ctx: IssueContext): Promise<TokenPair> {
    const now = Date.now();
    const expiresAt = new Date(now + this.refreshTtlSeconds() * 1000);

    const rawRefresh = crypto.randomBytes(48).toString('base64url');
    const session = await this.sessions.save(
      this.sessions.create({
        userId: user.id,
        refreshTokenHash: await bcrypt.hash(rawRefresh, 10),
        userAgent: ctx.userAgent ?? null,
        ipAddress: ctx.ipAddress ?? null,
        stepUpAt: ctx.stepUp ? new Date(now) : null,
        expiresAt,
        lastUsedAt: new Date(now),
      }),
    );

    return this.signPair(user, session.id, rawRefresh, ctx.stepUp ? now : undefined);
  }

  /**
   * Rotates a refresh token: validates it against its session, invalidates the old
   * one (rotation), and issues a new pair. Reuse of a rotated token fails closed.
   */
  async rotate(
    rawRefresh: string,
    ctx: IssueContext & { userResolver: (userId: string) => Promise<UserEntity> },
  ): Promise<TokenPair> {
    const decoded = this.safeVerifyRefresh(rawRefresh);
    const session = await this.sessions.findOne({ where: { id: decoded.sid } });
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() < Date.now()
    ) {
      throw new UnauthorizedException('Session expired or revoked');
    }

    const opaque = decoded.opaque;
    const matches = await bcrypt.compare(opaque, session.refreshTokenHash);
    if (!matches) {
      // Token reuse / theft signal — revoke the whole session defensively.
      session.revokedAt = new Date();
      await this.sessions.save(session);
      throw new UnauthorizedException('Invalid refresh token');
    }

    const user = await ctx.userResolver(decoded.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User inactive');
    }

    const newRaw = crypto.randomBytes(48).toString('base64url');
    session.refreshTokenHash = await bcrypt.hash(newRaw, 10);
    session.lastUsedAt = new Date();
    if (ctx.ipAddress) session.ipAddress = ctx.ipAddress;
    if (ctx.userAgent) session.userAgent = ctx.userAgent;
    await this.sessions.save(session);

    const stepUpAt = session.stepUpAt ? session.stepUpAt.getTime() : undefined;
    return this.signPair(user, session.id, newRaw, stepUpAt);
  }

  async revokeSession(sessionId: string, userId: string): Promise<void> {
    await this.sessions.update(
      { id: sessionId, userId },
      { revokedAt: new Date() },
    );
  }

  /** "Log out other sessions" (spec 3.3) — revokes every session except the current one. */
  async revokeAllExcept(userId: string, keepSessionId: string): Promise<number> {
    const active = await this.sessions.find({
      where: { userId, revokedAt: undefined },
    });
    let revoked = 0;
    const now = new Date();
    for (const s of active) {
      if (s.id !== keepSessionId && !s.revokedAt) {
        s.revokedAt = now;
        await this.sessions.save(s);
        revoked++;
      }
    }
    return revoked;
  }

  async listActiveSessions(userId: string): Promise<SessionEntity[]> {
    return this.sessions.find({
      where: { userId },
      order: { lastUsedAt: 'DESC' },
    });
  }

  async purgeExpired(): Promise<void> {
    await this.sessions.delete({ expiresAt: LessThan(new Date()) });
  }

  private signPair(
    user: UserEntity,
    sessionId: string,
    rawRefreshOpaque: string,
    stepUpAt?: number,
  ): TokenPair {
    const accessPayload: JwtAccessPayload = {
      sub: user.id,
      userType: user.userType,
      role: user.role,
      clientId: user.clientId,
      sid: sessionId,
      stepUpAt: stepUpAt ? Math.floor(stepUpAt / 1000) : undefined,
    };
    const accessToken = this.jwt.sign(accessPayload, {
      secret: this.cfg.jwt.accessSecret,
      expiresIn: this.cfg.jwt.accessTtl,
    });
    // The refresh token binds the opaque secret to its session id, signed so a
    // tampered session id is rejected before any DB hit.
    const refreshToken = this.jwt.sign(
      { sub: user.id, sid: sessionId, opaque: rawRefreshOpaque },
      { secret: this.cfg.jwt.refreshSecret, expiresIn: this.cfg.jwt.refreshTtl },
    );

    return {
      accessToken,
      refreshToken,
      mustChangePassword: user.mustChangePassword,
      expiresIn: this.accessTtlSeconds(),
    };
  }

  private safeVerifyRefresh(token: string): {
    sub: string;
    sid: string;
    opaque: string;
  } {
    try {
      return this.jwt.verify(token, { secret: this.cfg.jwt.refreshSecret });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  /** Resolves the ActorSource for a user type — used when writing audit rows. */
  static sourceFor(userType: UserType): ActorSource {
    return userType === UserType.STAFF
      ? ActorSource.STAFF_PORTAL
      : ActorSource.CLIENT_PORTAL;
  }

  private durationToSeconds(duration: string): number {
    const match = /^(\d+)([smhd])$/.exec(duration.trim());
    if (!match) {
      const asNumber = Number(duration);
      if (!Number.isNaN(asNumber)) return asNumber;
      throw new Error(`Invalid duration format: ${duration}`);
    }
    const value = parseInt(match[1], 10);
    const unit = match[2];
    const multipliers: Record<string, number> = {
      s: 1,
      m: 60,
      h: 3600,
      d: 86400,
    };
    return value * multipliers[unit];
  }
}
