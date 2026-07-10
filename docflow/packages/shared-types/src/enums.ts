// Frozen per docs/api-contracts.md (Section 8.2). Defined once, imported by every module/app.
// Ownership: engagement/document enums mirror what Engineers B/C will define in the real build;
// Part D depends on these shapes for mocks + notification triggers.

export enum UserType {
  STAFF = 'staff',
  CLIENT = 'client',
}

export enum StaffRole {
  ADMIN = 'admin',
  MANAGER = 'manager',
  STAFF = 'staff',
}

export enum ClientRole {
  PRIMARY = 'primary',
  DELEGATE = 'delegate',
}

export enum EngagementStatus {
  NOT_STARTED = 'not_started',
  COLLECTING_DOCUMENTS = 'collecting_documents',
  UNDER_REVIEW = 'under_review',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
}

export enum DocumentRequestStatus {
  PENDING = 'pending',
  SUBMITTED = 'submitted',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  WAIVED = 'waived',
}

export enum SubmissionSource {
  INTERNAL_UPLOAD = 'internal_upload',
  CLIENT_UPLOAD = 'client_upload',
}

export enum StalenessStatus {
  CURRENT = 'current',
  NEARING_EXPIRY = 'nearing_expiry',
  STALE = 'stale',
}

export enum ChangedBySource {
  STAFF_PORTAL = 'staff_portal',
  CLIENT_PORTAL = 'client_portal',
  SYSTEM_AUTOMATION = 'system_automation',
}

export enum NotificationType {
  ENGAGEMENT_STARTED = 'engagement_started',
  DOCUMENT_REJECTED = 'document_rejected',
  DOCUMENT_VERIFIED = 'document_verified',
  // Staff-facing: a client uploaded something and it's awaiting review (Section 5.1 bell use case).
  // Not one of the client-facing triggers explicitly listed in the Section 4.4 table, but that
  // table is introduced with "type enum ... / etc." — this fills the staff-side gap.
  DOCUMENT_SUBMITTED = 'document_submitted',
  DEADLINE_REMINDER = 'deadline_reminder',
  OVERDUE_ESCALATION = 'overdue_escalation',
}
