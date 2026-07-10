import { NotificationType } from '../enums';

// Owned by Engineer D (Part D). The one table this whole codebase's notification system writes to.

export interface Notification {
  id: string;
  recipientUserId: string;
  type: NotificationType;
  title: string;
  body: string;
  relatedEngagementId: string | null;
  relatedDocumentRequestId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}
