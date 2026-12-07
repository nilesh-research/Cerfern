/**
 * Database-backed integration tests. They run against MONGODB_TEST_URI or an in-memory
 * MongoDB (mongodb-memory-server). If neither is available they are skipped, unless
 * REQUIRE_DB_TESTS=1 (set in CI) in which case the suite fails loudly.
 */
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../../src/server/app';
import { connectDb, disconnectDb } from '../../src/server/db/connect';
import { runRetention } from '../../src/server/jobs/retention';
import { setStorage } from '../../src/server/lib/storage';
import { contentModel } from '../../src/server/models/content';
import { ApplicationModel, AuditLogModel, LeadModel, OutboxModel, UserModel } from '../../src/server/models/system';
import { hashPassword } from '../../src/server/modules/auth/passwords';
import { seed } from '../../src/server/scripts/seed';
import { defaultInvoiceProfile, itemRow, newInvoiceDoc, type InvoiceDoc } from '@cerfern/shared';
import { memoryStorage, PDF } from './helpers';

const ORIGIN = 'http://localhost:3000';
const PW = 'correct horse battery staple 42';
let mongod: MongoMemoryServer | undefined;

async function resolveUri(): Promise<string | null> {
  if (process.env.MONGODB_TEST_URI) return process.env.MONGODB_TEST_URI;
  try {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    mongod = await MongoMemoryServer.create();
    return mongod.getUri('cerfern_test');
  } catch (err) {
    if (process.env.REQUIRE_DB_TESTS === '1') throw err;
    return null;
  }
}
const uri = await resolveUri();
const store = memoryStorage();

type Agent = ReturnType<typeof request.agent>;
async function csrf(agent: Agent): Promise<string> {
  const r = await agent.get('/api/v1/auth/csrf');
  return (r.body as { data: { token: string } }).data.token;
}
async function login(
  agent: Agent,
  email: string,
  password = PW,
): Promise<{ status: number; token: string; body: unknown; refresh: string }> {
  const t = await csrf(agent);
  const r = await agent.post('/api/v1/auth/login').set('origin', ORIGIN).set('x-csrf-token', t).send({ email, password });
  const setCookie = r.headers['set-cookie'] as unknown as string[] | undefined;
  const refresh = (setCookie ?? []).map((c) => /^cf_rt=([^;]+)/.exec(c)?.[1]).find(Boolean) ?? '';
  const token = await csrf(agent);
  return { status: r.status, token, body: r.body, refresh };
}
const send = (agent: Agent, method: 'post' | 'put' | 'patch' | 'delete', path: string, token: string) =>
  agent[method](path).set('origin', ORIGIN).set('x-csrf-token', token);

