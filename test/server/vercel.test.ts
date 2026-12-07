/**
 * Serverless / Vercel adaptations: platform defaults, GridFS storage and its routes, first-run setup and the
 * daily maintenance claim. The database-backed part runs against MONGODB_TEST_URI (skipped without it, unless
 * REQUIRE_DB_TESTS=1).
 */
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/server/app';
import { parseEnv, resetEnvCache } from '../../src/server/config/env';
import { deriveSecret, siteOrigin, withPlatformDefaults } from '../../src/server/config/platform';
import { connectDb, disconnectDb } from '../../src/server/db/connect';
import { MIGRATIONS } from '../../src/server/db/migrations';
import { maybeRunMaintenance } from '../../src/server/jobs/maintenance';
import { gridfsStorage, signPrivateToken, verifyPrivateToken } from '../../src/server/lib/gridfs-storage';
import { setStorage } from '../../src/server/lib/storage';
import { contentModel } from '../../src/server/models/content';
import { ApplicationModel, PageModel, UserModel } from '../../src/server/models/system';
import { mediaKeyFromPath } from '../../src/server/modules/files/files.routes';
import { hashPassword } from '../../src/server/modules/auth/passwords';
import { runSetup } from '../../src/server/setup';
import { PDF } from './helpers';

const SECRET = 'an-app-secret-that-is-long-enough-0123456789';

describe('platform defaults', () => {
  it('derives the site origin from Vercel system variables', () => {
    expect(
      siteOrigin({ VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'cerfern.com', VERCEL_URL: 'x-abc.vercel.app' }),
    ).toBe('https://cerfern.com');
    expect(
      siteOrigin({ VERCEL_ENV: 'preview', VERCEL_PROJECT_PRODUCTION_URL: 'cerfern.com', VERCEL_URL: 'x-abc.vercel.app' }),
    ).toBe('https://x-abc.vercel.app');
    expect(siteOrigin({ SITE_URL: 'https://example.test/', VERCEL_URL: 'x.vercel.app' })).toBe('https://example.test');
    expect(siteOrigin({})).toBe('http://localhost:3000');
  });

  it('derives independent secrets from APP_SECRET and never overrides explicit values', () => {
    const d = withPlatformDefaults({ APP_SECRET: SECRET });
    const values = [d.ACCESS_TOKEN_SECRET, d.IP_HASH_SALT, d.REVALIDATE_SECRET, d.FIELD_ENCRYPTION_KEY];
    expect(new Set(values).size).toBe(4);
    expect(Buffer.from(d.FIELD_ENCRYPTION_KEY ?? '', 'base64')).toHaveLength(32);
    expect(withPlatformDefaults({ APP_SECRET: SECRET }).ACCESS_TOKEN_SECRET).toBe(d.ACCESS_TOKEN_SECRET);
    expect(withPlatformDefaults({ APP_SECRET: SECRET, IP_HASH_SALT: 'explicit' }).IP_HASH_SALT).toBe('explicit');
    expect(deriveSecret(SECRET, 'a').equals(deriveSecret(SECRET, 'b'))).toBe(false);
    // PREVIOUS_APP_SECRETS relies on this: the field key is the 'field-encryption' derivation.
    expect(deriveSecret(SECRET, 'field-encryption').toString('base64')).toBe(d.FIELD_ENCRYPTION_KEY);
    expect(withPlatformDefaults({ APP_SECRET: 'too-short' }).ACCESS_TOKEN_SECRET).toBeUndefined();
  });

  it('picks storage, mail and bot-protection defaults from what is configured', () => {
    const bare = withPlatformDefaults({ ADMIN_EMAIL: 'owner@example.test' });
    expect(bare).toMatchObject({ STORAGE_DRIVER: 'gridfs', MEDIA_PUBLIC_BASE_URL: '/media', MAIL_PROVIDER: 'none' });
    expect(bare).toMatchObject({ MAIL_TEAM_TO: 'owner@example.test', TURNSTILE_REQUIRED: 'false' });
    expect(withPlatformDefaults({ S3_MEDIA_BUCKET: 'm', S3_ACCESS_KEY_ID: 'k' }).STORAGE_DRIVER).toBe('s3');
    expect(withPlatformDefaults({ RESEND_API_KEY: 're_x' }).MAIL_PROVIDER).toBe('resend');
    expect(withPlatformDefaults({ TURNSTILE_SECRET_KEY: 't' }).TURNSTILE_REQUIRED).toBe('true');
    const v = withPlatformDefaults({
      VERCEL: '1',
      VERCEL_ENV: 'production',
      VERCEL_PROJECT_PRODUCTION_URL: 'cerfern.com',
      VERCEL_URL: 'p-1.vercel.app',
    });
    expect(v).toMatchObject({
      MONGODB_MAX_POOL: '5',
      TRUST_PROXY: '1',
      COOKIE_SECURE: 'true',
      REVALIDATE_URL: 'https://cerfern.com/api/revalidate',
    });
    expect(v.CORS_ORIGINS).toBe('https://p-1.vercel.app');
  });

  it('accepts a production Vercel deployment configured with only MONGODB_URI and APP_SECRET', () => {
    const e = parseEnv({
      NODE_ENV: 'production',
      VERCEL: '1',
      VERCEL_ENV: 'production',
      VERCEL_PROJECT_PRODUCTION_URL: 'cerfern-site.vercel.app',
      MONGODB_URI: 'mongodb+srv://user:pass@cluster0.example.mongodb.net/cerfern',
      APP_SECRET: SECRET,
    });
    expect(e.WEB_ORIGIN).toBe('https://cerfern-site.vercel.app');
    expect(e.STORAGE_DRIVER).toBe('gridfs');
    expect(e.MAIL_PROVIDER).toBe('none');
    expect(() => parseEnv({ NODE_ENV: 'production', VERCEL: '1', MONGODB_URI: 'mongodb://x/y' })).toThrow(/APP_SECRET/);
    expect(() => parseEnv({ NODE_ENV: 'production', VERCEL: '1', VERCEL_URL: 'a.vercel.app', APP_SECRET: SECRET })).toThrow(
      /MONGODB_URI/,
    );
  });
});

