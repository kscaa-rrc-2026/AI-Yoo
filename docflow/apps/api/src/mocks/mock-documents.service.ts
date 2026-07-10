import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ClientDocument,
  DocumentRequest,
  DocumentRequestStatus,
  DocumentStatusChangedEvent,
  SubmissionSource,
} from '@docflow/shared-types';
import {
  MOCK_CLIENT_DOCUMENTS,
  MOCK_DOCUMENT_REQUESTS,
  MOCK_ENGAGEMENTS,
  MOCK_USERS,
  setMockDocumentRequests,
} from './mock-data.seed';
import { DOCUMENT_STATUS_CHANGED_EVENT } from './mock-documents.events';

/**
 * Stand-in for Part C (Document Workflow & Storage). Owns document_requests /
 * client_documents / document_status_history in the real build; here it's an in-memory
 * mutation of the seed array plus event emission, so Part D's notification triggers and
 * reporting have something real to react to (Section 8.2 checklist item 10).
 */
@Injectable()
export class MockDocumentsService {
  constructor(private readonly events: EventEmitter2) {}

  listForEngagement(engagementId: string): DocumentRequest[] {
    return MOCK_DOCUMENT_REQUESTS.filter((r) => r.engagementId === engagementId);
  }

  listForClient(clientId: string): DocumentRequest[] {
    const engagementIds = new Set(MOCK_ENGAGEMENTS.filter((e) => e.clientId === clientId).map((e) => e.id));
    return MOCK_DOCUMENT_REQUESTS.filter((r) => engagementIds.has(r.engagementId));
  }

  getReuseSuggestion(clientId: string, documentTypeId: string): ClientDocument | undefined {
    return MOCK_CLIENT_DOCUMENTS.find(
      (d) => d.clientId === clientId && d.documentTypeId === documentTypeId && d.isActive,
    );
  }

  clientUpload(documentRequestId: string, actorUserId: string): DocumentRequest {
    return this.transition(documentRequestId, DocumentRequestStatus.SUBMITTED, {
      submissionSource: SubmissionSource.CLIENT_UPLOAD,
      receivedAt: new Date().toISOString(),
    });
  }

  staffUploadOnBehalf(documentRequestId: string, actorUserId: string): DocumentRequest {
    return this.transition(documentRequestId, DocumentRequestStatus.SUBMITTED, {
      submissionSource: SubmissionSource.INTERNAL_UPLOAD,
      receivedAt: new Date().toISOString(),
    });
  }

  verify(documentRequestId: string, actorUserId: string): DocumentRequest {
    return this.transition(documentRequestId, DocumentRequestStatus.VERIFIED, {
      verifiedAt: new Date().toISOString(),
      verifiedBy: actorUserId,
      rejectionReason: null,
    });
  }

  reject(documentRequestId: string, actorUserId: string, reason: string): DocumentRequest {
    if (!reason?.trim()) {
      throw new BadRequestException('rejection_reason is mandatory when rejecting a document');
    }
    return this.transition(documentRequestId, DocumentRequestStatus.REJECTED, {
      verifiedAt: new Date().toISOString(),
      verifiedBy: actorUserId,
      rejectionReason: reason,
    });
  }

  // Every real caller (clientUpload/staffUploadOnBehalf/verify/reject) only ever transitions
  // into one of these three — pending/waived never fire the C -> D notification event.
  private transition(
    documentRequestId: string,
    toStatus: DocumentStatusChangedEvent['toStatus'],
    patch: Partial<DocumentRequest>,
  ): DocumentRequest {
    const idx = MOCK_DOCUMENT_REQUESTS.findIndex((r) => r.id === documentRequestId);
    if (idx === -1) throw new NotFoundException('document_request not found');

    const updated: DocumentRequest = { ...MOCK_DOCUMENT_REQUESTS[idx], ...patch, status: toStatus };
    const next = [...MOCK_DOCUMENT_REQUESTS];
    next[idx] = updated;
    setMockDocumentRequests(next);

    this.events.emit(DOCUMENT_STATUS_CHANGED_EVENT, this.buildEvent(updated, toStatus, patch.rejectionReason ?? null));
    return updated;
  }

  private buildEvent(
    request: DocumentRequest,
    toStatus: DocumentStatusChangedEvent['toStatus'],
    rejectionReason: string | null,
  ): DocumentStatusChangedEvent {
    const engagement = MOCK_ENGAGEMENTS.find((e) => e.id === request.engagementId);
    if (!engagement) throw new NotFoundException('engagement not found for document_request');

    // Submitted -> notify the assigned staff member (new upload awaiting review, Section 5.1).
    // Verified/rejected -> notify the client (Section 4.4 triggers table).
    const recipientUserId =
      toStatus === DocumentRequestStatus.SUBMITTED
        ? engagement.assignedStaffId
        : MOCK_USERS.find((u) => u.clientId === engagement.clientId)?.id ?? engagement.clientId;

    return {
      documentRequestId: request.id,
      engagementId: engagement.id,
      clientId: engagement.clientId,
      documentTypeName: request.documentTypeName,
      toStatus,
      rejectionReason,
      recipientUserId,
    };
  }
}
