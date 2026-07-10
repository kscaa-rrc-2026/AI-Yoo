import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { DEADLINE_REMINDER_QUEUE, redisConnection } from '../../config/bullmq.config';
import { MockEngagementsModule } from '../../mocks/mock-engagements.module';
import { MockDocumentsModule } from '../../mocks/mock-documents.module';
import { NotificationEntity } from './notification.entity';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { NotificationTriggersListener } from './listeners/notification-triggers.listener';
import { DeadlineReminderProcessor } from './jobs/deadline-reminder.processor';
import { DeadlineReminderScheduler } from './jobs/deadline-reminder.scheduler';

@Module({
  imports: [
    TypeOrmModule.forFeature([NotificationEntity]),
    BullModule.registerQueue({ name: DEADLINE_REMINDER_QUEUE, connection: redisConnection }),
    MockEngagementsModule,
    MockDocumentsModule,
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationTriggersListener, DeadlineReminderProcessor, DeadlineReminderScheduler],
  exports: [NotificationsService],
})
export class NotificationsModule {}
