import { EngagementStatus } from '../enums';

// Owned by Engineer B (Engagement & Checklist Engine). Part D consumes these shapes read-only.

export interface Client {
  id: string;
  displayName: string;
  kind: 'individual' | 'firm' | 'llp' | 'company';
}

export interface EngagementType {
  id: string;
  name: string; // e.g. "Statutory Audit", "ITR Filing"
}

export interface DocumentType {
  id: string;
  name: string;
  validityPeriodMonths: number | null; // null = never expires
}

export interface Engagement {
  id: string;
  clientId: string;
  clientName: string;
  engagementTypeId: string;
  engagementTypeName: string;
  title: string;
  assessmentYearOrPeriod: string;
  assignedStaffId: string;
  assignedStaffName: string;
  status: EngagementStatus;
  dueDate: string; // ISO 8601 UTC date
  createdAt: string;
  updatedAt: string;
}

export interface EngagementChecklistItem {
  documentTypeId: string;
  documentTypeName: string;
  isMandatory: boolean;
}
