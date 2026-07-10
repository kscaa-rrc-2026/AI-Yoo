import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE, StaffRole } from '@docflow/shared-types';
import { MockAuthGuard } from '../../common/mock-auth.guard';
import { RolesGuard } from '../../common/roles.guard';
import { Roles } from '../../common/roles.decorator';
import { CurrentUser } from '../../common/current-user.decorator';
import { NotificationsService } from './notifications.service';
import { DeadlineReminderScheduler } from './jobs/deadline-reminder.scheduler';

/** Section 4.4 — the bell-icon API consumed identically by both portals. */
@Controller('notifications')
@UseGuards(MockAuthGuard)
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly deadlineScheduler: DeadlineReminderScheduler,
  ) {}

  @Get()
  list(@CurrentUser() user, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.notifications.listForUser(
      user.id,
      page ? Number(page) : DEFAULT_PAGE,
      pageSize ? Number(pageSize) : DEFAULT_PAGE_SIZE,
    );
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser() user) {
    return { count: await this.notifications.unreadCount(user.id) };
  }

  @Post(':id/read')
  markRead(@Param('id') id: string, @CurrentUser() user) {
    return this.notifications.markRead(id, user.id);
  }

  @Post('read-all')
  markAllRead(@CurrentUser() user) {
    return this.notifications.markAllRead(user.id);
  }

  /**
   * Manual escape hatch for the daily deadline-reminder job (Section 6.4: a silently-failing
   * scheduled job is this system's most damaging failure mode). Admin-only — monitoring/on-call
   * calls this if the repeatable BullMQ job is suspected to have not fired.
   */
  @Post('dev/run-deadline-check')
  @UseGuards(RolesGuard)
  @Roles(StaffRole.ADMIN)
  async runDeadlineCheck() {
    await this.deadlineScheduler.runNow();
    return { triggered: true };
  }
}
