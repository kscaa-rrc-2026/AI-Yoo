import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { NotificationTriggersListener } from './notification-triggers.listener';
import { DeadlineReminderService } from './deadline-reminder.service';

/**
 * Part D — in-app notifications (spec 4.4). The listener subscribes to Part C's
 * document status events and Part B's engagement-created event; no external channel.
 */
@Module({
  providers: [NotificationsService, NotificationTriggersListener, DeadlineReminderService],
  controllers: [NotificationsController],
  exports: [NotificationsService],
})
export class NotificationsModule {}
