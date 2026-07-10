import { Module } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { DocumentsReadService } from './documents.read';
import {
  DOCUMENT_EVENTS,
  DOCUMENT_REPOSITORY,
  MALWARE_SCANNER,
  OBJECT_STORAGE,
} from './documents.ports';
import { TypeOrmDocumentRepository } from './adapters/document.repository';
import { LocalObjectStorage } from './adapters/local-object-storage';
import { SyncMalwareScanner } from './adapters/sync-malware-scanner';
import { DocumentEventsBridge } from './adapters/document-events.bridge';

/**
 * Part C — Document Workflow & Storage. Binds the four ports to concrete adapters:
 * TypeORM repository, local-disk storage (GCS stand-in), inline scanner, and the
 * event bridge onto Part D's in-app notification bus.
 */
@Module({
  controllers: [DocumentsController],
  providers: [
    DocumentsService,
    DocumentsReadService,
    SyncMalwareScanner,
    {
      provide: DOCUMENT_REPOSITORY,
      useFactory: (dataSource: DataSource) => new TypeOrmDocumentRepository(dataSource),
      inject: [DataSource],
    },
    { provide: OBJECT_STORAGE, useClass: LocalObjectStorage },
    { provide: MALWARE_SCANNER, useExisting: SyncMalwareScanner },
    {
      provide: DOCUMENT_EVENTS,
      useFactory: (emitter: EventEmitter2, dataSource: DataSource) =>
        new DocumentEventsBridge(emitter, dataSource),
      inject: [EventEmitter2, DataSource],
    },
  ],
  exports: [DocumentsService, DocumentsReadService],
})
export class DocumentsModule {}
