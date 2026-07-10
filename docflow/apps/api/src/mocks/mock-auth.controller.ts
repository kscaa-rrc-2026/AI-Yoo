import { Body, Controller, Post, UnauthorizedException } from '@nestjs/common';
import { MOCK_USERS, MOCK_USERS_BY_TOKEN } from './mock-data.seed';

/**
 * Stand-in login endpoint for Part A. Real module issues JWT access+refresh tokens
 * (Section 3.1); this just maps a seeded email to its fixed test token so the two
 * frontends can drive a normal-looking login screen during Phase 1.
 */
@Controller('auth')
export class MockAuthController {
  @Post('login')
  login(@Body() body: { email: string }) {
    const entry = Object.entries(MOCK_USERS_BY_TOKEN).find(([, user]) => user.email === body.email);
    if (!entry) {
      throw new UnauthorizedException('Unknown mock user email');
    }
    const [token, user] = entry;
    return { accessToken: token, user };
  }

  @Post('dev/list-mock-users')
  listMockUsers() {
    // Convenience for local dev only — lets a login screen offer a picker instead of
    // requiring the tester to remember seeded emails.
    return MOCK_USERS.map((u) => ({ email: u.email, displayName: u.displayName, userType: u.userType }));
  }
}
