import { DocumentRequestStatus, StalenessStatus, SubmissionSource, ChangedBySource } from '../enums';

// Owned by Engineer C (Document Workflow & Storage). Part D consumes these shapes read-only,
// and reacts to the status-change events C fires (see notifications listeners).

export interface DocumentRequest {
  id: string;
  engagementId: string;
  documentTypeId: string;
  documentTypeName: string;
  clientDocumentId: string | null;
  status: DocumentRequestStatus;
  isMandatory: boolean;
  requestedAt: string;
  receivedAt: string | null;
  verifiedAt: string | null;
  verifiedBy: string | null;
  rejectionReason: string | null;
  submissionSource: SubmissionSource | null;
}

export interface ClientDocument {
  id: string;
  clientId: string;
  documentTypeId: string;
  fileUrl: string;
  fileHash: string;
  asOfDate: string | null;
  uploadedAt: string;
  uploadedBy: string;
  stalenessStatus: StalenessStatus;
  isActive: boolean;
}

export interface DocumentStatusHistoryEntry {
  id: string;
  documentRequestId: string;
  fromStatus: DocumentRequestStatus | null;
  toStatus: DocumentRequestStatus;
  changedByUserId: string | null;
  changedBySource: ChangedBySource;
  notes: string | null;
  createdAt: string;
}
