import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthenticatedUser, UserType } from '@docflow/shared-types';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { toDocumentActor } from '../../common/actor-map';
import { DocumentsService } from './documents.service';
import { DocumentsReadService } from './documents.read';
import { ReuseDocumentDto, ReviewDocumentDto, UploadDocumentDto } from './dto';

/** Part C HTTP surface. Actor comes from Part A's real auth (spec 3.3 client scoping). */
@Controller('document-requests')
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly reads: DocumentsReadService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query('engagementId') engagementId?: string,
    @Query('clientId') clientId?: string,
  ) {
    // Clients are always scoped to their own client_id (never trust a passed value).
    if (user.userType === UserType.CLIENT) {
      return this.reads.listForClient(user.clientId!);
    }
    if (engagementId) return this.reads.listForEngagement(engagementId);
    if (clientId) return this.reads.listForClient(clientId);
    return [];
  }

  @Post(':id/uploads')
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer; originalname: string; mimetype: string; size: number } | undefined,
    @Body() dto: UploadDocumentDto,
  ) {
    if (!file) throw new BadRequestException('A file is required (multipart field "file")');
    return this.documents.upload(id, toDocumentActor(user), file, dto.asOfDate);
  }

  @Patch(':id/review')
  review(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDocumentDto,
  ) {
    return this.documents.review(id, toDocumentActor(user), dto.status, dto.rejectionReason);
  }

  @Get(':id/reuse-suggestions')
  reuseSuggestions(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.reuseSuggestions(id, toDocumentActor(user));
  }

  @Post(':id/reuse')
  reuse(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReuseDocumentDto,
  ) {
    return this.documents.reuse(id, dto.clientDocumentId, toDocumentActor(user), dto.overrideStale, dto.overrideReason);
  }
}
