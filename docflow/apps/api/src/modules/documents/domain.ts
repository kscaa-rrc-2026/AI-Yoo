// Ported from Part C (`apps/api/src/modules/documents/domain.ts`), unchanged.
// These string unions match the shared DocumentRequestStatus/StalenessStatus values.
export type DocumentRequestStatus = 'pending' | 'submitted' | 'verified' | 'rejected' | 'waived';
export type SubmissionSource = 'internal_upload' | 'client_upload';
export type ChangeSource = 'staff_portal' | 'client_portal' | 'system_automation';
export type StalenessStatus = 'current' | 'nearing_expiry' | 'stale';

export interface Actor {
  userId: string;
  clientId?: string;
  roles: string[];
  source: Exclude<ChangeSource, 'system_automation'>;
}

export interface DocumentRequest {
  id: string;
  engagementId: string;
  clientId: string;
  documentTypeId: string;
  status: DocumentRequestStatus;
  isMandatory: boolean;
  clientDocumentId: string | null;
  receivedAt: Date | null;
  verifiedAt: Date | null;
  verifiedBy: string | null;
  rejectionReason: string | null;
  submissionSource: SubmissionSource | null;
}

export interface ClientDocument {
  id: string;
  clientId: string;
  documentTypeId: string;
  requestId: string;
  fileUrl: string;
  fileHash: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  asOfDate: Date | null;
  uploadedAt: Date;
  uploadedBy: string;
  stalenessStatus: StalenessStatus;
  supersededById: string | null;
  isActive: boolean;
}

export interface DocumentTypePolicy {
  id: string;
  allowedMimeTypes: string[];
  maxFileSizeBytes: number;
  validityPeriodMonths: number | null;
}

export interface StatusHistoryEntry {
  requestId: string;
  fromStatus: DocumentRequestStatus | null;
  toStatus: DocumentRequestStatus;
  changedByUserId: string | null;
  changedBySource: ChangeSource;
  notes: string | null;
  createdAt: Date;
}

export interface ReuseSuggestion {
  document: ClientDocument;
  requiresOverride: boolean;
  message: string;
}
