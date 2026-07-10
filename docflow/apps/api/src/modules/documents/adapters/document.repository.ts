import { DataSource, EntityManager } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { ClientDocument, DocumentRequest, DocumentRequestStatus, DocumentTypePolicy, StalenessStatus, StatusHistoryEntry } from '../domain';
import { DocumentRepository } from '../documents.ports';

/**
 * TypeORM-backed implementation of Part C's DocumentRepository port.
 * `transaction()` returns a repository bound to the transactional EntityManager,
 * exactly as the port contract expects (the service calls tx.* inside the callback).
 */
export class TypeOrmDocumentRepository implements DocumentRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly manager?: EntityManager,
  ) {}

  private get m(): EntityManager {
    return this.manager ?? this.dataSource.manager;
  }

  transaction<T>(work: (repository: DocumentRepository) => Promise<T>): Promise<T> {
    return this.dataSource.transaction((manager) =>
      work(new TypeOrmDocumentRepository(this.dataSource, manager)),
    );
  }

  async getRequest(id: string): Promise<DocumentRequest | null> {
    const rows = await this.m.query(`SELECT * FROM document_requests WHERE id = $1`, [id]);
    return rows[0] ? mapRequest(rows[0]) : null;
  }

  async getClientDocument(id: string): Promise<ClientDocument | null> {
    const rows = await this.m.query(`SELECT * FROM client_documents WHERE id = $1`, [id]);
    return rows[0] ? mapDocument(rows[0]) : null;
  }

  async getPolicy(documentTypeId: string): Promise<DocumentTypePolicy | null> {
    const rows = await this.m.query(
      `SELECT id, allowed_mime_types, max_file_size_bytes, validity_period_months
       FROM document_types WHERE id = $1`,
      [documentTypeId],
    );
    if (!rows[0]) return null;
    return {
      id: rows[0].id,
      allowedMimeTypes: rows[0].allowed_mime_types,
      maxFileSizeBytes: rows[0].max_file_size_bytes,
      validityPeriodMonths: rows[0].validity_period_months ?? null,
    };
  }

  async createClientDocument(document: Omit<ClientDocument, 'id'>): Promise<ClientDocument> {
    const id = randomUUID();
    const rows = await this.m.query(
      `INSERT INTO client_documents
        (id, client_id, document_type_id, request_id, file_url, file_hash, original_name,
         mime_type, size_bytes, as_of_date, uploaded_at, uploaded_by, staleness_status,
         superseded_by_id, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
      [
        id, document.clientId, document.documentTypeId, document.requestId, document.fileUrl,
        document.fileHash, document.originalName, document.mimeType, document.sizeBytes,
        document.asOfDate ?? null, document.uploadedAt, document.uploadedBy, document.stalenessStatus,
        document.supersededById ?? null, document.isActive,
      ],
    );
    return mapDocument(rows[0]);
  }

  async setDocumentStorageUrl(id: string, fileUrl: string): Promise<void> {
    await this.m.query(`UPDATE client_documents SET file_url = $2 WHERE id = $1`, [id, fileUrl]);
  }

  async activateDocument(id: string): Promise<void> {
    await this.m.query(`UPDATE client_documents SET is_active = true WHERE id = $1`, [id]);
  }

  async findActiveByHash(clientId: string, hash: string): Promise<ClientDocument | null> {
    const rows = await this.m.query(
      `SELECT * FROM client_documents WHERE client_id = $1 AND file_hash = $2 AND is_active LIMIT 1`,
      [clientId, hash],
    );
    return rows[0] ? mapDocument(rows[0]) : null;
  }

  async findActiveByType(clientId: string, documentTypeId: string): Promise<ClientDocument[]> {
    const rows = await this.m.query(
      `SELECT * FROM client_documents WHERE client_id = $1 AND document_type_id = $2 AND is_active
       ORDER BY uploaded_at DESC`,
      [clientId, documentTypeId],
    );
    return rows.map(mapDocument);
  }

  async markSuperseded(ids: string[], supersededById: string): Promise<void> {
    if (ids.length === 0) return;
    await this.m.query(
      `UPDATE client_documents SET is_active = false, superseded_by_id = $2 WHERE id = ANY($1::uuid[])`,
      [ids, supersededById],
    );
  }

  async attachDocument(
    requestId: string,
    documentId: string,
    source: 'internal_upload' | 'client_upload',
    receivedAt: Date,
  ): Promise<DocumentRequest> {
    await this.m.query(
      `UPDATE document_requests
       SET status = 'submitted', client_document_id = $2, submission_source = $3,
           received_at = $4, updated_at = now()
       WHERE id = $1`,
      [requestId, documentId, source, receivedAt],
    );
    return (await this.getRequest(requestId))!;
  }

  async transitionRequest(input: {
    requestId: string;
    toStatus: DocumentRequestStatus;
    verifiedBy?: string | null;
    rejectionReason?: string | null;
  }): Promise<DocumentRequest> {
    await this.m.query(
      `UPDATE document_requests
       SET status = $2,
           verified_by = $3,
           verified_at = CASE WHEN $2 = 'verified' THEN now() ELSE verified_at END,
           rejection_reason = $4,
           updated_at = now()
       WHERE id = $1`,
      [input.requestId, input.toStatus, input.verifiedBy ?? null, input.rejectionReason ?? null],
    );
    return (await this.getRequest(input.requestId))!;
  }

  async appendHistory(entry: StatusHistoryEntry): Promise<void> {
    await this.m.query(
      `INSERT INTO document_status_history
        (id, document_request_id, from_status, to_status, changed_by_user_id, changed_by_source, notes, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        randomUUID(), entry.requestId, entry.fromStatus, entry.toStatus,
        entry.changedByUserId, entry.changedBySource, entry.notes, entry.createdAt,
      ],
    );
  }

  async setStaleness(id: string, status: StalenessStatus): Promise<void> {
    await this.m.query(`UPDATE client_documents SET staleness_status = $2 WHERE id = $1`, [id, status]);
  }

  async listActiveDocumentsForStaleness(): Promise<Array<ClientDocument & { validityPeriodMonths: number | null }>> {
    const rows = await this.m.query(
      `SELECT cd.*, dt.validity_period_months
       FROM client_documents cd
       JOIN document_types dt ON dt.id = cd.document_type_id
       WHERE cd.is_active`,
    );
    return rows.map((r: Record<string, unknown>) => ({
      ...mapDocument(r),
      validityPeriodMonths: (r.validity_period_months as number) ?? null,
    }));
  }
}

