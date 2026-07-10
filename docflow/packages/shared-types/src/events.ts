// Cross-module event payloads (spec 4.3/4.4). Emitted by Part C's event bridge,
// consumed by Part D's listener — one shared shape so the two can't drift.
import { DocumentRequestStatus } from './enums';
import { ISODateString, UUID } from './common';

/**
 * Enriched document status-change event. Part C emits a minimal payload; the event
 * bridge resolves documentTypeName + recipientUserId (who to notify) before this
 * reaches Part D, so the listener stays a pure notification writer.
 */
export interface DocumentStatusChangedEvent {
  documentRequestId: UUID;
  engagementId: UUID;
  clientId: UUID;
  documentTypeName: string;
  fromStatus: DocumentRequestStatus;
  toStatus: DocumentRequestStatus;
  rejectionReason?: string | null;
  /** Pre-resolved recipient: assigned staff for submissions, client contact otherwise. */
  recipientUserId: UUID;
  actorId: UUID | null;
}

export interface EngagementCreatedEvent {
  engagementId: UUID;
  engagementTitle: string;
  clientPrimaryContactUserId: UUID;
  occurredAt?: ISODateString;
}
