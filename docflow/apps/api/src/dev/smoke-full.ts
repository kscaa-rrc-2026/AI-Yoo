/* eslint-disable no-console */
import 'reflect-metadata';
import { join } from 'path';
import { rmSync } from 'fs';

/**
 * End-to-end integration smoke for the WHOLE product (Parts A+B+C+D), zero external
 * infra. Boots a real embedded Postgres + the real Nest app and drives the actual
 * cross-module workflow over HTTP:
 *   A login -> B create client + engagement (seeds document_requests) ->
 *   D engagement-started notification -> C client upload (scan -> submitted) ->
 *   D staff notification -> C staff verify -> D client notification -> B progress ->
 *   D reporting. Prints PASS/FAIL and exits non-zero on any failure.
 */

const DB_PORT = 55440;
const API_PORT = 3998;
const DATA_DIR = join(__dirname, '..', '..', '.smoke-full-pgdata');
const STORAGE_DIR = join(__dirname, '..', '..', '.smoke-full-storage');
const BASE = `http://127.0.0.1:${API_PORT}/api/v1`;

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, detail = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`); }
}

async function call(method: string, path: string, opts: { token?: string; body?: unknown; form?: FormData } = {}) {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(opts.body); }
  const res = await fetch(`${BASE}${path}`, { method, headers, body });
  const text = await res.text();
  let parsed: any = null;
  if (text) { try { parsed = JSON.parse(text); } catch { parsed = text; } }
  return { status: res.status, body: parsed };
}

async function main() {
  for (const d of [DATA_DIR, STORAGE_DIR]) {
    try { rmSync(d, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  process.env.NODE_ENV = 'test';
  process.env.DB_HOST = '127.0.0.1';
  process.env.DB_PORT = String(DB_PORT);
  process.env.DB_USER = 'docflow';
  process.env.DB_PASSWORD = 'docflow';
  process.env.DB_NAME = 'docflow';
  process.env.JWT_ACCESS_SECRET = 'smoke-access';
  process.env.JWT_REFRESH_SECRET = 'smoke-refresh';
  process.env.PORT = String(API_PORT);
  process.env.DOCFLOW_STORAGE_DIR = STORAGE_DIR;

  console.log('\n▶ Starting embedded PostgreSQL...');
  // @ts-ignore ESM-only dev dependency
  const EmbeddedPostgres = (await import('embedded-postgres')).default;
  const pg = new EmbeddedPostgres({ databaseDir: DATA_DIR, user: 'docflow', password: 'docflow', port: DB_PORT, persistent: false });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('docflow');

  const { AppDataSource } = await import('../data-source');
  const { NestFactory } = await import('@nestjs/core');
  const { ValidationPipe, VersioningType } = await import('@nestjs/common');
  const { AppModule } = await import('../app.module');
  const bcrypt = await import('bcrypt');

  console.log('▶ Running migrations...');
  await AppDataSource.initialize();
  await AppDataSource.runMigrations();

  console.log('▶ Seeding admin + reference master data...');
  const adminPw = 'AdminPass!2345';
  const [{ id: adminId }] = await AppDataSource.query(
    `INSERT INTO users (email, full_name, password_hash, user_type, role, is_active)
     VALUES ('admin@firm.example','Firm Admin',$1,'staff','admin',true) RETURNING id`,
    [await bcrypt.hash(adminPw, 12)],
  );
  const [{ id: etId }] = await AppDataSource.query(
    `INSERT INTO engagement_types (name, description) VALUES ('ITR Filing','Income tax return') RETURNING id`,
  );
  const [{ id: panTypeId }] = await AppDataSource.query(
    `INSERT INTO document_types (name, validity_period_months) VALUES ('PAN Card', NULL) RETURNING id`,
  );
  const [{ id: bankTypeId }] = await AppDataSource.query(
    `INSERT INTO document_types (name, validity_period_months) VALUES ('Bank Statement', 3) RETURNING id`,
  );
  const [{ id: templateId }] = await AppDataSource.query(
    `INSERT INTO checklist_templates (engagement_type_id, version, name) VALUES ($1, 1, 'ITR Checklist AY2026-27') RETURNING id`,
    [etId],
  );
  await AppDataSource.query(
    `INSERT INTO checklist_template_items (checklist_template_id, document_type_id, title, mandatory, display_order)
     VALUES ($1,$2,'PAN Card', true, 1), ($1,$3,'Bank Statement', true, 2)`,
    [templateId, panTypeId, bankTypeId],
  );

  console.log('▶ Booting integrated API...');
  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.listen(API_PORT);
  console.log(`  API on ${BASE}\n`);

  try {
    console.log('─ A: Auth ─');
    const login = await call('POST', '/auth/login', { body: { email: 'admin@firm.example', password: adminPw } });
    check('admin login', login.status === 200 && !!login.body?.accessToken, `got ${login.status}`);
    const adminToken = login.body?.accessToken;

    console.log('─ B: Engagement & checklist ─');
    const client = await call('POST', '/clients', {
      token: adminToken,
      body: { legalName: 'Acme Pvt Ltd', displayName: 'Acme', primaryEmail: 'owner@acme.example' },
    });
    check('create client', !!client.body?.id, `got ${client.status}`);
    const clientId = client.body?.id;

    // Provision the client's primary-contact login (Part A) so notifications have a recipient.
    const provision = await call('POST', '/users/clients', {
      token: adminToken,
      body: { email: 'owner@acme.example', fullName: 'Acme Owner', clientId, role: 'client_primary' },
    });
    check('provision client user', !!provision.body?.temporaryPassword, `got ${provision.status}`);
    const clientTempPw = provision.body?.temporaryPassword;

    const dueDate = new Date(Date.now() + 5 * 86400000).toISOString();
    const engagement = await call('POST', '/engagements', {
      token: adminToken,
      body: { clientId, engagementTypeId: etId, templateId, name: 'ITR Filing AY 2026-27 - Acme', dueDate },
    });
    check('create engagement (clones checklist -> document_requests)', !!engagement.body?.id, `got ${engagement.status}`);
    const engagementId = engagement.body?.id;

    const reqList = await call('GET', `/document-requests?engagementId=${engagementId}`, { token: adminToken });
    check('engagement seeded 2 document_requests', Array.isArray(reqList.body) && reqList.body.length === 2, `got ${reqList.body?.length}`);
    const panRequest = reqList.body?.find((r: any) => r.documentTypeName === 'PAN Card');
    check('PAN request is pending', panRequest?.status === 'pending', `got ${panRequest?.status}`);

    console.log('─ D: Engagement-started notification ─');
    const clientLogin = await call('POST', '/auth/login', { body: { email: 'owner@acme.example', password: clientTempPw } });
    check('client login', clientLogin.status === 200, `got ${clientLogin.status}`);
    const clientToken = clientLogin.body?.accessToken;
    const clientNotifs1 = await call('GET', '/notifications', { token: clientToken });
    check('client got engagement_started notification', clientNotifs1.body?.data?.some((n: any) => n.type === 'engagement_started'), `count ${clientNotifs1.body?.total}`);

    console.log('─ C: Client upload -> scan -> submitted ─');
    const form = new FormData();
    form.append('file', new Blob([Buffer.from('%PDF-1.4 fake pan')], { type: 'application/pdf' }), 'pan.pdf');
    const upload = await call('POST', `/document-requests/${panRequest.id}/uploads`, { token: clientToken, form });
    check('client uploads PAN', (upload.status === 200 || upload.status === 201) && !!upload.body?.document?.id, `got ${upload.status} ${JSON.stringify(upload.body).slice(0,120)}`);

    const afterUpload = await call('GET', `/document-requests?engagementId=${engagementId}`, { token: adminToken });
    const panAfter = afterUpload.body?.find((r: any) => r.documentTypeName === 'PAN Card');
    check('PAN request now submitted (sync scan passed)', panAfter?.status === 'submitted', `got ${panAfter?.status}`);

    const staffNotifs = await call('GET', '/notifications', { token: adminToken });
    check('staff got document_submitted notification', staffNotifs.body?.data?.some((n: any) => n.type === 'document_submitted'), `count ${staffNotifs.body?.total}`);

    console.log('─ C: Staff verify -> D client notification ─');
    const verify = await call('PATCH', `/document-requests/${panRequest.id}/review`, { token: adminToken, body: { status: 'verified' } });
    check('staff verifies PAN', verify.status === 200 && verify.body?.status === 'verified', `got ${verify.status}/${verify.body?.status}`);
    const clientNotifs2 = await call('GET', '/notifications', { token: clientToken });
    check('client got document_verified notification', clientNotifs2.body?.data?.some((n: any) => n.type === 'document_verified'), `count ${clientNotifs2.body?.total}`);

    console.log('─ C: Reject flow + client scoping ─');
    const bankRequest = reqList.body?.find((r: any) => r.documentTypeName === 'Bank Statement');
    const form2 = new FormData();
    form2.append('file', new Blob([Buffer.from('%PDF-1.4 fake bank')], { type: 'application/pdf' }), 'bank.pdf');
    await call('POST', `/document-requests/${bankRequest.id}/uploads`, { token: clientToken, form, });
    // Bank statement is time-bound -> requires asOfDate; upload without it must 400.
    const badUpload = await call('POST', `/document-requests/${bankRequest.id}/uploads`, { token: clientToken, form: form2 });
    check('time-bound upload without asOfDate rejected (400)', badUpload.status === 400, `got ${badUpload.status}`);

    console.log('─ B: Progress ─');
    const progress = await call('GET', `/engagements/${engagementId}/progress`, { token: adminToken });
    check('progress reflects 1/2 mandatory verified', progress.body?.verifiedMandatory === 1 && progress.body?.totalMandatory === 2, `got ${JSON.stringify(progress.body)}`);
    check('completion percent = 50', progress.body?.completionPercent === 50, `got ${progress.body?.completionPercent}`);

    console.log('─ D: Reporting ─');
    const completion = await call('GET', '/reports/completion-rate-by-engagement-type', { token: adminToken });
    check('completion-rate report runs', Array.isArray(completion.body) && completion.body.length >= 1, `got ${completion.status}`);
    const bottleneck = await call('GET', '/reports/bottlenecks', { token: adminToken });
    check('bottleneck report lists pending Bank Statement', Array.isArray(bottleneck.body) && bottleneck.body.some((r: any) => r.documentTypeName === 'Bank Statement'), `got ${JSON.stringify(bottleneck.body)?.slice(0,120)}`);
    const workload = await call('GET', '/reports/staff-workload', { token: adminToken });
    check('staff-workload report runs', Array.isArray(workload.body), `got ${workload.status}`);

    console.log('─ Client scoping (security) ─');
    const clientReports = await call('GET', '/reports/completion-rate-by-engagement-type', { token: clientToken });
    check('client cannot access reports (403)', clientReports.status === 403, `got ${clientReports.status}`);
  } finally {
    console.log('\n▶ Tearing down...');
    await app.close();
    await AppDataSource.destroy();
    await pg.stop();
    for (const d of [DATA_DIR, STORAGE_DIR]) {
      try { rmSync(d, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }

  console.log(`\n─── RESULT: ${passed} passed, ${failed} failed ───\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => { console.error('\nSMOKE CRASHED:', err); process.exit(1); });
