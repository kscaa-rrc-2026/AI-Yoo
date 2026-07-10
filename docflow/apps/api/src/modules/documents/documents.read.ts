import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * Read-side queries over document_requests for the portals and Part D reporting
 * (the ported Part C service only exposes command methods). Returns the denormalized
 * DocumentRequest shape the client portal + reporting expect.
 */
@Injectable()
export class DocumentsReadService {
  constructor(private readonly dataSource: DataSource) {}

  listForClient(clientId: string) {
    return this.query(`WHERE dr.client_id = $1`, [clientId]);
  }

  listForEngagement(engagementId: string) {
    return this.query(`WHERE dr.engagement_id = $1`, [engagementId]);
  }

  private async query(where: string, params: unknown[]) {
    const rows = await this.dataSource.query(
      `SELECT dr.id, dr.engagement_id, dr.document_type_id, dt.name AS document_type_name,
              dr.client_document_id, dr.status, dr.is_mandatory, dr.requested_at,
              dr.received_at, dr.verified_at, dr.verified_by, dr.rejection_reason,
              dr.submission_source, dr.due_date
       FROM document_requests dr
       JOIN document_types dt ON dt.id = dr.document_type_id
       ${where}
       ORDER BY dr.requested_at ASC`,
      params,
    );
    return rows.map((r: Record<string, unknown>) => ({
      id: r.id,
      engagementId: r.engagement_id,
      documentTypeId: r.document_type_id,
      documentTypeName: r.document_type_name,
      clientDocumentId: r.client_document_id ?? null,
      status: r.status,
      isMandatory: r.is_mandatory,
      requestedAt: (r.requested_at as Date)?.toISOString?.() ?? r.requested_at,
      receivedAt: r.received_at ? (r.received_at as Date).toISOString() : null,
      verifiedAt: r.verified_at ? (r.verified_at as Date).toISOString() : null,
      verifiedBy: r.verified_by ?? null,
      rejectionReason: r.rejection_reason ?? null,
      submissionSource: r.submission_source ?? null,
      dueDate: r.due_date ? (r.due_date as Date).toISOString() : null,
    }));
  }
}
