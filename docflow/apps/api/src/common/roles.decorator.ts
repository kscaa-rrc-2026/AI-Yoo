import { SetMetadata } from '@nestjs/common';
import { StaffRole } from '@docflow/shared-types';

export const ROLES_KEY = 'roles';

/** Gate an endpoint to specific staff roles, e.g. @Roles(StaffRole.ADMIN, StaffRole.MANAGER). */
export const Roles = (...roles: StaffRole[]) => SetMetadata(ROLES_KEY, roles);
