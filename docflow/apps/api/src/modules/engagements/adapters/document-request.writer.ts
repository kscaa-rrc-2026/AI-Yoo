import { Injectable } from '@nestjs/common';
import { DocumentRequestStatus } from '@docflow/shared-types';
import { DocumentRequestSeed, DocumentRequestWriter, Id } from '../domain/types';
import { TransactionContext } from './support';

/**
 * Implements Part B's DocumentRequestWriter port against the shared `document_requests`
 * table (owned conceptually by Part C). This is the B->C seam: engagement creation
 * seeds one pending document_request per checklist item, in the same transaction.
 * Request IDs are returned in seed order (the engine maps them back positionally).
 */
@Injectable()
export class DocumentRequestWriterAdapter implements DocumentRequestWriter {
  constructor(private readonly tx: TransactionContext) {}

  async createForEngagement(seeds: readonly DocumentRequestSeed[]): Promise<readonly Id[]> {
    const ids: Id[] = [];
    for (const seed of seeds) {
      const rows = await this.tx.manager.query(
        `INSERT INTO document_requests
          (id, engagement_id, client_id, document_type_id, checklist_item_id, title,
           status, is_mandatory, due_date, requested_at, created_by_user_id)
         VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8, now(), $9)
         RETURNING id`,
        [
          seed.id, seed.engagementId, seed.clientId, seed.documentTypeId, seed.checklistItemId,
          seed.title, seed.mandatory, seed.dueDate ?? null, seed.createdByUserId,
        ],
      );
      ids.push(rows[0].id);
    }
    return ids;
  }

  async getStatuses(requestIds: readonly Id[]): Promise<ReadonlyMap<Id, DocumentRequestStatus>> {
    const result = new Map<Id, DocumentRequestStatus>();
    if (requestIds.length === 0) return result;
    const rows = await this.tx.manager.query(
      `SELECT id, status FROM document_requests WHERE id = ANY($1::uuid[])`,
      [requestIds as Id[]],
    );
    for (const row of rows) {
      result.set(row.id, row.status as DocumentRequestStatus);
    }
    return result;
  }
}
