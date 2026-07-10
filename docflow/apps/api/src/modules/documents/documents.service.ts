// Ported verbatim from Part C (`apps/api/src/modules/documents/documents.service.ts`).
// Business logic unchanged — only the surrounding adapters/wiring are new.
import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { Actor, ClientDocument, DocumentRequestStatus, ReuseSuggestion, StalenessStatus } from './domain';
import { DOCUMENT_EVENTS, DOCUMENT_REPOSITORY, DocumentEvents, DocumentRepository, MALWARE_SCANNER, MalwareScanner, OBJECT_STORAGE, ObjectStorage } from './documents.ports';

const STAFF_ROLES = new Set(['admin', 'partner', 'manager', 'staff', 'article']);

@Injectable()
export class DocumentsService {
  constructor(
    @Inject(DOCUMENT_REPOSITORY) private readonly repository: DocumentRepository,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStorage,
    @Inject(MALWARE_SCANNER) private readonly scanner: MalwareScanner,
    @Inject(DOCUMENT_EVENTS) private readonly events: DocumentEvents,
  ) {}

  async upload(requestId: string, actor: Actor, file: { buffer: Buffer; originalname: string; mimetype: string; size: number }, asOfDate?: string) {
    const request = await this.requireRequestAccess(requestId, actor);
    if (!['pending', 'rejected', 'submitted'].includes(request.status)) throw new BadRequestException('This request is closed for uploads');
    const policy = await this.repository.getPolicy(request.documentTypeId);
    if (!policy) throw new NotFoundException('Document type policy was not found');
    if (!policy.allowedMimeTypes.includes(file.mimetype)) throw new BadRequestException('This file type is not allowed for this document');
    if (file.size <= 0 || file.size > policy.maxFileSizeBytes) throw new BadRequestException(`File must be no larger than ${policy.maxFileSizeBytes} bytes`);
    if (policy.validityPeriodMonths !== null && !asOfDate) throw new BadRequestException('asOfDate is required for this time-bound document');

    const hash = createHash('sha256').update(file.buffer).digest('hex');
    const duplicate = await this.repository.findActiveByHash(request.clientId, hash);
    const quarantineKey = `quarantine/${request.clientId}/${randomUUID()}`;
    await this.storage.putQuarantine({ key: quarantineKey, body: file.buffer, contentType: file.mimetype });

    const now = new Date();
    const document = await this.repository.transaction(async (tx) => {
      const created = await tx.createClientDocument({
        clientId: request.clientId, documentTypeId: request.documentTypeId, requestId, fileUrl: quarantineKey,
        fileHash: hash, originalName: file.originalname, mimeType: file.mimetype, sizeBytes: file.size,
        asOfDate: asOfDate ? new Date(asOfDate) : null, uploadedAt: now, uploadedBy: actor.userId,
        stalenessStatus: this.stalenessFor(asOfDate ? new Date(asOfDate) : null, policy.validityPeriodMonths, now),
        supersededById: null, isActive: false,
      });
      return created;
    });
    // The worker calls completeCleanUpload only after ClamAV reports clean.
    await this.scanner.enqueue({ documentId: document.id, quarantineKey, actor });
    return { document, duplicateOf: duplicate?.id ?? null, scanStatus: 'pending' };
  }

  /** Called exclusively by the malware-scan worker after a clean result. */
  async completeCleanUpload(documentId: string, actor: Actor) {
    const document = await this.repository.getClientDocument(documentId);
    if (!document) throw new NotFoundException('Uploaded document was not found');
    const request = await this.requireRequestAccess(document.requestId, actor);
    const fromStatus = request.status;
    const publicObject = await this.storage.promoteFromQuarantine(document.fileUrl);
    const source = actor.roles.some((role) => STAFF_ROLES.has(role)) ? 'internal_upload' : 'client_upload';
    const now = new Date();
    const updated = await this.repository.transaction(async (tx) => {
      await tx.setDocumentStorageUrl(document.id, publicObject.url);
      await tx.activateDocument(document.id);
      const older = await tx.findActiveByType(request.clientId, request.documentTypeId);
      await tx.markSuperseded(older.filter((item) => item.id !== document.id).map((item) => item.id), document.id);
      const next = await tx.attachDocument(request.id, document.id, source, now);
      if (fromStatus !== 'submitted') await tx.appendHistory({ requestId: request.id, fromStatus, toStatus: 'submitted', changedByUserId: actor.userId, changedBySource: actor.source, notes: 'Malware scan passed', createdAt: now });
      return next;
    });
    if (fromStatus !== 'submitted') await this.events.emit('document.status_changed', { requestId: request.id, engagementId: request.engagementId, clientId: request.clientId, fromStatus, toStatus: 'submitted', actorId: actor.userId });
    return updated;
  }