describe('private file links', () => {
  it('are signed, expire and resist tampering', () => {
    const now = Date.now();
    const t = signPrivateToken('cvs/a.pdf', 60, 'Sam-cv.pdf', now);
    expect(verifyPrivateToken(t, now + 30_000)).toEqual({ key: 'cvs/a.pdf', downloadName: 'Sam-cv.pdf' });
    expect(verifyPrivateToken(t, now + 61_000)).toBeNull();
    const [payload, sig] = t.split('.');
    const forged = Buffer.from(JSON.stringify({ k: 'cvs/other.pdf', e: 9e9, n: 'x' })).toString('base64url');
    expect(verifyPrivateToken(`${forged}.${sig ?? ''}`, now)).toBeNull();
    expect(verifyPrivateToken(`${payload ?? ''}.0000`, now)).toBeNull();
    expect(verifyPrivateToken('garbage', now)).toBeNull();
  });
  it('maps /media paths to storage keys', () => {
    expect(mediaKeyFromPath('/media/media/a-480.webp?x=1')).toBe('media/a-480.webp');
    expect(mediaKeyFromPath('/api/v1/files/media/media/a.webp')).toBe('media/a.webp');
    expect(mediaKeyFromPath('/media/%E0%A4%A')).toBe('');
  });
});

const uri = process.env.MONGODB_TEST_URI ? process.env.MONGODB_TEST_URI.replace(/\/[^/?]*(\?|$)/, '/cerfern_vercel_test$1') : '';
if (!uri && process.env.REQUIRE_DB_TESTS === '1') throw new Error('MONGODB_TEST_URI is required');

