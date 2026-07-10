import { ActorSource, AuthenticatedUser, UserType } from '@docflow/shared-types';

/**
 * Maps Part A's canonical AuthenticatedUser (the single source of truth for identity)
 * onto the actor shapes Parts B and C expect. Part A's UserRole values ('admin' |
 * 'manager' | 'staff' | 'client_primary' | 'client_delegate') already line up with the
 * staff-role sets B and C check, so role goes through as a single-element array.
 */

/** Part B's ActorIdentity. */
export function toActorIdentity(user: AuthenticatedUser): {
  userId: string;
  clientId?: string;
  roles: string[];
} {
  return {
    userId: user.id,
    clientId: user.clientId ?? undefined,
    roles: [user.role],
  };
}

/** Part C's Actor (adds the change source). */
export function toDocumentActor(user: AuthenticatedUser): {
  userId: string;
  clientId?: string;
  roles: string[];
  source: Exclude<ActorSource, ActorSource.SYSTEM_AUTOMATION>;
} {
  return {
    userId: user.id,
    clientId: user.clientId ?? undefined,
    roles: [user.role],
    source: user.userType === UserType.STAFF ? ActorSource.STAFF_PORTAL : ActorSource.CLIENT_PORTAL,
  };
}
