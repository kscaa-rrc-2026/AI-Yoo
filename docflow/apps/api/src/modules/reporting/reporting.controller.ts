import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Permission } from '@docflow/shared-types';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { ReportingService } from './reporting.service';

/** Staff reporting dashboards (spec 5.3). Report viewing is permission-gated. */
@Controller('reports')
@UseGuards(PermissionsGuard)
@RequirePermissions(Permission.REPORT_VIEW)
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
    return this.reporting.pendingClientNotificationsPanel(staleDays ? parseInt(staleDays, 10) : 3);
  }
}
