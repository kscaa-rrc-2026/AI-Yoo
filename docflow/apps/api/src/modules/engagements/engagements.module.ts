import { Module } from '@nestjs/common';
import { EngagementChecklistEngine } from './domain/engine';
import { TypeOrmEngagementRepository } from './adapters/engagement.repository';
import { DocumentRequestWriterAdapter } from './adapters/document-request.writer';
import { SystemClock, TransactionContext, UuidGenerator } from './adapters/support';
import { EngagementsService } from './engagements.service';
import { EngagementsController } from './engagements.controller';

/**
 * Part B — Engagement & Checklist Engine. The ported domain engine is assembled
 * from its four ports via a factory; TransactionContext makes the engagement->
 * document_requests write (the B->C seam) atomic.
 */
@Module({
  providers: [
    TransactionContext,
    UuidGenerator,
    SystemClock,
    TypeOrmEngagementRepository,
    DocumentRequestWriterAdapter,
    {
      provide: EngagementChecklistEngine,
      useFactory: (
        repository: TypeOrmEngagementRepository,
        writer: DocumentRequestWriterAdapter,
        ids: UuidGenerator,
        clock: SystemClock,
      ) => new EngagementChecklistEngine(repository, writer, ids, clock),
      inject: [TypeOrmEngagementRepository, DocumentRequestWriterAdapter, UuidGenerator, SystemClock],
    },
    EngagementsService,
  ],
  controllers: [EngagementsController],
  exports: [EngagementsService],
})
export class EngagementsModule {}