function mapRequest(r: Record<string, unknown>): DocumentRequest {
  return {
    id: r.id as string,
    engagementId: r.engagement_id as string,
    clientId: r.client_id as string,
    documentTypeId: r.document_type_id as string,
    status: r.status as DocumentRequestStatus,
    isMandatory: r.is_mandatory as boolean,
    clientDocumentId: (r.client_document_id as string) ?? null,
    receivedAt: (r.received_at as Date) ?? null,
    verifiedAt: (r.verified_at as Date) ?? null,
    verifiedBy: (r.verified_by as string) ?? null,
    rejectionReason: (r.rejection_reason as string) ?? null,
    submissionSource: (r.submission_source as DocumentRequest['submissionSource']) ?? null,
  };
}

function mapDocument(r: Record<string, unknown>): ClientDocument {
  return {
    id: r.id as string,
    clientId: r.client_id as string,
    documentTypeId: r.document_type_id as string,
    requestId: r.request_id as string,
    fileUrl: r.file_url as string,
    fileHash: r.file_hash as string,
    originalName: r.original_name as string,
    mimeType: r.mime_type as string,
    sizeBytes: r.size_bytes as number,
    asOfDate: r.as_of_date ? new Date(r.as_of_date as string) : null,
    uploadedAt: r.uploaded_at as Date,
    uploadedBy: r.uploaded_by as string,
    stalenessStatus: r.staleness_status as StalenessStatus,
    supersededById: (r.superseded_by_id as string) ?? null,
    isActive: r.is_active as boolean,
  };
}
