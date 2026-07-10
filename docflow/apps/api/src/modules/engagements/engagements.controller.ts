import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseFilters,
} from '@nestjs/common';
import { AuthenticatedUser, Permission } from '@docflow/shared-types';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { UseGuards } from '@nestjs/common';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { DomainExceptionFilter } from './domain-error.filter';
import { EngagementsService } from './engagements.service';
import { CreateClientDto, CreateEngagementDto, SetDispositionDto, UpdateClientDto } from './dto';

/** Part B HTTP surface (spec 8 API contract). Domain errors -> HTTP via the filter. */
@Controller()
@UseFilters(DomainExceptionFilter)
export class EngagementsController {
  constructor(private readonly engagements: EngagementsService) {}

  // ---- Clients (staff) ----
  @Post('clients')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(Permission.ENGAGEMENT_MANAGE)
  createClient(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateClientDto) {
    return this.engagements.createClient(user, dto);
  }

  @Patch('clients/:id')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(Permission.ENGAGEMENT_MANAGE)
  updateClient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateClientDto,
  ) {
    return this.engagements.updateClient(user, id, dto);
  }

  // ---- Engagements ----
  @Post('engagements')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(Permission.ENGAGEMENT_MANAGE)
  createEngagement(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateEngagementDto) {
    return this.engagements.createEngagement(user, dto);
  }

  @Get('engagements')
  listEngagements(@CurrentUser() user: AuthenticatedUser) {
    return this.engagements.listEngagements(user);
  }

  @Get('engagements/:id')
  async getEngagement(@Param('id', ParseUUIDPipe) id: string) {
    const engagement = await this.engagements.getEngagementById(id);
    if (!engagement) throw new NotFoundException('Engagement not found');
    return engagement;
  }

  @Get('engagements/:id/checklist')
  getChecklist(@Param('id', ParseUUIDPipe) id: string) {
    return this.engagements.getChecklist(id);
  }

  @Get('engagements/:id/progress')
  getProgress(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.engagements.getProgress(user, id);
  }

  @Post('engagements/:id/checklist/:itemId/disposition')
  @UseGuards(PermissionsGuard)
  @RequirePermissions(Permission.ENGAGEMENT_MANAGE)
  setDisposition(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() dto: SetDispositionDto,
  ) {
    return this.engagements.setDisposition(user, id, itemId, dto);
  }
}
