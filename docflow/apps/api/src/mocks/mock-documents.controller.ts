import { Body, Controller, ForbiddenException, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { DocumentRequest, PaginatedResponse, UserType } from '@docflow/shared-types';
import { MockAuthGuard } from '../common/mock-auth.guard';
import { CurrentUser } from '../common/current-user.decorator';
import { MockDocumentsService } from './mock-documents.service';

function envelope(data: DocumentRequest[]): PaginatedResponse<DocumentRequest> {
  return { data, total: data.length, page: 1, pageSize: data.length || 1 };
}

@Controller('document-requests')
@UseGuards(MockAuthGuard)
export class MockDocumentsController {
  constructor(private readonly documents: MockDocumentsService) {}

  @Get()
  listMine(@CurrentUser() user, @Query('clientId') clientId?: string): PaginatedResponse<DocumentRequest> {
    if (user.userType === UserType.CLIENT) {
      return envelope(this.documents.listForClient(user.clientId));
    }
    if (!clientId) return envelope([]);
    return envelope(this.documents.listForClient(clientId));
  }

  @Get('reuse-suggestion')
  reuseSuggestion(@CurrentUser() user, @Query('documentTypeId') documentTypeId: string) {
    if (user.userType !== UserType.CLIENT) throw new ForbiddenException('Client only');
    return this.documents.getReuseSuggestion(user.clientId, documentTypeId) ?? null;
  }

  @Post(':id/client-upload')
  clientUpload(@Param('id') id: string, @CurrentUser() user) {
    if (user.userType !== UserType.CLIENT) throw new ForbiddenException('Client only');
    return this.documents.clientUpload(id, user.id);
  }

  @Post(':id/staff-upload')
  staffUpload(@Param('id') id: string, @CurrentUser() user) {
    if (user.userType !== UserType.STAFF) throw new ForbiddenException('Staff only');
    return this.documents.staffUploadOnBehalf(id, user.id);
  }

  @Post(':id/verify')
  verify(@Param('id') id: string, @CurrentUser() user) {
    if (user.userType !== UserType.STAFF) throw new ForbiddenException('Staff only');
    return this.documents.verify(id, user.id);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string, @CurrentUser() user, @Body() body: { reason: string }) {
    if (user.userType !== UserType.STAFF) throw new ForbiddenException('Staff only');
    return this.documents.reject(id, user.id, body.reason);
  }
}
