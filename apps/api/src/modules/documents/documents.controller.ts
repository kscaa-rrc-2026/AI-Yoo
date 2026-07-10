import { Body, Controller, Get, Param, Patch, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UploadDocumentDto, ReviewDocumentDto, ReuseDocumentDto } from './dto';
import { Actor } from './domain';
import { DocumentsService } from './documents.service';

// Replace this stub with Auth A's request decorator/guard at integration.
const actorFromRequest = (): Actor => ({ userId: 'mock-user-id', roles: ['staff'], source: 'staff_portal' });

@Controller('api/v1/document-requests')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Post(':id/uploads') @UseInterceptors(FileInterceptor('file'))
  upload(@Param('id') id: string, @UploadedFile() file: Express.Multer.File, @Body() dto: UploadDocumentDto) {
    return this.documents.upload(id, actorFromRequest(), file, dto.asOfDate);
  }
  @Patch(':id/review') review(@Param('id') id: string, @Body() dto: ReviewDocumentDto) { return this.documents.review(id, actorFromRequest(), dto.status, dto.rejectionReason); }
  @Get(':id/reuse-suggestions') suggestions(@Param('id') id: string) { return this.documents.reuseSuggestions(id, actorFromRequest()); }
  @Post(':id/reuse') reuse(@Param('id') id: string, @Body() dto: ReuseDocumentDto) { return this.documents.reuse(id, dto.clientDocumentId, actorFromRequest(), dto.overrideStale, dto.overrideReason); }
}
