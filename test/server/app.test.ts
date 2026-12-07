import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { RESOURCE_KEYS } from '@cerfern/shared';
import { createApp } from '../../src/server/app';

const app = createApp();
const ORIGIN = 'http://localhost:3000';

/** Every admin endpoint, used for the unauthenticated part of the RBAC matrix (no DB needed). */
export const ADMIN_ROUTES: [string, string][] = [
  ['get', '/api/v1/admin/dashboard/stats'],
  ['get', '/api/v1/admin/nav-counts'],
  ['get', '/api/v1/admin/search?q=x'],
  ['get', '/api/v1/admin/settings'],
  ['put', '/api/v1/admin/settings'],
  ['get', '/api/v1/admin/pages'],
  ['get', '/api/v1/admin/pages/home'],
  ['put', '/api/v1/admin/pages/home'],
  ['patch', '/api/v1/admin/pages/careers/visibility'],
  ['get', '/api/v1/admin/leads'],
  ['get', '/api/v1/admin/leads/export.csv'],
  ['post', '/api/v1/admin/leads/bulk'],
  ['patch', '/api/v1/admin/leads/507f1f77bcf86cd799439011'],
  ['delete', '/api/v1/admin/leads/507f1f77bcf86cd799439011'],
  ['get', '/api/v1/admin/applications'],
  ['get', '/api/v1/admin/applications/507f1f77bcf86cd799439011/cv'],
  ['post', '/api/v1/admin/uploads/image'],
  ['get', '/api/v1/admin/media'],
  ['delete', '/api/v1/admin/media/507f1f77bcf86cd799439011'],
  ['get', '/api/v1/admin/users'],
  ['post', '/api/v1/admin/users'],
  ['get', '/api/v1/admin/audit-logs'],
  ['get', '/api/v1/admin/backup/export'],
  ['post', '/api/v1/admin/backup/import'],
  ['post', '/api/v1/admin/privacy/export'],
  ['post', '/api/v1/admin/privacy/erase'],
  ...RESOURCE_KEYS.flatMap((k): [string, string][] => [
    ['get', `/api/v1/admin/${k}`],
    ['post', `/api/v1/admin/${k}`],
    ['put', `/api/v1/admin/${k}/507f1f77bcf86cd799439011`],
    ['delete', `/api/v1/admin/${k}/507f1f77bcf86cd799439011`],
    ['patch', `/api/v1/admin/${k}/reorder`],
    ['post', `/api/v1/admin/${k}/bulk`],
  ]),
];

describe('HTTP security baseline', () => {
  it('sets security headers', async () => {
    const r = await request(app).get('/healthz');
    expect(r.status).toBe(200);
    expect(r.headers['content-security-policy']).toContain("default-src 'none'");
    expect(r.headers['strict-transport-security']).toContain('preload');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(r.headers['permissions-policy']).toContain('camera=()');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['x-request-id']).toBeTruthy();
  });
  it('returns a consistent 404 envelope', async () => {
    const r = await request(app).get('/api/v1/nope');
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Not found' } });
  });
  it('does not reflect untrusted CORS origins', async () => {
    const r = await request(app).options('/api/v1/public/leads').set('origin', 'https://evil.test');
    expect(r.headers['access-control-allow-origin']).toBeUndefined();
    const ok = await request(app).options('/api/v1/public/leads').set('origin', ORIGIN);
    expect(ok.headers['access-control-allow-origin']).toBe(ORIGIN);
  });
  it('rejects bodies over 100 KB', async () => {
    const r = await request(app)
      .post('/api/v1/public/leads')
      .set('origin', ORIGIN)
      .send({ project: 'x'.repeat(120_000) });
    expect(r.status).toBe(413);
  });
  it('rejects malformed JSON without leaking details', async () => {
    const r = await request(app)
      .post('/api/v1/public/leads')
      .set('origin', ORIGIN)
      .set('content-type', 'application/json')
      .send('{"a":');
    expect(r.status).toBe(400);
    expect(JSON.stringify(r.body)).not.toMatch(/at |stack|SyntaxError/);
  });
});

describe('RBAC: every admin route requires authentication', () => {
  it.each(ADMIN_ROUTES)('%s %s → 401 + noindex', async (method, path) => {
    const agent = request(app) as unknown as Record<string, (p: string) => request.Test>;
    const call = agent[method];
    if (!call) throw new Error(`bad method ${method}`);
    const r = await call(path).set('origin', ORIGIN).send({});
    expect(r.status).toBe(401);
    expect(r.headers['x-robots-tag']).toContain('noindex');
  });
});

describe('auth endpoints', () => {
  it('login requires a CSRF token', async () => {
    const r = await request(app).post('/api/v1/auth/login').set('origin', ORIGIN).send({ email: 'a@b.co', password: 'x' });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('CSRF_FAILED');
  });
  it('issues a CSRF cookie', async () => {
    const r = await request(app).get('/api/v1/auth/csrf');
    expect(r.status).toBe(200);
    expect(String(r.headers['set-cookie'])).toMatch(/cf_csrf=.*SameSite=Strict/);
  });
  it('rejects NoSQL operator injection in login', async () => {
    const r = await request(app)
      .post('/api/v1/auth/login')
      .set('origin', ORIGIN)
      .set('cookie', 'cf_csrf=t')
      .set('x-csrf-token', 't')
      .send({ email: { $gt: '' }, password: { $ne: null } });
    expect(r.status).toBe(400);
  });
});

describe('public forms (validation happens before any storage)', () => {
  it('blocks cross-origin submissions', async () => {
    const r = await request(app).post('/api/v1/public/leads').set('origin', 'https://evil.test').send({});
    expect(r.status).toBe(403);
  });
  it('returns field errors', async () => {
    const r = await request(app)
      .post('/api/v1/public/leads')
      .set('origin', ORIGIN)
      .send({ name: 'J', email: 'nope', need: '', project: 'short', consent: false });
    expect(r.status).toBe(422);
    expect(Object.keys(r.body.error.fields as Record<string, string>)).toEqual(
      expect.arrayContaining(['name', 'email', 'need', 'project', 'consent']),
    );
  });
  it('rejects unknown fields (mass assignment)', async () => {
    const r = await request(app).post('/api/v1/public/leads').set('origin', ORIGIN).send({
      name: 'Jane Doe',
      email: 'j@acme.com',
      need: 'Dedicated team',
      project: 'A big project here',
      consent: true,
      status: 'won',
    });
    expect(r.status).toBe(422);
  });
  it('silently accepts honeypot submissions without storing them', async () => {
    const r = await request(app).post('/api/v1/public/leads').set('origin', ORIGIN).send({ website: 'http://spam.test' });
    expect(r.status).toBe(202);
  });
});

describe('OpenAPI', () => {
  it('is served outside production', async () => {
    const r = await request(app).get('/api/v1/openapi.json');
    expect(r.status).toBe(200);
    expect((r.body as { openapi: string }).openapi).toBe('3.1.0');
  });
});
