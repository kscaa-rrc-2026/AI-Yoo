import { Injectable } from '@nestjs/common';
import {
  ChecklistTemplate,
  Client,
  Engagement,
  EngagementChecklistItem,
  EngagementRepository,
  EngagementType,
  Id,
} from '../domain/types';
import { TransactionContext } from './support';
import { EngagementStatus } from '@docflow/shared-types';

/**
 * TypeORM-backed implementation of Part B's EngagementRepository port, using the
 * shared TransactionContext so createEngagement's whole unit (engagement + checklist
 * items + document_requests) commits atomically with the DocumentRequestWriter.
 */
@Injectable()
export class TypeOrmEngagementRepository implements EngagementRepository {
  constructor(private readonly tx: TransactionContext) {}

  private get m() {
    return this.tx.manager;
  }

  async getClient(clientId: Id): Promise<Client | undefined> {
    const rows = await this.m.query(`SELECT * FROM clients WHERE id = $1`, [clientId]);
    return rows[0] ? mapClient(rows[0]) : undefined;
  }

  async createClient(client: Client): Promise<Client> {
    const rows = await this.m.query(
      `INSERT INTO clients (id, legal_name, display_name, primary_email, active, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [client.id, client.legalName, client.displayName, client.primaryEmail, client.active, client.createdAt, client.updatedAt],
    );
    return mapClient(rows[0]);
  }

  async updateClient(client: Client): Promise<Client> {
    await this.m.query(
      `UPDATE clients SET legal_name=$2, display_name=$3, primary_email=$4, active=$5, updated_at=$6
       WHERE id=$1`,
      [client.id, client.legalName, client.displayName, client.primaryEmail, client.active, client.updatedAt],
    );
    return (await this.getClient(client.id))!;
  }

  async getEngagementType(id: Id): Promise<EngagementType | undefined> {
    const rows = await this.m.query(`SELECT * FROM engagement_types WHERE id = $1`, [id]);
    return rows[0] ? mapEngagementType(rows[0]) : undefined;
  }

  async getTemplate(id: Id): Promise<ChecklistTemplate | undefined> {
    const rows = await this.m.query(`SELECT * FROM checklist_templates WHERE id = $1`, [id]);
    if (!rows[0]) return undefined;
    const items = await this.m.query(
      `SELECT * FROM checklist_template_items WHERE checklist_template_id = $1 ORDER BY display_order ASC`,
      [id],
    );
    return {
      id: rows[0].id,
      engagementTypeId: rows[0].engagement_type_id,
      version: rows[0].version,
      name: rows[0].name,
      active: rows[0].active,
      items: items.map((r: Record<string, unknown>) => ({
        id: r.id,
        documentTypeId: r.document_type_id,
        title: r.title,
        instructions: r.instructions ?? undefined,
        mandatory: r.mandatory,
        displayOrder: r.display_order,
      })),
    };
  }

  async createEngagement(engagement: Engagement): Promise<Engagement> {
    const rows = await this.m.query(
      `INSERT INTO engagements
        (id, client_id, engagement_type_id, checklist_template_id, checklist_template_version,
         name, due_date, status, created_by_user_id, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [
        engagement.id, engagement.clientId, engagement.engagementTypeId, engagement.checklistTemplateId,
        engagement.checklistTemplateVersion, engagement.name, engagement.dueDate ?? null, engagement.status,
        engagement.createdByUserId, engagement.createdAt, engagement.updatedAt,
      ],
    );
    return mapEngagement(rows[0]);
  }

  async getEngagement(id: Id): Promise<Engagement | undefined> {
    const rows = await this.m.query(`SELECT * FROM engagements WHERE id = $1`, [id]);
    return rows[0] ? mapEngagement(rows[0]) : undefined;
  }

  async getChecklistItems(engagementId: Id): Promise<readonly EngagementChecklistItem[]> {
    const rows = await this.m.query(
      `SELECT * FROM engagement_checklists WHERE engagement_id = $1 ORDER BY display_order ASC`,
      [engagementId],
    );
    return rows.map(mapChecklistItem);
  }

  async createChecklistItems(items: readonly EngagementChecklistItem[]): Promise<void> {
    for (const item of items) {
      await this.m.query(
        `INSERT INTO engagement_checklists
          (id, engagement_id, template_item_id, document_type_id, document_request_id,
           title, instructions, mandatory, display_order, disposition, disposition_reason,
           changed_by_user_id, changed_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          item.id, item.engagementId, item.templateItemId, item.documentTypeId, item.documentRequestId ?? null,
          item.title, item.instructions ?? null, item.mandatory, item.displayOrder, item.disposition,
          item.dispositionReason ?? null, item.changedByUserId ?? null, item.changedAt ?? null,
        ],
      );
    }
  }

  async updateChecklistItem(item: EngagementChecklistItem): Promise<EngagementChecklistItem> {
    await this.m.query(
      `UPDATE engagement_checklists SET
         document_request_id=$2, disposition=$3, disposition_reason=$4, changed_by_user_id=$5, changed_at=$6
       WHERE id=$1`,
      [
        item.id, item.documentRequestId ?? null, item.disposition, item.dispositionReason ?? null,
        item.changedByUserId ?? null, item.changedAt ?? null,
      ],
    );
    const rows = await this.m.query(`SELECT * FROM engagement_checklists WHERE id = $1`, [item.id]);
    return mapChecklistItem(rows[0]);
  }

  withinTransaction<T>(work: () => Promise<T>): Promise<T> {
    return this.tx.transaction(work);
  }
}

function mapClient(r: Record<string, unknown>): Client {
  return {
    id: r.id as string,
    legalName: r.legal_name as string,
    displayName: r.display_name as string,
    primaryEmail: r.primary_email as string,
    active: r.active as boolean,
    createdAt: r.created_at as Date,
    updatedAt: r.updated_at as Date,
  };
}

function mapEngagementType(r: Record<string, unknown>): EngagementType {
  return {
    id: r.id as string,
    name: r.name as string,
    description: (r.description as string) ?? undefined,
    active: r.active as boolean,
  };
}

function mapEngagement(r: Record<string, unknown>): Engagement {
  return {
    id: r.id as string,
    clientId: r.client_id as string,
    engagementTypeId: r.engagement_type_id as string,
    checklistTemplateId: r.checklist_template_id as string,
    checklistTemplateVersion: r.checklist_template_version as number,
    name: r.name as string,
    dueDate: (r.due_date as Date) ?? undefined,
    status: r.status as EngagementStatus,
    createdByUserId: r.created_by_user_id as string,
    createdAt: r.created_at as Date,
    updatedAt: r.updated_at as Date,
  };
}

function mapChecklistItem(r: Record<string, unknown>): EngagementChecklistItem {
  return {
    id: r.id as string,
    engagementId: r.engagement_id as string,
    templateItemId: r.template_item_id as string,
    documentTypeId: r.document_type_id as string,
    title: r.title as string,
    instructions: (r.instructions as string) ?? undefined,
    mandatory: r.mandatory as boolean,
    displayOrder: r.display_order as number,
    disposition: r.disposition as EngagementChecklistItem['disposition'],
    dispositionReason: (r.disposition_reason as string) ?? undefined,
    changedByUserId: (r.changed_by_user_id as string) ?? undefined,
    changedAt: (r.changed_at as Date) ?? undefined,
    documentRequestId: (r.document_request_id as string) ?? undefined,
  };
}
