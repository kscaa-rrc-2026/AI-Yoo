import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { MOCK_USERS_BY_TOKEN } from '../mocks/mock-data.seed';

/**
 * Stand-in for Part A's real JWT verification middleware (Section 8.2, checklist item 10:
 * "Engineers B, C, and D build against a mocked version of Engineer A's auth middleware —
 * a fixed test JWT — during Phase 1"). Reads `Authorization: Bearer <fixed-test-token>` and
 * resolves it to a seeded AuthUser. Swap this guard's internals for a real JWT verify call
 * against Part A's issued access token at Phase 2 integration — every controller that depends
 * on `req.user` / CurrentUser() does not need to change.
 */
@Injectable()
export class MockAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header: string | undefined = req.headers['authorization'];
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }
    const token = header.slice('Bearer '.length);
    const user = MOCK_USERS_BY_TOKEN[token];
    if (!user) {
      throw new UnauthorizedException('Unrecognised mock token');
    }
    req.user = user;
    return true;
  }
}
