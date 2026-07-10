import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  DocumentRequestStatus,
  DocumentStatusChangedEvent,
  EngagementCreatedEvent,
  NotificationType,
} from '@docflow/shared-types';
import { DOCUMENT_STATUS_CHANGED_EVENT, ENGAGEMENT_CREATED_EVENT } from '../../../mocks/mock-documents.events';
import { NotificationsService } from '../notifications.service';

/**
 * Turns workflow events fired by Part C (document status changes) and Part B (engagement
 * creation) into notification rows — the automated logging described in Section 4.3/4.4.
 * Currently listens to events emitted by the mock document/engagement services; the real
 * Parts B/C will emit the identical event name + payload shape, so nothing here changes
 * at Phase 2 integration beyond swapping the mock modules out for the real ones.
 */
@Injectable()
export class NotificationTriggersListener {
  constructor(private readonly notifications: NotificationsService) {}

  @OnEvent(DOCUMENT_STATUS_CHANGED_EVENT)
  async onDocumentStatusChanged(event: DocumentStatusChangedEvent) {
    let type: NotificationType;
    let title: string;
    let body: string;

    switch (event.toStatus) {
      case DocumentRequestStatus.SUBMITTED:
        type = NotificationType.DOCUMENT_SUBMITTED;
        title = `New upload: ${event.documentTypeName}`;
        body = `A client uploaded ${event.documentTypeName} — awaiting your review.`;
        break;
      case DocumentRequestStatus.VERIFIED:
        type = NotificationType.DOCUMENT_VERIFIED;
        title = `${event.documentTypeName} verified`;
        body = `Your upload for ${event.documentTypeName} has been reviewed and accepted.`;
        break;
      case DocumentRequestStatus.REJECTED:
        type = NotificationType.DOCUMENT_REJECTED;
        title = `${event.documentTypeName} needs re-upload`;
        body = event.rejectionReason
          ? `Rejected: ${event.rejectionReason}`
          : 'This document was rejected — please re-upload.';
        break;
    }

    await this.notifications.create({
      recipientUserId: event.recipientUserId,
      type,
      title,
      body,
      relatedEngagementId: event.engagementId,
      relatedDocumentRequestId: event.documentRequestId,
    });
  }

  @OnEvent(ENGAGEMENT_CREATED_EVENT)
  async onEngagementCreated(event: EngagementCreatedEvent) {
    await this.notifications.create({
      recipientUserId: event.clientPrimaryContactUserId,
      type: NotificationType.ENGAGEMENT_STARTED,
      title: `We've started your ${event.engagementTitle}`,
      body: "Here's what we need from you.",
      relatedEngagementId: event.engagementId,
      relatedDocumentRequestId: null,
    });
  }
}
