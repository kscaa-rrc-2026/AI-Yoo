import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { loadConfig } from './config/configuration';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { AuthModule } from './modules/auth/auth.module';
import { UserEntity } from './modules/auth/entities/user.entity';
import { SessionEntity } from './modules/auth/entities/session.entity';
import { AdminAuditLogEntity } from './modules/auth/entities/admin-audit-log.entity';

/**
 * Modular-monolith root (spec 1.2). Today it wires Part A only. Parts B/C/D each add
 * their own @Module() here without touching this file's auth wiring.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      useFactory: () => {
        const cfg = loadConfig();
        return {
          type: 'postgres',
          host: cfg.db.host,
          port: cfg.db.port,
          username: cfg.db.user,
          password: cfg.db.password,
          database: cfg.db.name,
          synchronize: false,
          autoLoadEntities: false,
          entities: [UserEntity, SessionEntity, AdminAuditLogEntity],
        };
      },
    }),
    AuthModule,
  ],
  providers: [
    // JWT auth is global; individual routes opt out with @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
