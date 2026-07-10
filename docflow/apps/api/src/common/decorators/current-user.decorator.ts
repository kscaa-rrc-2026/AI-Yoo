import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthenticatedUser } from '@docflow/shared-types';

/**
 * Injects the authenticated principal into a controller handler.
 * This is the "who is acting" identity other modules use for audit writes (spec 8.1).
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user as AuthenticatedUser;
  },
);
