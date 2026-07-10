import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { TypeOrmModule } from '@nestjs/typeorm';
import { loadConfig } from './config/configuration';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { AuthModule } from './modules/auth/auth.module';
import { EngagementsModule } from './modules/engagements/engagements.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ReportingModule } from './modules/reporting/reporting.module';
import { UserEntity } from './modules/auth/entities/user.entity';
import { SessionEntity } from './modules/auth/entities/session.entity';
import { AdminAuditLogEntity } from './modules/auth/entities/admin-audit-log.entity';

/**
 * Integrated modular monolith (spec 1.2): Part A (auth) is the identity source;
 * Parts B (engagements), C (documents) and D (notifications, reporting) plug in as
 * modules. Cross-module signalling runs over the in-app event bus (EventEmitter) —
 * no external channel, per spec 4.4. B/C/D read via the injected TypeORM DataSource.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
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
    EngagementsModule,
    DocumentsModule,
    NotificationsModule,
    ReportingModule,
  ],
  providers: [
    // JWT auth is global; individual routes opt out with @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
