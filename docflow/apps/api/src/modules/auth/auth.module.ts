import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { loadConfig } from '../../config/configuration';
import { UserEntity } from './entities/user.entity';
import { SessionEntity } from './entities/session.entity';
import { AdminAuditLogEntity } from './entities/admin-audit-log.entity';
import { AuthController } from './auth.controller';
import { UsersController } from './users.controller';
import { AuthService } from './services/auth.service';
import { UsersService } from './services/users.service';
import { TokensService } from './services/tokens.service';
import { TotpService } from './services/totp.service';
import { PasswordService } from './services/password.service';
import { AuditService } from './services/audit.service';
import { JwtStrategy } from './strategies/jwt.strategy';

/**
 * Part A module. Exports the services and the Passport/JWT setup that Parts B/C/D
 * depend on for actor identity — they import AuthModule, they never touch its tables.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([UserEntity, SessionEntity, AdminAuditLogEntity]),
    PassportModule,
    JwtModule.register({
      // Secrets are passed explicitly per-sign/verify (access vs refresh); this base
      // registration just provides the JwtService instance.
      secret: loadConfig().jwt.accessSecret,
    }),
  ],
  controllers: [AuthController, UsersController],
  providers: [
    AuthService,
    UsersService,
    TokensService,
    TotpService,
    PasswordService,
    AuditService,
    JwtStrategy,
  ],
  // Exported so other modules can resolve identity + write to the audit log.
  exports: [UsersService, AuditService, TokensService],
})
export class AuthModule {}
