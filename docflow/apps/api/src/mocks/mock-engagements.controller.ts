import { Controller, ForbiddenException, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { Engagement, PaginatedResponse, UserType } from '@docflow/shared-types';
import { MockAuthGuard } from '../common/mock-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import { MockEngagementsService } from './mock-engagements.service';

@Controller('engagements')
@UseGuards(MockAuthGuard)
export class MockEngagementsController {
  constructor(private readonly engagements: MockEngagementsService) {}

  @Get()
  list(@CurrentUser() user): PaginatedResponse<Engagement> {
    const data = this.engagements.listEngagementsVisibleTo(user);
    return { data, total: data.length, page: 1, pageSize: data.length || 1 };
  }

  @Get(':id')
  getOne(@Param('id') id: string, @CurrentUser() user) {
    const engagement = this.engagements.getEngagementById(id);
    if (!engagement) throw new NotFoundException('Engagement not found');
    if (user.userType === UserType.CLIENT && engagement.clientId !== user.clientId) {
      throw new ForbiddenException('Not your engagement');
    }
    return engagement;
  }

  @Get(':id/checklist')
  getChecklist(@Param('id') id: string, @CurrentUser() user) {
    const engagement = this.engagements.getEngagementById(id);
    if (!engagement) throw new NotFoundException('Engagement not found');
    if (user.userType === UserType.CLIENT && engagement.clientId !== user.clientId) {
      throw new ForbiddenException('Not your engagement');
    }
    return this.engagements.getChecklist(id);
  }
}
