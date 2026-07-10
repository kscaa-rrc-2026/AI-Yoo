/* eslint-disable no-console */
import 'reflect-metadata';
import { join } from 'path';
import { rmSync } from 'fs';
import { authenticator } from 'otplib';

/**
 * End-to-end smoke test for Part A with ZERO external infrastructure.
 *
 * Spins up a real, throwaway PostgreSQL (embedded — no Docker), runs the migration,
 * boots the actual NestJS app, and drives the real auth flows over HTTP exactly as a
 * portal would. Prints a readable PASS/FAIL report and exits non-zero on any failure.
 *
 * Run with:  npm run smoke  (from apps/api, or `npm run smoke:api` at the repo root)
 */

const DB_PORT = 55432; // dedicated port so it never clashes with a real local Postgres
const API_PORT = 3999;
const DATA_DIR = join(__dirname, '..', '..', '.smoke-pgdata');
const BASE = `http://127.0.0.1:${API_PORT}/api/v1`;

let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, detail = '') {
  if (condition) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name} ${detail ? '— ' + detail : ''}`);
  }
}

interface Http {
  status: number;
  body: any;
}

async function call(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<Http> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  let body: any = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: res.status, body };
}

async function main() {
  // Clean any leftover data dir from a previous run.
  try {
    rmSync(DATA_DIR, { recursive: true, force: true });
  } catch {
    /* ignore */
  }

  // Point the app's config at the embedded instance BEFORE importing app modules.
  process.env.NODE_ENV = 'test';
  process.env.DB_HOST = '127.0.0.1';
  process.env.DB_PORT = String(DB_PORT);
  process.env.DB_USER = 'docflow';
  process.env.DB_PASSWORD = 'docflow';
  process.env.DB_NAME = 'docflow';
  process.env.JWT_ACCESS_SECRET = 'smoke-access-secret';
  process.env.JWT_REFRESH_SECRET = 'smoke-refresh-secret';
  process.env.JWT_ACCESS_TTL = '15m';
  process.env.JWT_REFRESH_TTL = '8h';
  process.env.PORT = String(API_PORT);

  console.log('\n▶ Starting embedded PostgreSQL...');
  // embedded-postgres is ESM-only with an `exports` string the classic TS resolver
  // can't follow; load it dynamically (Node 24 can require ESM) in this dev script.
  // @ts-ignore - no resolvable type declarations under node10 module resolution
  const EmbeddedPostgres = (await import('embedded-postgres')).default;
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: 'docflow',
    password: 'docflow',
    port: DB_PORT,
    persistent: false,
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('docflow');
  console.log(`  embedded Postgres up on :${DB_PORT}`);

  // Lazily import so the env above is in effect when config loads.
  const { AppDataSource } = await import('../data-source');
  const { NestFactory } = await import('@nestjs/core');
  const { ValidationPipe, VersioningType } = await import('@nestjs/common');
  const { AppModule } = await import('../app.module');
  const bcrypt = await import('bcrypt');
  const { UserEntity } = await import('../modules/auth/entities/user.entity');
  const { UserRole, UserType } = await import('@docflow/shared-types');

  console.log('▶ Running migrations...');
  await AppDataSource.initialize();
  await AppDataSource.runMigrations();
  console.log('  migrations applied');

  console.log('▶ Seeding admin...');
  const adminPw = 'AdminPass!2345';
  const repo = AppDataSource.getRepository(UserEntity);
  const admin = repo.create({
    email: 'admin@firm.example',
    fullName: 'Firm Admin',
    passwordHash: await bcrypt.hash(adminPw, 12),
    userType: UserType.STAFF,
    role: UserRole.ADMIN,
    clientId: null,
    isActive: true,
    mustChangePassword: false,
    twoFactorEnabled: false,
  });
  await repo.save(admin);
  console.log('  admin seeded');

  console.log('▶ Booting NestJS API...');
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  await app.listen(API_PORT);
  console.log(`  API listening on ${BASE}\n`);

  try {
    console.log('─ Auth flow tests ─');

    // 1. Reject unauthenticated access to a protected route.
    const noAuth = await call('GET', '/auth/me');
    check('GET /auth/me without token → 401', noAuth.status === 401, `got ${noAuth.status}`);

    // 2. Reject bad credentials.
    const badLogin = await call('POST', '/auth/login', {
      body: { email: 'admin@firm.example', password: 'wrong' },
    });
    check('login with wrong password → 401', badLogin.status === 401, `got ${badLogin.status}`);

    // 3. Admin logs in successfully.
    const login = await call('POST', '/auth/login', {
      body: { email: 'admin@firm.example', password: adminPw },
    });
    check('admin login → 200 + tokens', login.status === 200 && !!login.body?.accessToken, `got ${login.status}`);
    const adminToken: string = login.body?.accessToken;
    const adminRefresh: string = login.body?.refreshToken;

    // 4. /auth/me returns the admin identity.
    const me = await call('GET', '/auth/me', { token: adminToken });
    check('GET /auth/me → admin summary', me.status === 200 && me.body?.role === 'admin', `got ${me.status}/${me.body?.role}`);

    // 5. Refresh rotates tokens.
    const refreshed = await call('POST', '/auth/refresh', { body: { refreshToken: adminRefresh } });
    check('refresh → new access token', refreshed.status === 200 && !!refreshed.body?.accessToken, `got ${refreshed.status}`);

    // 6. Provision a client account (staff-only, permission-gated).
    // Valid v4 UUID (version nibble 4, variant nibble 8) — stands in for a real
    // clients row that Part B will own.
    const clientId = '11111111-1111-4111-8111-111111111111';
    const provision = await call('POST', '/users/clients', {
      token: adminToken,
      body: { email: 'client@acme.example', fullName: 'Acme Pvt Ltd', clientId, role: UserRole.CLIENT_PRIMARY },
    });
    check(
      'provision client → 201 + one-time temp password',
      (provision.status === 201 || provision.status === 200) && !!provision.body?.temporaryPassword,
      `got ${provision.status}`,
    );
    const tempPw: string = provision.body?.temporaryPassword;

    // 7. Client logs in with the temp password; mustChangePassword flag is set.
    const clientLogin = await call('POST', '/auth/login', {
      body: { email: 'client@acme.example', password: tempPw },
    });
    check(
      'client login with temp password → mustChangePassword=true',
      clientLogin.status === 200 && clientLogin.body?.mustChangePassword === true,
      `got ${clientLogin.status}/${clientLogin.body?.mustChangePassword}`,
    );
    const clientToken: string = clientLogin.body?.accessToken;

    // 8. Client cannot reach staff-only endpoints (RBAC).
    const clientForbidden = await call('GET', '/users', { token: clientToken });
    check('client GET /users → 403 (RBAC)', clientForbidden.status === 403, `got ${clientForbidden.status}`);

    // 9. Weak password rejected by policy on change-password.
    const weak = await call('POST', '/auth/change-password', {
      token: clientToken,
      body: { currentPassword: tempPw, newPassword: 'weak' },
    });
    check('change-password with weak password → 400', weak.status === 400, `got ${weak.status}`);

    // 10. Strong password accepted; clears mustChangePassword.
    const strongPw = 'ClientStr0ng!Pass';
    const changed = await call('POST', '/auth/change-password', {
      token: clientToken,
      body: { currentPassword: tempPw, newPassword: strongPw },
    });
    check('change-password with strong password → 204', changed.status === 204, `got ${changed.status}`);

    const reLogin = await call('POST', '/auth/login', {
      body: { email: 'client@acme.example', password: strongPw },
    });
    check(
      'client re-login with new password → mustChangePassword=false',
      reLogin.status === 200 && reLogin.body?.mustChangePassword === false,
      `got ${reLogin.status}/${reLogin.body?.mustChangePassword}`,
    );

    // 11. Staff 2FA setup + confirm, then login requires the TOTP code.
    const setup = await call('POST', '/auth/2fa/setup', { token: adminToken });
    check('2FA setup → otpauth URL + secret', setup.status === 200 && !!setup.body?.secret, `got ${setup.status}`);
    const secret: string = setup.body?.secret;
    const confirm = await call('POST', '/auth/2fa/confirm', {
      token: adminToken,
      body: { totpCode: authenticator.generate(secret) },
    });
    check('2FA confirm → 204', confirm.status === 204, `got ${confirm.status}`);

    const loginNo2fa = await call('POST', '/auth/login', {
      body: { email: 'admin@firm.example', password: adminPw },
    });
    check('admin login without 2FA code → 401 (2FA now mandatory)', loginNo2fa.status === 401, `got ${loginNo2fa.status}`);

    const loginWith2fa = await call('POST', '/auth/login', {
      body: { email: 'admin@firm.example', password: adminPw, totpCode: authenticator.generate(secret) },
    });
    check('admin login with valid 2FA code → 200', loginWith2fa.status === 200 && !!loginWith2fa.body?.accessToken, `got ${loginWith2fa.status}`);

    // 12. Audit log captured the provisioning + 2FA events.
    const auditCount = await AppDataSource.query('SELECT count(*)::int AS c FROM admin_audit_log');
    check('admin_audit_log has entries', auditCount?.[0]?.c >= 2, `count=${auditCount?.[0]?.c}`);
  } finally {
    console.log('\n▶ Tearing down...');
    await app.close();
    await AppDataSource.destroy();
    await pg.stop();
    try {
      rmSync(DATA_DIR, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }

  console.log(`\n─── RESULT: ${passed} passed, ${failed} failed ───\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('\nSMOKE RUN CRASHED:', err);
  process.exit(1);
});