  async review(requestId: string, actor: Actor, status: Extract<DocumentRequestStatus, 'verified' | 'rejected'>, rejectionReason?: string) {
    if (!actor.roles.some((role) => STAFF_ROLES.has(role))) throw new ForbiddenException('Only staff can review documents');
    const request = await this.requireRequestAccess(requestId, actor);
    if (request.status !== 'submitted') throw new BadRequestException('Only submitted documents can be reviewed');
    if (status === 'rejected' && !rejectionReason?.trim()) throw new BadRequestException('A rejection reason is required');
    const now = new Date();
    const updated = await this.repository.transaction(async (tx) => {
      const next = await tx.transitionRequest({ requestId, toStatus: status, verifiedBy: status === 'verified' ? actor.userId : null, rejectionReason: status === 'rejected' ? rejectionReason!.trim() : null });
      await tx.appendHistory({ requestId, fromStatus: request.status, toStatus: status, changedByUserId: actor.userId, changedBySource: actor.source, notes: status === 'rejected' ? rejectionReason!.trim() : null, createdAt: now });
      return next;
    });
    await this.events.emit('document.status_changed', { requestId, engagementId: request.engagementId, clientId: request.clientId, fromStatus: request.status, toStatus: status, actorId: actor.userId });
    return updated;
  }

  async reuseSuggestions(requestId: string, actor: Actor): Promise<ReuseSuggestion[]> {
    const request = await this.requireRequestAccess(requestId, actor);
    const documents = await this.repository.findActiveByType(request.clientId, request.documentTypeId);
    return documents.map((document) => ({ document, requiresOverride: document.stalenessStatus === 'stale', message: document.stalenessStatus === 'current' ? 'Already on file — reuse this?' : document.stalenessStatus === 'nearing_expiry' ? 'Already on file but nearing expiry — reuse this?' : 'On file but outdated — upload a fresh copy or provide an override reason.' }));
  }

  async reuse(requestId: string, documentId: string, actor: Actor, overrideStale = false, overrideReason?: string) {
    const request = await this.requireRequestAccess(requestId, actor);
    const fromStatus = request.status;
    if (!['pending', 'rejected', 'submitted'].includes(request.status)) throw new BadRequestException('This request is closed for reuse');
    const candidate = (await this.repository.findActiveByType(request.clientId, request.documentTypeId)).find((item) => item.id === documentId);
    if (!candidate) throw new NotFoundException('Reusable document was not found');
    if (candidate.stalenessStatus === 'stale' && (!overrideStale || !overrideReason?.trim())) throw new BadRequestException('A stale document requires an explicit override reason');
    const now = new Date();
    const updated = await this.repository.transaction(async (tx) => {
      const result = await tx.attachDocument(requestId, candidate.id, 'internal_upload', now);
      if (fromStatus !== 'submitted') await tx.appendHistory({ requestId, fromStatus, toStatus: 'submitted', changedByUserId: actor.userId, changedBySource: actor.source, notes: overrideReason?.trim() ?? 'Reused existing client document', createdAt: now });
      return result;
    });
    if (fromStatus !== 'submitted') await this.events.emit('document.status_changed', { requestId, engagementId: request.engagementId, clientId: request.clientId, fromStatus, toStatus: 'submitted', actorId: actor.userId });
    return updated;
  }

  async refreshStaleness(now = new Date()) {
    const documents = await this.repository.listActiveDocumentsForStaleness();
    for (const document of documents) {
      const next = this.stalenessFor(document.asOfDate, document.validityPeriodMonths, now);
      if (next !== document.stalenessStatus) await this.repository.setStaleness(document.id, next);
    }
  }

  private async requireRequestAccess(id: string, actor: Actor) {
    const request = await this.repository.getRequest(id);
    if (!request) throw new NotFoundException('Document request was not found');
    if (actor.clientId && actor.clientId !== request.clientId) throw new ForbiddenException('This request belongs to another client');
    return request;
  }

  private stalenessFor(asOfDate: Date | null, validityMonths: number | null, now: Date): StalenessStatus {
    if (validityMonths === null || !asOfDate) return 'current';
    const expires = new Date(asOfDate); expires.setMonth(expires.getMonth() + validityMonths);
    const nearing = new Date(expires); nearing.setDate(nearing.getDate() - 30);
    return now >= expires ? 'stale' : now >= nearing ? 'nearing_expiry' : 'current';
  }
}
