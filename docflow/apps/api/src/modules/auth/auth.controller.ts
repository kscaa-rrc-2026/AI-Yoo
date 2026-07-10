import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  AuthenticatedUser,
  SessionSummary,
  TokenPair,
  TwoFactorSetupResponse,
  UserSummary,
} from '@docflow/shared-types';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthService } from './services/auth.service';
import { TokensService } from './services/tokens.service';
import { UsersService } from './services/users.service';
import {
  ChangePasswordDto,
  LoginDto,
  RefreshDto,
  VerifyTwoFactorDto,
} from './dto/auth.dto';

function ctxFrom(req: Request) {
  return {
    userAgent: req.headers['user-agent'] ?? null,
    ipAddress: req.ip ?? null,
  };
}

/** Session/identity endpoints for both portals (spec 3.1). */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokensService,
    private readonly users: UsersService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Req() req: Request): Promise<TokenPair> {
    return this.auth.login(dto, ctxFrom(req));
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto, @Req() req: Request): Promise<TokenPair> {
    return this.auth.refresh(dto.refreshToken, ctxFrom(req));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.auth.logout(user);
  }

  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser): Promise<UserSummary> {
    const entity = await this.users.getOrThrow(user.id);
    return UsersService.toSummary(entity);
  }

  @Post('change-password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    await this.auth.changePassword(user.id, dto.currentPassword, dto.newPassword);
  }

  // ---- Two-factor (staff) ----

  @Post('2fa/setup')
  @HttpCode(200)
  beginTwoFactor(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<TwoFactorSetupResponse> {
    return this.auth.beginTwoFactorSetup(user.id);
  }

  @Post('2fa/confirm')
  @HttpCode(204)
  async confirmTwoFactor(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: VerifyTwoFactorDto,
  ): Promise<void> {
    await this.auth.confirmTwoFactor(user.id, dto.totpCode, user);
  }

  // ---- Device-aware sessions (spec 3.3) ----

  @Get('sessions')
  async listSessions(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<SessionSummary[]> {
    const sessions = await this.tokens.listActiveSessions(user.id);
    const now = Date.now();
    return sessions
      .filter((s) => !s.revokedAt && s.expiresAt.getTime() > now)
      .map((s) => ({
        id: s.id,
        createdAt: s.createdAt.toISOString(),
        lastUsedAt: s.lastUsedAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        userAgent: s.userAgent,
        ipAddress: s.ipAddress,
        current: s.id === user.sessionId,
      }));
  }

  @Post('sessions/logout-others')
  @HttpCode(200)
  async logoutOthers(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{ revoked: number }> {
    const revoked = await this.tokens.revokeAllExcept(user.id, user.sessionId);
    return { revoked };
  }
}
