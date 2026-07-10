// Ported verbatim from Part B (`part-b-engagement-checklist/src/engine.ts`) except:
//  - CommonJS imports (no .js suffix),
//  - engagement creation writes the unified EngagementStatus.COLLECTING_DOCUMENTS
//    (Part B's original literal "active" is not a spec-valid engagement status),
//  - the completion check uses the shared DocumentRequestStatus enum.
// The checklist-clone-into-document_requests logic (the B->C seam) is unchanged.
import { DocumentRequestStatus, EngagementStatus } from '@docflow/shared-types';
import { DomainError } from './errors';
import type {
  ActorIdentity,
  ChecklistProgress,
  Client,
  Clock,
  CreateEngagementInput,
  DocumentRequestSeed,
  DocumentRequestWriter,
  Engagement,
  EngagementChecklistItem,
  EngagementRepository,
  Id,
  IdGenerator,
  UpdateChecklistDispositionInput,
} from './types';

const STAFF_ROLES = ['admin', 'partner', 'manager', 'staff'];

export class EngagementChecklistEngine {
  constructor(
    private readonly repository: EngagementRepository,
    private readonly requests: DocumentRequestWriter,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async createClient(
    actor: ActorIdentity,
    input: Pick<Client, 'legalName' | 'displayName' | 'primaryEmail'>,
  ): Promise<Client> {
    this.requireStaff(actor);
    const now = this.clock.now();
    return this.repository.createClient({
      id: this.ids.next(),
      active: true,
      createdAt: now,
      updatedAt: now,
      ...input,
    });
  }

  async updateClient(
    actor: ActorIdentity,
    clientId: Id,
    patch: Partial<Pick<Client, 'legalName' | 'displayName' | 'primaryEmail' | 'active'>>,
  ): Promise<Client> {
    this.requireStaff(actor);
    const client = await this.requireClient(clientId);
    return this.repository.updateClient({ ...client, ...patch, updatedAt: this.clock.now() });
  }

  async createEngagement(actor: ActorIdentity, input: CreateEngagementInput): Promise<Engagement> {
    this.requireStaff(actor);
    const client = await this.requireClient(input.clientId);
    if (!client.active) throw new DomainError('Cannot create an engagement for an inactive client.', 'CONFLICT');

    const [type, template] = await Promise.all([
      this.repository.getEngagementType(input.engagementTypeId),
      this.repository.getTemplate(input.templateId),
    ]);
    if (!type?.active) throw new DomainError('Engagement type was not found or is inactive.', 'NOT_FOUND');
    if (!template?.active || template.engagementTypeId !== type.id) {
      throw new DomainError('Checklist template is unavailable for this engagement type.', 'VALIDATION');
    }
    if (template.items.length === 0) throw new DomainError('Checklist templates require at least one item.', 'VALIDATION');

    return this.repository.withinTransaction(async () => {
      const now = this.clock.now();
      const engagement: Engagement = {
        id: this.ids.next(),
        clientId: client.id,
        engagementTypeId: type.id,
        checklistTemplateId: template.id,
        checklistTemplateVersion: template.version,
        name: input.name,
        dueDate: input.dueDate,
        status: EngagementStatus.COLLECTING_DOCUMENTS,
        createdByUserId: actor.userId,
        createdAt: now,
        updatedAt: now,
      };
      await this.repository.createEngagement(engagement);

      const items: EngagementChecklistItem[] = template.items.map((item) => ({
        id: this.ids.next(),
        engagementId: engagement.id,
        templateItemId: item.id,
        documentTypeId: item.documentTypeId,
        title: item.title,
        instructions: item.instructions,
        mandatory: item.mandatory,
        displayOrder: item.displayOrder,
        disposition: 'required',
      }));
      await this.repository.createChecklistItems(items);

      const seeds: DocumentRequestSeed[] = items.map((item) => ({
        id: this.ids.next(),
        engagementId: engagement.id,
        clientId: client.id,
        checklistItemId: item.id,
        documentTypeId: item.documentTypeId,
        title: item.title,
        mandatory: item.mandatory,
        dueDate: engagement.dueDate,
        createdByUserId: actor.userId,
      }));
      const requestIds = await this.requests.createForEngagement(seeds);
      if (requestIds.length !== items.length) throw new DomainError('Document request creation did not complete.', 'CONFLICT');
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        const requestId = requestIds[index];
        if (!item || !requestId) throw new DomainError('Document request mapping is incomplete.', 'CONFLICT');
        await this.repository.updateChecklistItem({ ...item, documentRequestId: requestId });
      }
      return engagement;
    });
  }

  async setDisposition(
    actor: ActorIdentity,
    engagementId: Id,
    itemId: Id,
    input: UpdateChecklistDispositionInput,
  ): Promise<EngagementChecklistItem> {
    this.requireStaff(actor);
    if (!input.reason.trim()) throw new DomainError('A reason is required when waiving or marking an item not applicable.', 'VALIDATION');
    await this.requireEngagement(engagementId);
    const item = (await this.repository.getChecklistItems(engagementId)).find((candidate) => candidate.id === itemId);
    if (!item) throw new DomainError('Checklist item was not found.', 'NOT_FOUND');
    return this.repository.updateChecklistItem({
      ...item,
      disposition: input.disposition,
      dispositionReason: input.reason.trim(),
      changedByUserId: actor.userId,
      changedAt: this.clock.now(),
    });
  }

  async getProgress(actor: ActorIdentity, engagementId: Id): Promise<ChecklistProgress> {
    const engagement = await this.requireEngagement(engagementId);
    this.requireEngagementAccess(actor, engagement.clientId);
    const items = await this.repository.getChecklistItems(engagementId);
    const mandatory = items.filter((item) => item.mandatory);
    const activeMandatory = mandatory.filter((item) => item.disposition === 'required');
    const statuses = await this.requests.getStatuses(
      activeMandatory.flatMap((item) => (item.documentRequestId ? [item.documentRequestId] : [])),
    );
    const verifiedMandatory = activeMandatory.filter(
      (item) => item.documentRequestId && statuses.get(item.documentRequestId) === DocumentRequestStatus.VERIFIED,
    ).length;
    const denominator = activeMandatory.length;
    return {
      totalMandatory: mandatory.length,
      verifiedMandatory,
      waivedMandatory: mandatory.filter((item) => item.disposition === 'waived').length,
      notApplicableMandatory: mandatory.filter((item) => item.disposition === 'not_applicable').length,
      completionPercent: denominator === 0 ? 100 : Math.round((verifiedMandatory / denominator) * 100),
    };
  }

  private async requireClient(id: Id): Promise<Client> {
    const client = await this.repository.getClient(id);
    if (!client) throw new DomainError('Client was not found.', 'NOT_FOUND');
    return client;
  }

  private async requireEngagement(id: Id): Promise<Engagement> {
    const engagement = await this.repository.getEngagement(id);
    if (!engagement) throw new DomainError('Engagement was not found.', 'NOT_FOUND');
    return engagement;
  }

  private requireStaff(actor: ActorIdentity): void {
    if (!actor.roles.some((role) => STAFF_ROLES.includes(role))) {
      throw new DomainError('Staff access is required.', 'FORBIDDEN');
    }
  }

  private requireEngagementAccess(actor: ActorIdentity, clientId: Id): void {
    if (actor.roles.some((role) => STAFF_ROLES.includes(role))) return;
    if (actor.clientId === clientId) return;
    throw new DomainError("This engagement is outside the actor's client scope.", 'FORBIDDEN');
  }
}
