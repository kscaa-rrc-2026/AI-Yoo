import { DocumentRequestStatus, NotificationType } from '../enums';

export interface CreateNotificationInput {
  recipientUserId: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedEngagementId?: string | null;
  relatedDocumentRequestId?: string | null;
}

// Payload shape for the C -> D integration seam: Part C fires these events on every
// document_request status change; Part D's listener turns them into notification rows.
// See Phase 1 doc "Integration seams to watch", item 2.
export interface DocumentStatusChangedEvent {
  documentRequestId: string;
  engagementId: string;
  clientId: string;
  documentTypeName: string;
  toStatus: DocumentRequestStatus.SUBMITTED | DocumentRequestStatus.VERIFIED | DocumentRequestStatus.REJECTED;
  rejectionReason?: string | null;
  recipientUserId: string; // who should be notified (client for verified/rejected, staff for submitted)
}

export interface EngagementCreatedEvent {
  engagementId: string;
  engagementTitle: string;
  clientPrimaryContactUserId: string;
}

export interface DeadlineReminderEvent {
  documentRequestId: string;
  engagementId: string;
  documentTypeName: string;
  dueDate: string;
  daysUntilDue: number; // negative once overdue
  recipientUserId: string;
}

export interface PendingClientNotificationsRow {
  clientId: string;
  clientName: string;
  overdueDocumentCount: number;
  lastNotificationReadAt: string | null;
  daysSinceLastRead: number | null; // null = never opened any notification
}
