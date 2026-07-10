import { Permission, UserRole } from '@docflow/shared-types';

/**
 * Role → permission mapping (spec 3.2). Guards check permissions, not roles, so the
 * matrix can be tuned in one place without touching endpoints.
 */
export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  [UserRole.ADMIN]: [
    // Full access — every permission.
    ...Object.values(Permission),
  ],
  [UserRole.MANAGER]: [
    Permission.ENGAGEMENT_MANAGE,
    Permission.DOCUMENT_REQUEST,
    Permission.DOCUMENT_UPLOAD,
    Permission.DOCUMENT_VERIFY,
    Permission.DOCUMENT_REJECT,
    Permission.CHECKLIST_TEMPLATE_MANAGE,
    Permission.REPORT_VIEW,
    Permission.REPORT_EXPORT,
    Permission.CLIENT_ACCOUNT_PROVISION,
  ],
  [UserRole.STAFF]: [
    Permission.DOCUMENT_REQUEST,
    Permission.DOCUMENT_UPLOAD,
    Permission.DOCUMENT_VERIFY,
    Permission.DOCUMENT_REJECT,
    Permission.REPORT_VIEW,
    Permission.CLIENT_ACCOUNT_PROVISION,
  ],
  [UserRole.CLIENT_PRIMARY]: [
    Permission.DOCUMENT_UPLOAD,
  ],
  [UserRole.CLIENT_DELEGATE]: [
    Permission.DOCUMENT_UPLOAD,
  ],
};

/** Permissions that require step-up (fresh re-auth) to exercise (spec 3.1, 3.3). */
export const SENSITIVE_PERMISSIONS: ReadonlySet<Permission> = new Set([
  Permission.DOCUMENT_DELETE,
  Permission.USER_MANAGE,
  Permission.REPORT_EXPORT,
]);

export function permissionsForRole(role: UserRole): Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}
