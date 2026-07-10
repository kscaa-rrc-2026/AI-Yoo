import { Module } from '@nestjs/common';
import { MockDocumentsController } from './mock-documents.controller';
import { MockDocumentsService } from './mock-documents.service';

@Module({
  controllers: [MockDocumentsController],
  providers: [MockDocumentsService],
  exports: [MockDocumentsService],
})
export class MockDocumentsModule {}
