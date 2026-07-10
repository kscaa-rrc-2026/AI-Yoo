// Ported verbatim from Part C (`apps/api/src/modules/documents/documents.ports.ts`).
// These interfaces are the integration surface; adapters live in ./adapters.
import {
  Actor,
  ClientDocument,
  DocumentRequest,
  DocumentRequestStatus,
  DocumentTypePolicy,
  StatusHistoryEntry,
  StalenessStatus,
} from './domain';

export const DOCUMENT_REPOSITORY = Symbol('DOCUMENT_REPOSITORY');
export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');
export const MALWARE_SCANNER = Symbol('MALWARE_SCANNER');
export const DOCUMENT_EVENTS = Symbol('DOCUMENT_EVENTS');

export interface DocumentRepository {
  transaction<T>(work: (repository: DocumentRepository) => Promise<T>): Promise<T>;
  getRequest(id: string): Promise<DocumentRequest | null>;
  getClientDocument(id: string): Promise<ClientDocument | null>;
  getPolicy(documentTypeId: string): Promise<DocumentTypePolicy | null>;
  createClientDocument(document: Omit<ClientDocument, 'id'>): Promise<ClientDocument>;
  setDocumentStorageUrl(id: string, fileUrl: string): Promise<void>;
  activateDocument(id: string): Promise<void>;
  findActiveByHash(clientId: string, hash: string): Promise<ClientDocument | null>;
  findActiveByType(clientId: string, documentTypeId: string): Promise<ClientDocument[]>;
  markSuperseded(ids: string[], supersededById: string): Promise<void>;
  attachDocument(
    requestId: string,
    documentId: string,
    source: 'internal_upload' | 'client_upload',
    receivedAt: Date,
  ): Promise<DocumentRequest>;
  transitionRequest(input: {
    requestId: string;
    toStatus: DocumentRequestStatus;
    verifiedBy?: string | null;
    rejectionReason?: string | null;
  }): Promise<DocumentRequest>;
  appendHistory(entry: StatusHistoryEntry): Promise<void>;
  setStaleness(id: string, status: StalenessStatus): Promise<void>;
  listActiveDocumentsForStaleness(): Promise<Array<ClientDocument & { validityPeriodMonths: number | null }>>;
}

export interface ObjectStorage {
  putQuarantine(input: { key: string; body: Buffer; contentType: string }): Promise<{ url: string }>;
  promoteFromQuarantine(key: string): Promise<{ url: string }>;
  deleteQuarantine(key: string): Promise<void>;
}

export interface MalwareScanner {
  enqueue(input: { documentId: string; quarantineKey: string; actor: Actor }): Promise<void>;
}

export interface DocumentEvents {
  emit(
    event: 'document.status_changed',
    payload: {
      requestId: string;
      engagementId: string;
      clientId: string;
      fromStatus: DocumentRequestStatus;
      toStatus: DocumentRequestStatus;
      actorId: string | null;
    },
  ): Promise<void>;
}
