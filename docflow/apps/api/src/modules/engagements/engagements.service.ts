import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
import {
  AuthenticatedUser,
  ENGAGEMENT_CREATED_EVENT,
  UserType,
} from '@docflow/shared-types';
import { toActorIdentity } from '../../common/actor-map';
import { EngagementChecklistEngine } from './domain/engine';
import { CreateClientDto, CreateEngagementDto, SetDispositionDto, UpdateClientDto } from './dto';

/**
 * Application service for Part B. Wraps the ported domain engine, emits the
 * `engagement.created` event Part D turns into a client notification, and exposes
 * read queries the portals and reporting consume.
 */
@Injectable()
export class EngagementsService {
  constructor(
    private readonly engine: EngagementChecklistEngine,
    private readonly dataSource: DataSource,
    private readonly events: EventEmitter2,
  ) {}

  createClient(user: AuthenticatedUser, dto: CreateClientDto) {
    return this.engine.createClient(toActorIdentity(user), dto);
  }

  updateClient(user: AuthenticatedUser, id: string, dto: UpdateClientDto) {
    return this.engine.updateClient(toActorIdentity(user), id, dto);
  }

  async createEngagement(user: AuthenticatedUser, dto: CreateEngagementDto) {
    const engagement = await this.engine.createEngagement(toActorIdentity(user), {
      clientId: dto.clientId,
      engagementTypeId: dto.engagementTypeId,
      templateId: dto.templateId,
      name: dto.name,
      dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
    });

    // Notify the client's primary contact that a new engagement has started (spec 4.4).
    const contactId = await this.primaryContactUserId(engagement.clientId);
    if (contactId) {
      this.events.emit(ENGAGEMENT_CREATED_EVENT, {
        engagementId: engagement.id,
        engagementTitle: engagement.name,
        clientPrimaryContactUserId: contactId,
      });
    }
    return engagement;
  }

  setDisposition(user: AuthenticatedUser, engagementId: string, itemId: string, dto: SetDispositionDto) {
    return this.engine.setDisposition(toActorIdentity(user), engagementId, itemId, dto);
  }

  getProgress(user: AuthenticatedUser, engagementId: string) {
    return this.engine.getProgress(toActorIdentity(user), engagementId);
  }

  // ---- Read queries (portals + reporting) ---------------------------------

  async listEngagements(user: AuthenticatedUser) {
    const scoped = user.userType === UserType.CLIENT;
    const rows = await this.dataSource.query(
      `SELECT e.id, e.client_id, c.display_name AS client_name, e.engagement_type_id,
              et.name AS engagement_type_name, e.name AS title, e.status,
              e.due_date, e.assigned_staff_id, e.created_at
       FROM engagements e
       JOIN clients c ON c.id = e.client_id
       JOIN engagement_types et ON et.id = e.engagement_type_id
       ${scoped ? 'WHERE e.client_id = $1' : ''}
       ORDER BY e.created_at DESC`,
      scoped ? [user.clientId] : [],
    );
    return rows.map(mapEngagementRow);
  }

  async getEngagementById(id: string) {
    const rows = await this.dataSource.query(
      `SELECT e.id, e.client_id, c.display_name AS client_name, e.engagement_type_id,
              et.name AS engagement_type_name, e.name AS title, e.status,
              e.due_date, e.assigned_staff_id, e.created_at
       FROM engagements e
       JOIN clients c ON c.id = e.client_id
       JOIN engagement_types et ON et.id = e.engagement_type_id
       WHERE e.id = $1`,
      [id],
    );
    return rows[0] ? mapEngagementRow(rows[0]) : undefined;
  }

  async getChecklist(engagementId: string) {
    const rows = await this.dataSource.query(
      `SELECT ec.id, ec.document_type_id, dt.name AS document_type_name, ec.title,
              ec.mandatory, ec.disposition, ec.document_request_id, ec.display_order
       FROM engagement_checklists ec
       JOIN document_types dt ON dt.id = ec.document_type_id
       WHERE ec.engagement_id = $1
       ORDER BY ec.display_order ASC`,
      [engagementId],
    );
    return rows.map((r: Record<string, unknown>) => ({
      id: r.id,
      documentTypeId: r.document_type_id,
      documentTypeName: r.document_type_name,
      title: r.title,
      isMandatory: r.mandatory,
      disposition: r.disposition,
      documentRequestId: r.document_request_id ?? null,
    }));
  }

  private async primaryContactUserId(clientId: string): Promise<string | null> {
    const rows = await this.dataSource.query(
      `SELECT id FROM users WHERE client_id = $1 AND role = 'client_primary' AND is_active = true
       ORDER BY created_at ASC LIMIT 1`,
      [clientId],
    );
    return rows[0]?.id ?? null;
  }
}

function mapEngagementRow(r: Record<string, unknown>) {
  return {
    id: r.id as string,
    clientId: r.client_id as string,
    clientName: r.client_name as string,
    engagementTypeId: r.engagement_type_id as string,
    engagementTypeName: r.engagement_type_name as string,
    title: r.title as string,
    status: r.status as string,
    dueDate: r.due_date ? (r.due_date as Date).toISOString() : null,
    assignedStaffId: (r.assigned_staff_id as string) ?? null,
    createdAt: (r.created_at as Date).toISOString(),
  };
}
