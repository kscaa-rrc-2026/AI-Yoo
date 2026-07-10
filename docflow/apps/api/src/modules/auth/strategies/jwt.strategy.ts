import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import {
  AuthenticatedUser,
  JwtAccessPayload,
} from '@docflow/shared-types';
import { loadConfig } from '../../../config/configuration';
import { UsersService } from '../services/users.service';
import { permissionsForRole } from '../rbac';
import { TokensService } from '../services/tokens.service';

/**
 * Validates the access token and materialises AuthenticatedUser. Re-checks the DB so
 * a deactivated user or a revoked session cannot keep acting on a still-valid JWT.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(private readonly users: UsersService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: loadConfig().jwt.accessSecret,
    });
  }

  async validate(payload: JwtAccessPayload): Promise<AuthenticatedUser> {
    const user = await this.users.findActiveById(payload.sub);
    if (!user) {
      throw new UnauthorizedException('User not found or inactive');
    }
    const sessionValid = await this.users.isSessionActive(payload.sid, user.id);
    if (!sessionValid) {
      throw new UnauthorizedException('Session revoked');
    }

    return {
      id: user.id,
      userType: user.userType,
      role: user.role,
      clientId: user.clientId,
      permissions: permissionsForRole(user.role),
      sessionId: payload.sid,
      source: TokensService.sourceFor(user.userType),
    };
  }
}
