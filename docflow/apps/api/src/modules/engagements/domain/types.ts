// Ported from Part B (`part-b-engagement-checklist/src/types.ts`), adapted to the
// monorepo: CommonJS (no .js import suffixes) and unified status enums from
// @docflow/shared-types (spec 8.2 rule 9). Domain logic is otherwise unchanged.
import { DocumentRequestStatus, EngagementStatus } from '@docflow/shared-types';

export type Id = string;

export interface ActorIdentity {
  userId: Id;
  clientId?: Id;
  roles: readonly string[];
}

export interface Client {
  id: Id;
  legalName: string;
  displayName: string;
  primaryEmail: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface EngagementType {
  id: Id;
  name: string;
  description?: string;
  active: boolean;
}

export interface DocumentType {
  id: Id;
  name: string;
  validityPeriodMonths?: number;
  active: boolean;
}

export interface ChecklistTemplateItem {
  id: Id;
  documentTypeId: Id;
  title: string;
  instructions?: string;
  mandatory: boolean;
  displayOrder: number;
}

export interface ChecklistTemplate {
  id: Id;
  engagementTypeId: Id;
  version: number;
  name: string;
  active: boolean;
  items: readonly ChecklistTemplateItem[];
}

export interface Engagement {
  id: Id;
  clientId: Id;
  engagementTypeId: Id;
  checklistTemplateId: Id;
  checklistTemplateVersion: number;
  name: string;
  dueDate?: Date;
  status: EngagementStatus;
  createdByUserId: Id;
  createdAt: Date;
  updatedAt: Date;
}

export type ChecklistDispositionValue = 'required' | 'waived' | 'not_applicable';

export interface EngagementChecklistItem {
  id: Id;
  engagementId: Id;
  templateItemId: Id;
  documentTypeId: Id;
  title: string;
  instructions?: string;
  mandatory: boolean;
  displayOrder: number;
  disposition: ChecklistDispositionValue;
  dispositionReason?: string;
  changedByUserId?: Id;
  changedAt?: Date;
  documentRequestId?: Id;
}

export interface DocumentRequestSeed {
  id: Id;
  engagementId: Id;
  clientId: Id;
  checklistItemId: Id;
  documentTypeId: Id;
  title: string;
  mandatory: boolean;
  dueDate?: Date;
  createdByUserId: Id;
}

export interface ChecklistProgress {
  totalMandatory: number;
  verifiedMandatory: number;
  waivedMandatory: number;
  notApplicableMandatory: number;
  completionPercent: number;
}

export interface CreateEngagementInput {
  clientId: Id;
  engagementTypeId: Id;
  templateId: Id;
  name: string;
  dueDate?: Date;
}

export interface UpdateChecklistDispositionInput {
  disposition: Exclude<ChecklistDispositionValue, 'required'>;
  reason: string;
}

// ---- Ports (implemented by TypeORM adapters) -------------------------------

export interface IdGenerator {
  next(): Id;
}

export interface Clock {
  now(): Date;
}

export interface DocumentRequestWriter {
  createForEngagement(seeds: readonly DocumentRequestSeed[]): Promise<readonly Id[]>;
  getStatuses(requestIds: readonly Id[]): Promise<ReadonlyMap<Id, DocumentRequestStatus>>;
}

export interface EngagementRepository {
  getClient(clientId: Id): Promise<Client | undefined>;
  createClient(client: Client): Promise<Client>;
  updateClient(client: Client): Promise<Client>;
  getEngagementType(id: Id): Promise<EngagementType | undefined>;
  getTemplate(id: Id): Promise<ChecklistTemplate | undefined>;
  createEngagement(engagement: Engagement): Promise<Engagement>;
  getEngagement(id: Id): Promise<Engagement | undefined>;
  getChecklistItems(engagementId: Id): Promise<readonly EngagementChecklistItem[]>;
  createChecklistItems(items: readonly EngagementChecklistItem[]): Promise<void>;
  updateChecklistItem(item: EngagementChecklistItem): Promise<EngagementChecklistItem>;
  withinTransaction<T>(work: () => Promise<T>): Promise<T>;
}
