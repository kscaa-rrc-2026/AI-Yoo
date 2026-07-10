import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { StaffRole } from '@docflow/shared-types';
import { MockAuthGuard } from '../../common/mock-auth.guard';
import { RolesGuard } from '../../common/roles.guard';
import { Roles } from '../../common/roles.decorator';
import { ReportingService } from './reporting.service';

/** Section 5.3 reports + the 5.1 pending-client-notifications panel. Admin/Manager only. */
@Controller('reports')
@UseGuards(MockAuthGuard, RolesGuard)
@Roles(StaffRole.ADMIN, StaffRole.MANAGER)
export class ReportingController {
  constructor(private readonly reporting: ReportingService) {}

  @Get('completion-rate-by-engagement-type')
  completionRate() {
    return this.reporting.completionRateByEngagementType();
  }

  @Get('bottlenecks')
  bottlenecks() {
    return this.reporting.bottleneckReport();
  }

  @Get('overdue-items')
  overdueItems() {
    return this.reporting.overdueItems();
  }

  @Get('staff-workload')
  staffWorkload() {
    return this.reporting.staffWorkload();
  }

  @Get('client-responsiveness')
  clientResponsiveness() {
    return this.reporting.clientResponsiveness();
  }

  @Get('pending-client-notifications')
  pendingClientNotifications(@Query('staleDays') staleDays?: string) {
    const days = staleDays ? Number(staleDays) : Number(process.env.PENDING_CLIENT_PANEL_STALE_DAYS ?? 3);
    return this.reporting.pendingClientNotificationsPanel(days);
  }
}