describe.skipIf(!uri)('integration (MongoDB)', () => {
  const app = createApp();
  beforeAll(async () => {
    if (!uri) return;
    await connectDb(uri);
    const { default: mongoose } = await import('mongoose');
    await mongoose.connection.db?.dropDatabase();
    await seed(true);
    setStorage(store);
    const passwordHash = await hashPassword(PW);
    await UserModel.create([
      { email: 'admin@example.test', name: 'Admin', role: 'admin', passwordHash },
      { email: 'editor@example.test', name: 'Editor', role: 'editor', passwordHash },
      { email: 'fresh@example.test', name: 'Fresh', role: 'editor', passwordHash, mustChangePassword: true },
      { email: 'lock@example.test', name: 'Lock', role: 'editor', passwordHash },
    ]);
  });
  afterAll(async () => {
    await disconnectDb();
    await mongod?.stop();
  });

  describe('authentication & sessions', () => {
    it('signs in and reads the session', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      expect(l.status).toBe(200);
      const me = await a.get('/api/v1/auth/me');
      expect(me.status).toBe(200);
      expect((me.body as { data: { role: string } }).data.role).toBe('admin');
    });
    it('uses one generic message for bad email and bad password', async () => {
      const a = request.agent(app);
      const bad1 = await login(a, 'nobody@example.test');
      const bad2 = await login(a, 'admin@example.test', 'wrong password value');
      expect(bad1.status).toBe(401);
      expect(bad2.status).toBe(401);
      expect(JSON.stringify(bad1.body)).toBe(JSON.stringify(bad2.body));
    });
    it('locks the account after 5 failures and audit-logs it', async () => {
      const a = request.agent(app);
      for (let i = 0; i < 5; i++) await login(a, 'lock@example.test', 'wrong password value');
      const locked = await login(a, 'lock@example.test');
      expect(locked.status).toBe(423);
      expect(await AuditLogModel.countDocuments({ action: 'auth.locked' })).toBeGreaterThan(0);
    });
    it('rotates refresh tokens and revokes the family on reuse', async () => {
      const a = request.agent(app);
      const l = await login(a, 'editor@example.test');
      const oldRefresh = l.refresh;
      expect(oldRefresh).not.toBe('');
      const r1 = await send(a, 'post', '/api/v1/auth/refresh', l.token);
      expect(r1.status).toBe(200);
      // Replay the old refresh token from another client.
      const attacker = request.agent(app);
      const t = await csrf(attacker);
      const replay = await attacker
        .post('/api/v1/auth/refresh')
        .set('origin', ORIGIN)
        .set('x-csrf-token', t)
        .set('cookie', `cf_csrf=${t}; cf_rt=${oldRefresh}`);
      expect(replay.status).toBe(401);
      // The legitimate (rotated) session is revoked too.
      const r2 = await send(a, 'post', '/api/v1/auth/refresh', l.token);
      expect(r2.status).toBe(401);
      expect(await AuditLogModel.countDocuments({ action: 'auth.refresh_reuse' })).toBeGreaterThan(0);
    });
    it('forces a password change before any admin access', async () => {
      const a = request.agent(app);
      const l = await login(a, 'fresh@example.test');
      const blocked = await a.get('/api/v1/admin/leads');
      expect(blocked.status).toBe(403);
      expect((blocked.body as { error: { code: string } }).error.code).toBe('PASSWORD_CHANGE_REQUIRED');
      const weak = await send(a, 'post', '/api/v1/auth/password', l.token).send({ currentPassword: PW, newPassword: 'short' });
      expect(weak.status).toBe(422);
      const changed = await send(a, 'post', '/api/v1/auth/password', l.token).send({
        currentPassword: PW,
        newPassword: 'a much better passphrase 2026',
      });
      expect(changed.status).toBe(200);
      expect((await a.get('/api/v1/admin/leads')).status).toBe(200);
    });
    it('logout-all invalidates existing access tokens', async () => {
      const a = request.agent(app);
      const b = request.agent(app);
      await login(a, 'admin@example.test');
      const lb = await login(b, 'admin@example.test');
      expect((await a.get('/api/v1/auth/me')).status).toBe(200);
      expect((await send(b, 'post', '/api/v1/auth/logout-all', lb.token)).status).toBe(204);
      expect((await a.get('/api/v1/auth/me')).status).toBe(401);
    });
  });

  describe('RBAC matrix (signed in)', () => {
    const adminOnly: ['get' | 'put' | 'post' | 'delete', string][] = [
      ['get', '/api/v1/admin/users'],
      ['get', '/api/v1/admin/audit-logs'],
      ['get', '/api/v1/admin/backup/export'],
      ['put', '/api/v1/admin/settings'],
      ['post', '/api/v1/admin/privacy/export'],
      ['delete', '/api/v1/admin/faqs/507f1f77bcf86cd799439011'],
      ['post', '/api/v1/admin/redirects'],
    ];
    it.each(adminOnly)('editor gets 403 on %s %s', async (method, path) => {
      const a = request.agent(app);
      const l = await login(a, 'editor@example.test');
      const r = method === 'get' ? await a.get(path) : await send(a, method, path, l.token).send({});
      expect(r.status).toBe(403);
    });
    it('editor can manage content and inbox', async () => {
      const a = request.agent(app);
      await login(a, 'editor@example.test');
      expect((await a.get('/api/v1/admin/faqs')).status).toBe(200);
      expect((await a.get('/api/v1/admin/leads')).status).toBe(200);
      expect((await a.get('/api/v1/admin/dashboard/stats')).status).toBe(200);
    });
    it('rejects mutations without the CSRF header', async () => {
      const a = request.agent(app);
      await login(a, 'admin@example.test');
      const r = await a.post('/api/v1/admin/faqs').set('origin', ORIGIN).send({ q: 'x', a: 'y' });
      expect(r.status).toBe(403);
    });
  });

  describe('content CRUD + list contract', () => {
    it('creates, lists with pagination edge cases, reorders and deletes', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      for (let i = 0; i < 12; i++) {
        const r = await send(a, 'post', '/api/v1/admin/faqs', l.token).send({ page: 'home', q: `Question ${i}?`, a: 'Answer' });
        expect(r.status).toBe(201);
      }
      const capped = await a.get('/api/v1/admin/faqs?page=0&limit=5000&sort=passwordHash');
      expect(capped.status).toBe(200);
      expect(capped.body.meta).toMatchObject({ page: 1, limit: 100 });
      const beyond = await a.get('/api/v1/admin/faqs?page=999&limit=10');
      expect(beyond.body.data).toEqual([]);
      expect(beyond.body.meta.hasNext).toBe(false);
      const paged = await a.get('/api/v1/admin/faqs?page=2&limit=5&sort=-order');
      expect(paged.body.data).toHaveLength(5);
      expect(paged.body.meta.hasPrev).toBe(true);
      const rx = await a.get(`/api/v1/admin/faqs?q=${encodeURIComponent('.*')}`);
      expect(rx.body.meta.total).toBe(0);
      const polluted = await a.get('/api/v1/admin/faqs?page=1&page=2');
      expect(polluted.status).toBe(400);
      const all = await a.get('/api/v1/admin/faqs/all');
      const ids = (all.body.data as { id: string }[]).map((x) => x.id).reverse();
      expect((await send(a, 'patch', '/api/v1/admin/faqs/reorder', l.token).send({ ids })).status).toBe(204);
      const first = await a.get('/api/v1/admin/faqs?sort=order&limit=1');
      expect(first.body.data[0].id).toBe(ids[0]);
      const bulk = await send(a, 'post', '/api/v1/admin/faqs/bulk', l.token).send({
        ids: ids.slice(0, 3),
        action: 'setActive',
        active: false,
      });
      expect(bulk.body.data.affected).toBe(3);
      expect((await send(a, 'delete', `/api/v1/admin/faqs/${ids[0] ?? ''}`, l.token)).status).toBe(204);
    });
    it('rejects dangerous URLs and foreign image hosts', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      const js = await send(a, 'post', '/api/v1/admin/caseStudies', l.token).send({
        client: 'X',
        title: 'T',
        summary: 'S',
        url: 'javascript:alert(1)',
      });
      expect(js.status).toBe(422);
      const foreign = await send(a, 'post', '/api/v1/admin/clients', l.token).send({
        name: 'X',
        logo: { url: 'https://evil.example.com/x.png', alt: 'x' },
      });
      expect(foreign.status).toBe(422);
    });
    it('keeps old job slugs as redirects', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      await send(a, 'patch', '/api/v1/admin/pages/careers/visibility', l.token).send({ hidden: false });
      const job = await contentModel('jobs')
        .findOne({ slug: 'qa-automation-engineer' })
        .lean<{ _id: unknown; title: string; summary: string }>();
      const id = String(job?._id);
      const upd = await send(a, 'put', `/api/v1/admin/jobs/${id}`, l.token).send({
        title: job?.title,
        summary: job?.summary,
        status: 'open',
        slug: 'qa-engineer',
      });
      expect(upd.status).toBe(200);
      const old = await request(app).get('/api/v1/public/jobs/qa-automation-engineer');
      expect(old.body.data).toEqual({ redirectTo: '/careers/qa-engineer' });
      const draft = await request(app).get('/api/v1/public/jobs/ui-ux-designer');
      expect(draft.status).toBe(404);
    });
  });

  describe('public forms, uploads, inbox', () => {
    it('stores a lead before emailing (outbox) and hashes the IP', async () => {
      const r = await request(app).post('/api/v1/public/leads').set('origin', ORIGIN).send({
        name: '=HYPERLINK("x")',
        email: 'jane@acme.test',
        need: 'Dedicated team',
        project: 'A booking platform for clinics',
        consent: true,
      });
      expect(r.status).toBe(201);
      const lead = await LeadModel.findOne({ email: 'jane@acme.test' }).lean();
      expect(lead?.ipHash).toMatch(/^[a-f0-9]{32}$/);
      expect(lead?.consentAt).toBeInstanceOf(Date);
      expect(await OutboxModel.countDocuments({ to: 'jane@acme.test' })).toBe(1);
    });
    it('exports CSV with formula-injection protection', async () => {
      const a = request.agent(app);
      await login(a, 'admin@example.test');
      const r = await a.get('/api/v1/admin/leads/export.csv');
      expect(r.status).toBe(200);
      expect(r.text).toContain(`"'=HYPERLINK(""x"")"`);
    });
    it('accepts a real PDF CV and rejects a fake one', async () => {
      const job = await contentModel('jobs').findOne({ status: 'open' }).lean<{ _id: unknown }>();
      const jobId = String(job?._id);
      const fields = { jobId, name: 'Sam Candidate', email: 'sam@example.test', consent: 'true' };
      const ok = await request(app)
        .post('/api/v1/public/applications')
        .set('origin', ORIGIN)
        .field(fields)
        .attach('cv', PDF, { filename: 'cv.pdf', contentType: 'application/pdf' });
      expect(ok.status).toBe(201);
      const fake = await request(app)
        .post('/api/v1/public/applications')
        .set('origin', ORIGIN)
        .field({ ...fields, email: 'x@example.test' })
        .attach('cv', Buffer.from('MZ not a pdf'), { filename: 'cv.pdf', contentType: 'application/pdf' });
      expect(fake.status).toBe(415);
      const app1 = await ApplicationModel.findOne({ email: 'sam@example.test' }).lean();
      expect(store.objects.has(`private/${app1?.cvKey ?? ''}`)).toBe(true);
    });
    it('serves CVs only through short-lived signed URLs and audit-logs downloads', async () => {
      const a = request.agent(app);
      await login(a, 'editor@example.test');
      const app1 = await ApplicationModel.findOne({ email: 'sam@example.test' }).lean();
      const r = await a.get(`/api/v1/admin/applications/${String(app1?._id)}/cv`);
      expect(r.status).toBe(200);
      expect(r.body.data.expiresIn).toBe(60);
      expect(await AuditLogModel.countDocuments({ action: 'cv.download' })).toBe(1);
    });
    it('retention deletes expired applications and their CVs', async () => {
      const app1 = await ApplicationModel.findOne({ email: 'sam@example.test' }).lean();
      await ApplicationModel.updateOne(
        { _id: app1?._id },
        { $set: { status: 'rejected', retainUntil: new Date(Date.now() - 1000) } },
      );
      const res = await runRetention();
      expect(res.deleted).toBe(1);
      expect(store.objects.has(`private/${app1?.cvKey ?? ''}`)).toBe(false);
    });
    it('privacy erase removes everything for an email', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      const r = await send(a, 'post', '/api/v1/admin/privacy/erase', l.token).send({ email: 'jane@acme.test' });
      expect(r.status).toBe(200);
      expect(await LeadModel.countDocuments({ email: 'jane@acme.test' })).toBe(0);
    });
    it('rate-limits public forms per IP + email', async () => {
      process.env.RATE_LIMIT_IN_TESTS = '1';
      try {
        const body = {
          name: 'Rate Test',
          email: 'rate@example.test',
          need: 'Dedicated team',
          project: 'Testing the limiter here',
          consent: true,
        };
        const codes: number[] = [];
        for (let i = 0; i < 6; i++)
          codes.push((await request(app).post('/api/v1/public/leads').set('origin', ORIGIN).send(body)).status);
        expect(codes.slice(0, 5).every((c) => c === 201)).toBe(true);
        expect(codes[5]).toBe(429);
      } finally {
        delete process.env.RATE_LIMIT_IN_TESTS;
      }
    });
  });

  describe('public read API', () => {
    it('hides hidden pages', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      await send(a, 'patch', '/api/v1/admin/pages/culture/visibility', l.token).send({ hidden: true });
      expect((await request(app).get('/api/v1/public/pages/culture')).status).toBe(404);
      const site = await request(app).get('/api/v1/public/site');
      expect(site.body.data.visibility.culture).toBe(true);
      await send(a, 'patch', '/api/v1/admin/pages/culture/visibility', l.token).send({ hidden: false });
      expect((await request(app).get('/api/v1/public/pages/culture')).status).toBe(200);
    });
    it('only returns active content', async () => {
      const r = await request(app).get('/api/v1/public/pages/contact');
      const offices = r.body.data.offices as { name: string }[];
      expect(offices.map((o) => o.name)).toEqual(['Sri Lankan Office']);
    });
  });
  describe('portfolio: projects, reviews and helpful votes', () => {
    it('serves the portfolio bundle with featured projects first and without vote counters', async () => {
      const r = await request(app).get('/api/v1/public/pages/portfolio');
      expect(r.status).toBe(200);
      const b = r.body.data as { projects: { featured: boolean; images: unknown[] }[]; reviews: Record<string, unknown>[] };
      expect(b.projects.length).toBeGreaterThan(0);
      expect(b.projects[0]?.featured).toBe(true);
      expect(b.reviews.length).toBeGreaterThan(0);
      for (const rv of b.reviews) {
        expect(rv).not.toHaveProperty('helpfulYes');
        expect(rv).not.toHaveProperty('helpfulNo');
      }
    });

    it('validates reviews and keeps vote counters out of admin input', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      const base = { name: 'Real Client', reviewedAt: '2026-10-01', body: 'Great work, delivered on time.', rating: 5 };
      const bad = await send(a, 'post', '/api/v1/admin/reviews', l.token).send({ ...base, countryCode: 'USA' });
      expect(bad.status).toBe(422);
      const created = await send(a, 'post', '/api/v1/admin/reviews', l.token).send({
        ...base,
        countryCode: 'us',
        sourceUrl: 'https://www.fiverr.com/x',
      });
      expect(created.status).toBe(201);
      expect(created.body.data.countryCode).toBe('US');
      const id = created.body.data.id as string;
      const smuggled = await send(a, 'put', `/api/v1/admin/reviews/${id}`, l.token).send({ ...base, helpfulYes: 999 });
      expect(smuggled.status).toBe(422);
      const js = await send(a, 'post', '/api/v1/admin/reviews', l.token).send({ ...base, sourceUrl: 'javascript:alert(1)' });
      expect(js.status).toBe(422);
    });

    it('counts helpful votes only for published reviews and only from the site origin', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      const created = await send(a, 'post', '/api/v1/admin/reviews', l.token).send({
        name: 'Vote Target',
        reviewedAt: '2026-10-01',
        body: 'Solid engineering.',
      });
      const id = created.body.data.id as string;
      const vote = (body: object, origin = ORIGIN) =>
        request(app).post(`/api/v1/public/reviews/${id}/helpful`).set('origin', origin).send(body);
      expect((await vote({ helpful: true })).status).toBe(202);
      expect((await vote({ helpful: false })).status).toBe(202);
      expect((await vote({ helpful: 'yes' })).status).toBe(422);
      expect((await vote({ helpful: true }, 'https://evil.example')).status).toBe(403);
      const doc = await contentModel('reviews').findById(id).lean<{ helpfulYes: number; helpfulNo: number }>();
      expect(doc).toMatchObject({ helpfulYes: 1, helpfulNo: 1 });
      await send(a, 'post', '/api/v1/admin/reviews/bulk', l.token).send({ ids: [id], action: 'setActive', active: false });
      expect((await vote({ helpful: true })).status).toBe(404);
      expect(
        (await request(app).post('/api/v1/public/reviews/not-an-id/helpful').set('origin', ORIGIN).send({ helpful: true }))
          .status,
      ).toBe(422);
      const list = await a.get('/api/v1/admin/reviews?sort=-reviewedAt&source=direct');
      expect(list.status).toBe(200);
      expect(list.body.meta.total).toBeGreaterThan(0);
    });

    it('limits helpful votes to one per review per visitor', async () => {
      process.env.RATE_LIMIT_IN_TESTS = '1';
      try {
        const review = await contentModel('reviews').findOne({ active: true }).lean<{ _id: unknown }>();
        const url = `/api/v1/public/reviews/${String(review?._id)}/helpful`;
        expect((await request(app).post(url).set('origin', ORIGIN).send({ helpful: true })).status).toBe(202);
        expect((await request(app).post(url).set('origin', ORIGIN).send({ helpful: true })).status).toBe(429);
      } finally {
        delete process.env.RATE_LIMIT_IN_TESTS;
      }
    });

    it('can hide the whole portfolio page', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      await send(a, 'patch', '/api/v1/admin/pages/portfolio/visibility', l.token).send({ hidden: true });
      expect((await request(app).get('/api/v1/public/pages/portfolio')).status).toBe(404);
      const sm = await request(app).get('/api/v1/public/sitemap');
      expect((sm.body.data.pages as { key: string }[]).some((p) => p.key === 'portfolio')).toBe(false);
      await send(a, 'patch', '/api/v1/admin/pages/portfolio/visibility', l.token).send({ hidden: false });
    });
  });

  describe('invoices & quotations (admin only)', () => {
    const profile = defaultInvoiceProfile({
      siteName: 'Cerfern',
      tagline: '',
      email: 'hello@cerfern.test',
      phone: '',
      address: '',
      website: '',
    });
    const quoteDoc = () => {
      const d = newInvoiceDoc('quotation', profile);
      const items = d.sections.find((s) => s.type === 'items');
      if (items?.type === 'items') items.rows = [itemRow('Build', 'Website', { qty: '2', rate: '1000' })];
      return d;
    };

    it('is closed to editors and validates documents', async () => {
      const e = request.agent(app);
      const le = await login(e, 'editor@example.test');
      expect((await e.get('/api/v1/admin/invoices')).status).toBe(403);
      expect((await send(e, 'post', '/api/v1/admin/invoices', le.token).send({})).status).toBe(403);
      expect((await request(app).get('/api/v1/admin/invoices')).status).toBe(401);

      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      const bad = structuredClone(quoteDoc());
      const h = bad.sections[0];
      if (h?.type === 'header') h.logo.image = { src: 'data:image/svg+xml;base64,PHN2Zz4=', w: 1, h: 1 };
      const r = await send(a, 'post', '/api/v1/admin/invoices', l.token).send({
        kind: 'quotation',
        issueDate: '2026-11-21',
        doc: bad,
      });
      expect(r.status).toBe(422);
      const wrongStatus = await send(a, 'post', '/api/v1/admin/invoices', l.token).send({
        kind: 'quotation',
        status: 'paid',
        issueDate: '2026-11-21',
        doc: quoteDoc(),
      });
      expect(wrongStatus.status).toBe(422);
      expect(wrongStatus.body.error.fields.status).toBeTruthy();
      const op = await send(a, 'post', '/api/v1/admin/invoices', l.token).send({
        kind: 'quotation',
        issueDate: '2026-11-21',
        doc: { ...quoteDoc(), $where: '1' },
      });
      expect(op.status).toBe(400);
    });

    it('numbers, totals, lists, converts and deletes', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      const peek = await a.get('/api/v1/admin/invoices/next-number?kind=quotation');
      expect(peek.body.data.number).toMatch(/^QT-\d{4}-0001$/);

      // Large bodies (embedded logos) are accepted on these routes only.
      const big = quoteDoc();
      const h = big.sections[0];
      const png = `data:image/png;base64,${'A'.repeat(600_000)}`;
      if (h?.type === 'header') h.logo = { ...h.logo, mode: 'image', image: { src: png, w: 400, h: 100 } };
      const q = await send(a, 'post', '/api/v1/admin/invoices', l.token).send({
        kind: 'quotation',
        clientName: 'Acme Travels',
        issueDate: '2026-11-21',
        dueDate: '2026-12-21',
        doc: big,
      });
      expect(q.status).toBe(201);
      expect(q.body.data).toMatchObject({ number: 'QT-2026-0001', total: 2000, status: 'draft', currency: 'LKR' });
      expect((await send(a, 'post', '/api/v1/admin/leads/bulk', l.token).send({ ids: [png] })).status).toBe(413);
      const qid = q.body.data.id as string;

      // Totals are recomputed by the server, never trusted from the client.
      const upd = await send(a, 'put', `/api/v1/admin/invoices/${qid}`, l.token).send({
        number: 'QT-2026-0001',
        status: 'sent',
        clientName: 'Acme Travels',
        issueDate: '2026-11-21',
        dueDate: '2026-12-21',
        doc: quoteDoc(),
        total: 1,
      });
      expect(upd.status).toBe(422);
      const ok2 = await send(a, 'put', `/api/v1/admin/invoices/${qid}`, l.token).send({
        number: 'QT-2026-0001',
        status: 'sent',
        clientName: 'Acme Travels',
        issueDate: '2026-11-21',
        dueDate: '2026-12-21',
        doc: quoteDoc(),
      });
      expect(ok2.status).toBe(200);
      expect(ok2.body.data.total).toBe(2000);
      // A typed-in total is stored as the document total.
      const typed = quoteDoc();
      const tot = typed.sections.find((s) => s.type === 'totals');
      if (tot?.type === 'totals') tot.total = { ...tot.total, mode: 'manual', manual: '65000' };
      const manualTotal = await send(a, 'put', `/api/v1/admin/invoices/${qid}`, l.token).send({
        number: 'QT-2026-0001',
        status: 'sent',
        clientName: 'Acme Travels',
        issueDate: '2026-11-21',
        dueDate: '2026-12-21',
        doc: typed,
      });
      expect(manualTotal.body.data.total).toBe(65000);
      await send(a, 'put', `/api/v1/admin/invoices/${qid}`, l.token).send({
        number: 'QT-2026-0001',
        status: 'sent',
        clientName: 'Acme Travels',
        issueDate: '2026-11-21',
        dueDate: '2026-12-21',
        doc: quoteDoc(),
      });

      const list = await a.get('/api/v1/admin/invoices?q=acme&kind=quotation&sort=-total');
      expect(list.body.meta.total).toBe(1);
      expect(list.body.data[0]).not.toHaveProperty('doc');

      const inv = await send(a, 'post', `/api/v1/admin/invoices/${qid}/convert`, l.token).send({ issueDate: '2026-11-22' });
      expect(inv.status).toBe(201);
      expect(inv.body.data).toMatchObject({
        kind: 'invoice',
        number: 'INV-2026-0001',
        dueDate: '2026-12-06',
        convertedFrom: qid,
      });
      const title = (inv.body.data.doc as InvoiceDoc).sections[0];
      expect(title?.type === 'header' && title.title).toBe('Invoice');
      const again = await send(a, 'post', `/api/v1/admin/invoices/${qid}/convert`, l.token).send({});
      expect(again.status).toBe(409);
      const quote = await a.get(`/api/v1/admin/invoices/${qid}`);
      expect(quote.body.data).toMatchObject({ status: 'accepted', convertedTo: inv.body.data.id });

      // A number typed by hand is skipped by the automatic sequence; duplicates are refused.
      const manual = await send(a, 'post', '/api/v1/admin/invoices', l.token).send({
        kind: 'invoice',
        number: 'INV-2026-0002',
        issueDate: '2026-11-21',
        doc: newInvoiceDoc('invoice', profile),
      });
      expect(manual.status).toBe(201);
      const dup = await send(a, 'post', `/api/v1/admin/invoices/${inv.body.data.id as string}/duplicate`, l.token).send({});
      expect(dup.body.data.number).toBe('INV-2026-0003');
      const clash = await send(a, 'put', `/api/v1/admin/invoices/${dup.body.data.id as string}`, l.token).send({
        number: 'INV-2026-0002',
        status: 'draft',
        clientName: '',
        issueDate: '2026-11-21',
        dueDate: '',
        doc: newInvoiceDoc('invoice', profile),
      });
      expect(clash.status).toBe(409);

      // Bulk status only applies where the kind allows it; stats add up per currency.
      const bulk = await send(a, 'post', '/api/v1/admin/invoices/bulk', l.token).send({
        ids: [qid, inv.body.data.id, manual.body.data.id],
        action: 'setStatus',
        status: 'paid',
      });
      expect(bulk.body.data.affected).toBe(2);
      const stats = await a.get('/api/v1/admin/invoices/stats');
      expect(stats.body.data.byStatus.paid).toBe(2);

      // Deleting the invoice unlinks the quotation.
      expect((await send(a, 'delete', `/api/v1/admin/invoices/${inv.body.data.id as string}`, l.token)).status).toBe(204);
      expect((await a.get(`/api/v1/admin/invoices/${qid}`)).body.data.convertedTo).toBeNull();
      expect(await AuditLogModel.countDocuments({ target: 'invoices' })).toBeGreaterThan(4);
    });

    it('stores business defaults and starts from Site settings', async () => {
      const a = request.agent(app);
      const l = await login(a, 'admin@example.test');
      const first = await a.get('/api/v1/admin/invoices/profile');
      expect(first.body.data.saved).toBe(false);
      expect(first.body.data.profile.brand).toBeTruthy();
      const next = { ...first.body.data.profile, brand: 'Cerfern (Pvt) Ltd', prefixes: { invoice: 'CF', quotation: 'CFQ' } };
      const put = await send(a, 'put', '/api/v1/admin/invoices/profile', l.token).send(next);
      expect(put.status).toBe(200);
      const again = await a.get('/api/v1/admin/invoices/profile');
      expect(again.body.data).toMatchObject({ saved: true, profile: { brand: 'Cerfern (Pvt) Ltd' } });
      expect((await a.get('/api/v1/admin/invoices/next-number?kind=invoice')).body.data.number).toMatch(/^CF-\d{4}-0001$/);
      const bad = await send(a, 'put', '/api/v1/admin/invoices/profile', l.token).send({
        ...next,
        prefixes: { invoice: 'a b', quotation: 'Q' },
      });
      expect(bad.status).toBe(422);
    });
  });
});
