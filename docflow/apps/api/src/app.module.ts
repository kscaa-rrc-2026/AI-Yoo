import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { BullModule } from '@nestjs/bullmq';
import { typeOrmConfig } from './config/typeorm.config';
import { redisConnection } from './config/bullmq.config';
import { MockAuthModule } from './mocks/mock-auth.module';
import { MockEngagementsModule } from './mocks/mock-engagements.module';
import { MockDocumentsModule } from './mocks/mock-documents.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ReportingModule } from './modules/reporting/reporting.module';

@Module({
  imports: [
    TypeOrmModule.forRoot(typeOrmConfig),
    EventEmitterModule.forRoot(),
    BullModule.forRoot({ connection: redisConnection }),
    // Mocks stand in for Parts A/B/C during Phase 1 (Section 8.2 checklist item 10).
    MockAuthModule,
    MockEngagementsModule,
    MockDocumentsModule,
    // Part D's real modules.
    NotificationsModule,
    ReportingModule,
  ],
})
export class AppModule {}
