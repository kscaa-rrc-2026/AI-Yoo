import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  DOCUMENT_STATUS_CHANGED_EVENT,
  DocumentStatusChangedEvent,
  ENGAGEMENT_CREATED_EVENT,
  EngagementCreatedEvent,
  NotificationType,
} from '@docflow/shared-types';
import { NotificationsService } from './notifications.service';

/**
 * Turns cross-module domain events into in-app notifications (spec 4.4 triggers).
 * Listens on the canonical shared event names — reconciling the underscore/hyphen
 * mismatch found at integration by binding to the single shared-types constant.
 */
@Injectable()
export class NotificationTriggersListener {
  constructor(private readonly notifications: NotificationsService) {}

  @OnEvent(DOCUMENT_STATUS_CHANGED_EVENT)
  async onDocumentStatusChanged(event: DocumentStatusChangedEvent): Promise<void> {
    if (event.toStatus === 'submitted') {
      await this.notifications.create({
        recipientUserId: event.recipientUserId,
        type: NotificationType.DOCUMENT_SUBMITTED,
        title: 'New document uploaded',
        body: `${event.documentTypeName} was submitted and is awaiting review.`,
        relatedEngagementId: event.engagementId,
        relatedDocumentRequestId: event.documentRequestId,
      });
    } else if (event.toStatus === 'verified') {
      await this.notifications.create({
        recipientUserId: event.recipientUserId,
        type: NotificationType.DOCUMENT_VERIFIED,
        title: 'Document verified',
        body: `Your ${event.documentTypeName} has been reviewed and accepted.`,
        relatedEngagementId: event.engagementId,
        relatedDocumentRequestId: event.documentRequestId,
      });
    } else if (event.toStatus === 'rejected') {
      await this.notifications.create({
        recipientUserId: event.recipientUserId,
        type: NotificationType.DOCUMENT_REJECTED,
        title: 'Document needs attention',
        body: `Your ${event.documentTypeName} was rejected${event.rejectionReason ? `: ${event.rejectionReason}` : ''}. Please re-upload.`,
        relatedEngagementId: event.engagementId,
        relatedDocumentRequestId: event.documentRequestId,
      });
    }
  }

  @OnEvent(ENGAGEMENT_CREATED_EVENT)
  async onEngagementCreated(event: EngagementCreatedEvent): Promise<void> {
    await this.notifications.create({
      recipientUserId: event.clientPrimaryContactUserId,
      type: NotificationType.ENGAGEMENT_STARTED,
      title: 'We have started your engagement',
      body: `We've started "${event.engagementTitle}". Here's what we need from you.`,
      relatedEngagementId: event.engagementId,
      relatedDocumentRequestId: null,
    });
  }
}
