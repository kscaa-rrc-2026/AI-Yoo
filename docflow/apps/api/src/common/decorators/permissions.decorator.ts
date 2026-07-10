import { SetMetadata } from '@nestjs/common';
import { Permission } from '@docflow/shared-types';

export const PERMISSIONS_KEY = 'requiredPermissions';

/**
 * Require one or more permissions on a route. Applied together with the RolesGuard.
 * Exposed to Parts B/C/D so they annotate their own endpoints with the same vocabulary.
 */
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
