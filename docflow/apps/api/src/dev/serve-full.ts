/* eslint-disable no-console */
import 'reflect-metadata';
import { join } from 'path';
import { existsSync, readFileSync } from 'fs';
import type { Request, Response } from 'express';

/**
 * Persistent local dev server for the FULL integrated product (Parts A+B+C+D) — no
 * Docker. Boots a real embedded Postgres (data persists in .dev-full-pgdata), runs
 * migrations, seeds an admin + reference master data, and serves the whole API over
 * HTTPS with a browser console that walks the end-to-end workflow. Ctrl+C to stop.
 *
 *   npm run serve:full   ->  https://localhost:3444
 */

const DB_PORT = 55441;
const HTTPS_PORT = 3444;
const DATA_DIR = join(__dirname, '..', '..', '.dev-full-pgdata');
const STORAGE_DIR = join(__dirname, '..', '..', '.dev-full-storage');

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
  process.env.DOCFLOW_STORAGE_DIR = STORAGE_DIR;

  console.log('▶ Starting embedded PostgreSQL (persistent)...');
  // @ts-ignore ESM-only dev dependency
  const EmbeddedPostgres = (await import('embedded-postgres')).default;
  const firstRun = !existsSync(join(DATA_DIR, 'postgresql.conf'));
  const pg = new EmbeddedPostgres({ databaseDir: DATA_DIR, user: 'docflow', password: 'docflow', port: DB_PORT, persistent: true });
  if (firstRun) {
    await pg.initialise();
    await pg.start();
    await pg.createDatabase('docflow');
  } else {
    await pg.start();
  }

  const { AppDataSource } = await import('../data-source');
  const { NestFactory } = await import('@nestjs/core');
  const { ValidationPipe, VersioningType } = await import('@nestjs/common');
  const { AppModule } = await import('../app.module');
  const bcrypt = await import('bcrypt');

  console.log('▶ Running migrations...');
  await AppDataSource.initialize();
  await AppDataSource.runMigrations();

  console.log('▶ Seeding admin + reference data (idempotent)...');
  const adminPw = 'AdminPass!2345';
  const existingAdmin = await AppDataSource.query(`SELECT id FROM users WHERE email = 'admin@firm.example'`);
  if (existingAdmin.length === 0) {
    await AppDataSource.query(
      `INSERT INTO users (email, full_name, password_hash, user_type, role, is_active)
       VALUES ('admin@firm.example','Firm Admin',$1,'staff','admin',true)`,
      [await bcrypt.hash(adminPw, 12)],
    );
  }
  const hasTypes = await AppDataSource.query(`SELECT id FROM engagement_types LIMIT 1`);
  if (hasTypes.length === 0) {
    const [{ id: etId }] = await AppDataSource.query(`INSERT INTO engagement_types (name, description) VALUES ('ITR Filing','Income tax return') RETURNING id`);
    const [{ id: panId }] = await AppDataSource.query(`INSERT INTO document_types (name, validity_period_months) VALUES ('PAN Card', NULL) RETURNING id`);
    const [{ id: bankId }] = await AppDataSource.query(`INSERT INTO document_types (name, validity_period_months) VALUES ('Bank Statement', 3) RETURNING id`);
    const [{ id: tplId }] = await AppDataSource.query(`INSERT INTO checklist_templates (engagement_type_id, version, name) VALUES ($1,1,'ITR Checklist AY2026-27') RETURNING id`, [etId]);
    await AppDataSource.query(
      `INSERT INTO checklist_template_items (checklist_template_id, document_type_id, title, mandatory, display_order)
       VALUES ($1,$2,'PAN Card',true,1),($1,$3,'Bank Statement',true,2)`,
      [tplId, panId, bankId],
    );
  }

  console.log('▶ Generating self-signed certificate...');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const selfsigned = require('selfsigned');
  const pems = await selfsigned.generate([{ name: 'commonName', value: 'localhost' }], {
    days: 365, keySize: 2048,
    altNames: [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }],
  });

  console.log('▶ Booting integrated API over HTTPS...');
  const app = await NestFactory.create(AppModule, { httpsOptions: { key: pems.private, cert: pems.cert }, logger: ['error', 'warn'] });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.enableCors({ origin: true, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));

  const consoleHtml = readFileSync(join(__dirname, 'console-full.html'), 'utf8');
  const http = app.getHttpAdapter();
  http.get('/', (_req: Request, res: Response) => res.type('html').send(consoleHtml));
  http.get('/health', (_req: Request, res: Response) => res.json({ status: 'ok' }));
  // Dev-only helper so the console knows the seeded reference IDs (public, dev server only).
  http.get('/dev/reference', async (_req: Request, res: Response) => {
    const [et] = await AppDataSource.query(`SELECT id, name FROM engagement_types ORDER BY name LIMIT 1`);
    const [tpl] = await AppDataSource.query(`SELECT id, name FROM checklist_templates ORDER BY version LIMIT 1`);
    const docTypes = await AppDataSource.query(`SELECT id, name, validity_period_months FROM document_types ORDER BY name`);
    res.json({ engagementTypeId: et?.id, engagementTypeName: et?.name, templateId: tpl?.id, documentTypes: docTypes });
  });

  await app.listen(HTTPS_PORT);

  console.log('\n──────────────────────────────────────────────');
  console.log('  ✅ DocFlow (Parts A+B+C+D) is running:');
  console.log(`     Test console:  https://localhost:${HTTPS_PORT}/`);
  console.log(`     API base:      https://localhost:${HTTPS_PORT}/api/v1`);
  console.log(`     Admin login:   admin@firm.example / ${adminPw}`);
  console.log('  (self-signed cert — accept the browser warning once)');
  console.log('  Press Ctrl+C to stop.');
  console.log('──────────────────────────────────────────────\n');

  const shutdown = async () => {
    console.log('\n▶ Shutting down...');
    try { await app.close(); await AppDataSource.destroy(); await pg.stop(); } finally { process.exit(0); }
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => { console.error('\nDEV SERVER CRASHED:', err); process.exit(1); });
