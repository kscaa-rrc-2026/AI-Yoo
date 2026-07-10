import { ForbiddenException } from '@nestjs/common';
import { AuthenticatedUser, UserType } from '@docflow/shared-types';

/**
 * Row-level access enforcement for client-scoped resources (spec 3.3).
 *
 * Part A exposes this so Parts B/C/D enforce the same rule in their query layer:
 * a client user may only ever touch rows belonging to their own client_id, and that
 * client_id comes from the authenticated session — NEVER from a value the frontend
 * passed in. Staff bypass this check (their access is governed by RBAC + assignment).
 *
 * Usage in another module's service:
 *   const doc = await this.repo.findOneOrFail(...);
 *   assertClientScope(currentUser, doc.clientId);
 */
export function assertClientScope(
  user: AuthenticatedUser,
  resourceClientId: string | null | undefined,
): void {
  if (user.userType === UserType.STAFF) {
    return; // staff scope is handled by RBAC + engagement assignment, not client_id
  }
  if (!user.clientId || user.clientId !== resourceClientId) {
    throw new ForbiddenException('Resource is outside your account scope');
  }
}

/** True when the caller is a client user (useful for branching in shared code). */
export function isClientUser(user: AuthenticatedUser): boolean {
  return user.userType === UserType.CLIENT;
}
