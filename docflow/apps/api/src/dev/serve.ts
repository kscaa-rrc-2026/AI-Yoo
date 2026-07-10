/* eslint-disable no-console */
import 'reflect-metadata';
import { join } from 'path';
import { existsSync, readFileSync } from 'fs';
import type { Request, Response } from 'express';

/**
 * Persistent local dev server for hands-on testing of Part A — no Docker required.
 *
 * Boots a real embedded PostgreSQL (data persists in .dev-pgdata), runs migrations,
 * seeds an admin, and serves the API over HTTPS (self-signed cert) with a clickable
 * browser test console at the root. Ctrl+C to stop.
 *
 *   npm run serve:dev        (from apps/api)  →  https://localhost:3443
 */

const DB_PORT = 55432;
const HTTPS_PORT = 3443;
const DATA_DIR = join(__dirname, '..', '..', '.dev-pgdata');

async function main() {
  process.env.NODE_ENV = process.env.NODE_ENV ?? 'development';
  process.env.DB_HOST = '127.0.0.1';
  process.env.DB_PORT = String(DB_PORT);
  process.env.DB_USER = 'docflow';
  process.env.DB_PASSWORD = 'docflow';
  process.env.DB_NAME = 'docflow';
  process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret';
  process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret';
  process.env.PORT = String(HTTPS_PORT);

  console.log('▶ Starting embedded PostgreSQL (persistent)...');
  // @ts-ignore - ESM-only package, loaded dynamically in this dev script
  const EmbeddedPostgres = (await import('embedded-postgres')).default;
  const firstRun = !existsSync(join(DATA_DIR, 'postgresql.conf'));
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: 'docflow',
    password: 'docflow',
    port: DB_PORT,
    persistent: true,
  });
  if (firstRun) {
    await pg.initialise();
    await pg.start();
    await pg.createDatabase('docflow');
    console.log('  initialised fresh cluster + docflow database');
  } else {
    await pg.start();
    console.log('  started existing cluster');
  }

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

  console.log('▶ Ensuring seeded admin...');
  const repo = AppDataSource.getRepository(UserEntity);
  const email = 'admin@firm.example';
  const adminPw = 'AdminPass!2345';
  let admin = await repo.findOne({ where: { email } });
  if (!admin) {
    admin = repo.create({
      email,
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
    console.log(`  seeded ${email} / ${adminPw}`);
  } else {
    console.log(`  admin ${email} already present`);
  }

  console.log('▶ Generating self-signed certificate...');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const selfsigned = require('selfsigned');
  // selfsigned v5's generate() is async (WebCrypto-backed) — must be awaited.
  const pems = await selfsigned.generate([{ name: 'commonName', value: 'localhost' }], {
    days: 365,
    keySize: 2048,
    altNames: [
      { type: 2, value: 'localhost' },
      { type: 7, ip: '127.0.0.1' },
    ],
  });

  console.log('▶ Booting NestJS API over HTTPS...');
  const app = await NestFactory.create(AppModule, {
    httpsOptions: { key: pems.private, cert: pems.cert },
    logger: ['error', 'warn'],
  });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.enableCors({ origin: true, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );

  // Serve the browser test console at the root (outside the /api prefix).
  const consoleHtml = readFileSync(join(__dirname, 'console.html'), 'utf8');
  const http = app.getHttpAdapter();
  http.get('/', (_req: Request, res: Response) => res.type('html').send(consoleHtml));
  http.get('/health', (_req: Request, res: Response) => res.json({ status: 'ok' }));

  await app.listen(HTTPS_PORT);

  console.log('\n──────────────────────────────────────────────');
  console.log(`  ✅ DocFlow Part A is running:`);
  console.log(`     Test console:  https://localhost:${HTTPS_PORT}/`);
  console.log(`     API base:      https://localhost:${HTTPS_PORT}/api/v1`);
  console.log(`     Login:         ${email} / ${adminPw}`);
  console.log('  (self-signed cert — accept the browser warning once)');
  console.log('  Press Ctrl+C to stop.');
  console.log('──────────────────────────────────────────────\n');

  const shutdown = async () => {
    console.log('\n▶ Shutting down...');
    try {
      await app.close();
      await AppDataSource.destroy();
      await pg.stop();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('\nDEV SERVER CRASHED:', err);
  process.exit(1);
});
