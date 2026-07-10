// ============================================================================
// Enums — defined ONCE here, imported everywhere (spec 8.2 rule 9).
// ============================================================================

// ---- Auth & Users (OWNED BY PART A) --------------------------------------

/** Top-level trust boundary. Staff and clients share one table, split by this. (spec 3.1) */
export enum UserType {
  STAFF = 'staff',
  CLIENT = 'client',
}

/** Role-based access control roles (spec 3.2). */
export enum UserRole {
  ADMIN = 'admin', // Admin / Partner — full access
  MANAGER = 'manager', // Full access to assigned engagements
  STAFF = 'staff', // Staff / Article — assigned engagements only
  CLIENT_PRIMARY = 'client_primary', // Client primary contact
  CLIENT_DELEGATE = 'client_delegate', // Client delegate — upload-only to a specific engagement
}

/** Fine-grained permissions attached to roles. Guards check these, not roles directly,
 *  so the role→permission mapping can evolve without touching every endpoint. */
export enum Permission {
  // Engagement / document management
  ENGAGEMENT_MANAGE = 'engagement:manage',
  DOCUMENT_REQUEST = 'document:request',
  DOCUMENT_UPLOAD = 'document:upload',
  DOCUMENT_VERIFY = 'document:verify',
  DOCUMENT_REJECT = 'document:reject',
  DOCUMENT_DELETE = 'document:delete',
  // Templates & reporting
  CHECKLIST_TEMPLATE_MANAGE = 'checklist:template:manage',
  REPORT_VIEW = 'report:view',
  REPORT_EXPORT = 'report:export',
  // User & account administration
  USER_MANAGE = 'user:manage',
  CLIENT_ACCOUNT_PROVISION = 'client:provision',
}

/** Source of an audited action — mirrors document_status_history.changed_by_source (spec 2.2). */
export enum ActorSource {
  STAFF_PORTAL = 'staff_portal',
  CLIENT_PORTAL = 'client_portal',
  SYSTEM_AUTOMATION = 'system_automation',
}

/** Categories of admin_audit_log events (spec 3.3). */
export enum AdminAuditAction {
  USER_CREATED = 'user_created',
  CLIENT_PROVISIONED = 'client_provisioned',
  ROLE_CHANGED = 'role_changed',
  PERMISSION_GRANTED = 'permission_granted',
  PASSWORD_RESET = 'password_reset',
  USER_DEACTIVATED = 'user_deactivated',
  USER_REACTIVATED = 'user_reactivated',
  TWO_FACTOR_ENABLED = 'two_factor_enabled',
  TWO_FACTOR_RESET = 'two_factor_reset',
  SESSIONS_REVOKED = 'sessions_revoked',
}

// ---- Placeholders OWNED BY OTHER PARTS ------------------------------------
// Defined here (foundation) so Part A's contracts compile and B/C/D import the
// same values. Part B/C own the behaviour behind them.

/** engagements.status (spec 2.2) — OWNED BY PART B. */
export enum EngagementStatus {
  NOT_STARTED = 'not_started',
  COLLECTING_DOCUMENTS = 'collecting_documents',
  UNDER_REVIEW = 'under_review',
  COMPLETED = 'completed',
  ON_HOLD = 'on_hold',
}

/** document_requests.status (spec 2.2) — OWNED BY PART C. */
export enum DocumentRequestStatus {
  PENDING = 'pending',
  SUBMITTED = 'submitted',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
  WAIVED = 'waived',
}

/** Per-engagement checklist item disposition (spec 4.2) — OWNED BY PART B. */
export enum ChecklistDisposition {
  REQUIRED = 'required',
  WAIVED = 'waived',
  NOT_APPLICABLE = 'not_applicable',
}

/** Who put the file in (document_requests.submission_source) — OWNED BY PART C. */
export enum SubmissionSource {
  INTERNAL_UPLOAD = 'internal_upload',
  CLIENT_UPLOAD = 'client_upload',
}

/** client_documents.staleness_status (spec 2.2), derived — OWNED BY PART C. */
export enum StalenessStatus {
  CURRENT = 'current',
  NEARING_EXPIRY = 'nearing_expiry',
  STALE = 'stale',
}

/** In-app notification categories (spec 4.4) — OWNED BY PART D. */
export enum NotificationType {
  ENGAGEMENT_STARTED = 'engagement_started',
  DOCUMENT_SUBMITTED = 'document_submitted',
  DOCUMENT_VERIFIED = 'document_verified',
  DOCUMENT_REJECTED = 'document_rejected',
  DEADLINE_REMINDER = 'deadline_reminder',
  OVERDUE_ESCALATION = 'overdue_escalation',
}

/**
 * Canonical cross-module event names (spec 4.3/4.4). Defined once here so the
 * emitter (Part C) and the listener (Part D) can never drift on the string —
 * this reconciles the underscore/hyphen mismatch found at integration.
 */
export const DOCUMENT_STATUS_CHANGED_EVENT = 'document.status_changed';
export const ENGAGEMENT_CREATED_EVENT = 'engagement.created';