describe.skipIf(!uri)('serverless runtime (MongoDB)', () => {
  const ORIGIN = 'http://localhost:3000';
  const app = createApp();
  beforeAll(async () => {
    await connectDb(uri);
    await mongoose.connection.db?.dropDatabase();
    setStorage(gridfsStorage);
  });
  afterAll(async () => {
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
    resetEnvCache();
    await disconnectDb();
  });

  it('first-run setup migrates, seeds and creates the first admin exactly once', async () => {
    process.env.ADMIN_EMAIL = 'owner@example.test';
    process.env.ADMIN_PASSWORD = 'first admin passphrase 2026';
    resetEnvCache();
    const first = await runSetup();
    expect(first.migrations).toHaveLength(MIGRATIONS.length);
    expect(first.admin).toBe('created');
    const owner = await UserModel.findOne({ email: 'owner@example.test' }).lean();
    expect(owner).toMatchObject({ role: 'admin', mustChangePassword: true });
    expect(await contentModel('services').estimatedDocumentCount()).toBeGreaterThan(0);
    const again = await runSetup();
    expect(again.migrations).toEqual([]);
    expect(again.admin).toBe('exists');
    expect(await UserModel.countDocuments()).toBe(1);
    const names = await mongoose.connection.db?.collection('changelog').distinct('fileName');
    expect(names).toHaveLength(MIGRATIONS.length);
  });

  it('stores public images in GridFS and serves them immutable, with ETag revalidation', async () => {
    const body = Buffer.from('RIFF0000WEBPVP8 fake-image-bytes');
    const url = await gridfsStorage.putPublic('media/test-1.webp', body, 'image/webp');
    expect(url.endsWith('/media/test-1.webp')).toBe(true);
    const r = await request(app).get('/api/v1/files/media/media/test-1.webp');
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('image/webp');
    expect(r.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(Buffer.from(r.body as Buffer).equals(body)).toBe(true);
    const again = await request(app).get('/api/v1/files/media/media/test-1.webp').set('if-none-match', String(r.headers.etag));
    expect(again.status).toBe(304);
    // Replacing a key keeps a single stored version.
    await gridfsStorage.putPublic('media/test-1.webp', Buffer.from('v2'), 'image/webp');
    expect(await mongoose.connection.db?.collection('media.files').countDocuments({ filename: 'media/test-1.webp' })).toBe(1);
    await gridfsStorage.deletePublic('media/test-1.webp');
    expect((await request(app).get('/api/v1/files/media/media/test-1.webp')).status).toBe(404);
    expect((await request(app).get('/api/v1/files/media/..%2F..%2Fetc%2Fpasswd')).status).toBe(404);
  });

  it('keeps CVs private: download only through a short-lived signed link issued to staff', async () => {
    await PageModel.updateOne({ key: 'careers' }, { $set: { 'data.hidden': false } });
    const job = await contentModel('jobs').create({
      title: 'Test Engineer',
      slug: 'test-engineer',
      status: 'open',
      department: 'Engineering',
      location: 'Remote',
      type: 'full-time',
      summary: 'Testing things',
      body: 'Body',
    });
    const applied = await request(app)
      .post('/api/v1/public/applications')
      .set('origin', ORIGIN)
      .field({ jobId: String(job._id), name: 'Sam Candidate', email: 'sam@example.test', consent: 'true' })
      .attach('cv', PDF, { filename: 'cv.pdf', contentType: 'application/pdf' });
    expect(applied.status, JSON.stringify(applied.body)).toBe(201);
    const stored = await ApplicationModel.findOne({ email: 'sam@example.test' }).lean();
    expect(await mongoose.connection.db?.collection('private.files').countDocuments({ filename: stored?.cvKey })).toBe(1);
    // Never reachable through the public media route.
    expect((await request(app).get(`/api/v1/files/media/${stored?.cvKey ?? ''}`)).status).toBe(404);

    await UserModel.create({
      email: 'staff@example.test',
      name: 'Staff',
      role: 'admin',
      passwordHash: await hashPassword('staff passphrase 2026 ok'),
    });
    const agent = request.agent(app);
    const csrf = async () => ((await agent.get('/api/v1/auth/csrf')).body as { data: { token: string } }).data.token;
    const token = await csrf();
    const login = await agent
      .post('/api/v1/auth/login')
      .set('origin', ORIGIN)
      .set('x-csrf-token', token)
      .send({ email: 'staff@example.test', password: 'staff passphrase 2026 ok' });
    expect(login.status).toBe(200);
    const link = await agent.get(`/api/v1/admin/applications/${String(stored?._id)}/cv`);
    expect(link.status).toBe(200);
    const url = (link.body as { data: { url: string } }).data.url;
    expect(url).toMatch(/^\/api\/v1\/files\/private\//);
    const file = await request(app).get(url).buffer(true);
    expect(file.status).toBe(200);
    expect(file.headers['content-disposition']).toBe('attachment; filename="Sam-Candidate-cv.pdf"');
    expect(file.headers['cache-control']).toBe('private, no-store');
    expect(Buffer.from(file.body as Buffer).equals(PDF)).toBe(true);
    expect((await request(app).get(`${url}x`)).status).toBe(403);
  });

  it('accepts same-origin writes on any host the deployment answers on, and still blocks cross-site ones', async () => {
    const send = (origin: string) =>
      request(app)
        .post('/api/v1/public/leads')
        .set('host', 'preview-abc.vercel.app')
        .set('x-forwarded-proto', 'https')
        .set('origin', origin)
        .send({});
    expect((await send('https://preview-abc.vercel.app')).status).not.toBe(403);
    expect((await send('https://evil.example')).status).toBe(403);
  });

  it('waits for an in-flight connection instead of resolving while still connecting', async () => {
    await disconnectDb();
    const results = await Promise.all([connectDb(uri), connectDb(uri)]);
    expect(results).toHaveLength(2);
    expect(mongoose.connection.readyState).toBe(mongoose.ConnectionStates.connected);
    expect(mongoose.connection.db).toBeDefined();
  });

  it('runs first-time setup once when several instances start together on an empty database', async () => {
    const { ensureReady } = await import('../../src/server/setup');
    const { COLLECTIONS } = await import('../../src/server/scripts/seed-data');
    await mongoose.connection.db?.dropDatabase();
    const g = globalThis as { __cerfernReady?: Promise<void> };
    delete g.__cerfernReady;
    const first = ensureReady();
    delete g.__cerfernReady; // a second instance with its own memo
    const second = ensureReady();
    await Promise.all([first, second]);
    expect(await contentModel('services').countDocuments()).toBe(COLLECTIONS.services?.length);
    delete g.__cerfernReady;
  }, 60_000);

  it('two-factor sign-in survives an APP_SECRET change: clear message, recovery codes, and key rotation', async () => {
    const { generate } = await import('otplib');
    await UserModel.deleteMany({ email: 'twofa@example.test' });
    await UserModel.create({
      email: 'twofa@example.test',
      name: 'Two Fa',
      role: 'admin',
      passwordHash: await hashPassword('two factor passphrase 2026'),
    });
    const signIn = async (totp?: string) => {
      const a = request.agent(app);
      const t = ((await a.get('/api/v1/auth/csrf')).body as { data: { token: string } }).data.token;
      const r = await a
        .post('/api/v1/auth/login')
        .set('origin', ORIGIN)
        .set('x-csrf-token', t)
        .send({ email: 'twofa@example.test', password: 'two factor passphrase 2026', ...(totp ? { totp } : {}) });
      return { a, r };
    };
    // Enrol with the current key.
    const { a } = await signIn();
    const tok = async () => ((await a.get('/api/v1/auth/csrf')).body as { data: { token: string } }).data.token;
    let t = await tok();
    const setup = await a.post('/api/v1/auth/2fa/setup').set('origin', ORIGIN).set('x-csrf-token', t).send({});
    const secret = (setup.body as { data: { secret: string } }).data.secret;
    t = await tok();
    const enabled = await a
      .post('/api/v1/auth/2fa/enable')
      .set('origin', ORIGIN)
      .set('x-csrf-token', t)
      .send({ code: await generate({ secret }) });
    const recovery = (enabled.body as { data: { recoveryCodes: string[] } }).data.recoveryCodes;
    expect(recovery).toHaveLength(10);

    // The site's key changes (new APP_SECRET / FIELD_ENCRYPTION_KEY).
    const oldKey = process.env.FIELD_ENCRYPTION_KEY ?? '';
    process.env.FIELD_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64');
    resetEnvCache();
    try {
      const changed = await signIn(await generate({ secret }));
      expect(changed.r.status).toBe(401);
      expect((changed.r.body as { error: { code: string } }).error.code).toBe('TOTP_KEY_CHANGED');
      expect((await signIn(recovery[0])).r.status).toBe(200);

      // Listing the previous key restores authenticator codes and re-encrypts the secret with the current key.
      process.env.PREVIOUS_FIELD_ENCRYPTION_KEYS = oldKey;
      resetEnvCache();
      expect((await signIn(await generate({ secret }))).r.status).toBe(200);
      delete process.env.PREVIOUS_FIELD_ENCRYPTION_KEYS;
      resetEnvCache();
      const stored = await UserModel.findOne({ email: 'twofa@example.test' }).select('+totpSecret').lean();
      const { decryptFieldWithStatus } = await import('../../src/server/lib/crypto');
      expect(decryptFieldWithStatus(stored?.totpSecret ?? '')).toEqual({ plain: secret, stale: false });
    } finally {
      process.env.FIELD_ENCRYPTION_KEY = oldKey;
      delete process.env.PREVIOUS_FIELD_ENCRYPTION_KEYS;
      resetEnvCache();
    }
  });

  it('ADMIN_RESET recovers a locked-out admin once: new password, 2FA off, sessions ended', async () => {
    const { resetAdminFromEnv } = await import('../../src/server/setup');
    await UserModel.deleteMany({ email: 'lost@example.test' });
    await UserModel.create({
      email: 'lost@example.test',
      name: 'Lost Admin',
      role: 'admin',
      passwordHash: await hashPassword('forgotten passphrase 2026'),
      totpEnabled: true,
      totpSecret: 'v1.unreadable.secret.value',
      recoveryCodes: [],
      lockedUntil: new Date(Date.now() + 3_600_000),
    });
    Object.assign(process.env, {
      ADMIN_RESET: 'true',
      ADMIN_EMAIL: 'lost@example.test',
      ADMIN_PASSWORD: 'recovered passphrase 2026',
    });
    resetEnvCache();
    try {
      expect(await resetAdminFromEnv()).toBe('reset');
      const u = await UserModel.findOne({ email: 'lost@example.test' }).select('+totpSecret').lean();
      expect(u).toMatchObject({
        name: 'Lost Admin',
        totpEnabled: false,
        totpSecret: null,
        lockedUntil: null,
        mustChangePassword: true,
      });
      const a = request.agent(app);
      const t = ((await a.get('/api/v1/auth/csrf')).body as { data: { token: string } }).data.token;
      const login = await a
        .post('/api/v1/auth/login')
        .set('origin', ORIGIN)
        .set('x-csrf-token', t)
        .send({ email: 'lost@example.test', password: 'recovered passphrase 2026' });
      expect(login.status).toBe(200);
      // Once per email + password: a password chosen afterwards is not overwritten by the next cold start.
      await UserModel.updateOne({ email: 'lost@example.test' }, { $set: { passwordHash: 'changed-later' } });
      expect(await resetAdminFromEnv()).toBe('already-done');
      expect((await UserModel.findOne({ email: 'lost@example.test' }).select('+passwordHash').lean())?.passwordHash).toBe(
        'changed-later',
      );
    } finally {
      for (const k of ['ADMIN_RESET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD']) Reflect.deleteProperty(process.env, k);
      resetEnvCache();
    }
  });

  it('claims the daily maintenance run once, even with many instances', async () => {
    const t0 = Date.now();
    expect(await maybeRunMaintenance(t0)).toBe(false); // creates the marker
    await mongoose.connection.db
      ?.collection<{ _id: string; at: Date }>('setupstate')
      .updateOne({ _id: 'maintenance' }, { $set: { at: new Date(t0 - 2 * 86_400_000) } });
    expect(await maybeRunMaintenance(t0 + 30 * 60_000)).toBe(false); // same instance checks at most hourly
    expect(await maybeRunMaintenance(t0 + 2 * 3_600_000)).toBe(true);
    expect(await maybeRunMaintenance(t0 + 4 * 3_600_000)).toBe(false); // already done today
  });
});

describe('setup diagnostics', () => {
  it('turns MongoDB driver errors into actionable advice without echoing secrets', async () => {
    const { explainDbError } = await import('../../src/server/diagnostics');
    const named = (name: string, message: string) => Object.assign(new Error(message), { name });
    expect(explainDbError(named('MongoServerError', 'bad auth : authentication failed')).problem).toMatch(/username or password/);
    expect(explainDbError(named('Error', 'querySrv ENOTFOUND _mongodb._tcp.cluster0.nope.mongodb.net')).problem).toMatch(
      /could not be found/,
    );
    expect(explainDbError(named('MongoServerSelectionError', 'Server selection timed out after 10000 ms')).fix).toMatch(
      /Network Access/,
    );
    expect(explainDbError(named('MongoParseError', 'Password contains unescaped characters')).problem).toMatch(/not a valid/);
    const generic = explainDbError(named('WeirdError', 'mongodb+srv://user:secret@host'));
    expect(JSON.stringify(generic)).not.toContain('secret');
  });
  it('lists missing settings by name', async () => {
    const { envIssues } = await import('../../src/server/config/env');
    const settings = envIssues({ NODE_ENV: 'production', VERCEL: '1', VERCEL_URL: 'a.vercel.app' }).map((i) => i.setting);
    expect(settings).toEqual(expect.arrayContaining(['MONGODB_URI', 'ACCESS_TOKEN_SECRET']));
    expect(envIssues({ ...process.env })).toEqual([]);
  });
});
