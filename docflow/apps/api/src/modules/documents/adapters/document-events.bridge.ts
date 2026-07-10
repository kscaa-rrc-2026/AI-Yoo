import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import {
  DOCUMENT_STATUS_CHANGED_EVENT,
  DocumentRequestStatus,
  DocumentStatusChangedEvent,
} from '@docflow/shared-types';
import { DocumentEvents } from '../documents.ports';

/**
 * Implements Part C's DocumentEvents port and bridges it onto the in-app event bus
 * that Part D listens to. This is where the C->D contract mismatch is reconciled:
 * Part C emits a minimal payload; here we enrich it with documentTypeName and the
 * resolved recipientUserId (assigned staff for submissions, the client's primary
 * contact for verify/reject), then emit the single canonical event name.
 */
@Injectable()
export class DocumentEventsBridge implements DocumentEvents {
  constructor(
    private readonly emitter: EventEmitter2,
    private readonly dataSource: DataSource,
  ) {}

  async emit(
    _event: 'document.status_changed',
    payload: {
      requestId: string;
      engagementId: string;
      clientId: string;
      fromStatus: DocumentRequestStatus;
      toStatus: DocumentRequestStatus;
      actorId: string | null;
    },
  ): Promise<void> {
    const [meta] = await this.dataSource.query(
      `SELECT dt.name AS document_type_name, dr.rejection_reason
       FROM document_requests dr
       JOIN document_types dt ON dt.id = dr.document_type_id
       WHERE dr.id = $1`,
      [payload.requestId],
    );

    const recipientUserId = await this.resolveRecipient(
      payload.engagementId,
      payload.clientId,
      payload.toStatus,
    );
    // No recipient (e.g. no client contact provisioned yet) -> nothing to notify.
    if (!recipientUserId) return;

    const enriched: DocumentStatusChangedEvent = {
      documentRequestId: payload.requestId,
      engagementId: payload.engagementId,
      clientId: payload.clientId,
      documentTypeName: meta?.document_type_name ?? 'Document',
      fromStatus: payload.fromStatus,
      toStatus: payload.toStatus,
      rejectionReason: meta?.rejection_reason ?? null,
      recipientUserId,
      actorId: payload.actorId,
    };
    this.emitter.emit(DOCUMENT_STATUS_CHANGED_EVENT, enriched);
  }

  /** Submissions notify staff; verify/reject notify the client's primary contact. */
  private async resolveRecipient(
    engagementId: string,
    clientId: string,
    toStatus: DocumentRequestStatus,
  ): Promise<string | null> {
    if (toStatus === 'submitted') {
      const rows = await this.dataSource.query(
        `SELECT COALESCE(assigned_staff_id, created_by_user_id) AS staff_id
         FROM engagements WHERE id = $1`,
        [engagementId],
      );
      return rows[0]?.staff_id ?? null;
    }
    const rows = await this.dataSource.query(
      `SELECT id FROM users
       WHERE client_id = $1 AND role = 'client_primary' AND is_active = true
       ORDER BY created_at ASC LIMIT 1`,
      [clientId],
    );
    return rows[0]?.id ?? null;
  }
}
