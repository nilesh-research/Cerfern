import express from 'express';
import cookieParser from 'cookie-parser';
import sharp from 'sharp';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { parseEnv } from '../../src/server/config/env';
import { decryptField, encryptField, hashIp, safeEqual } from '../../src/server/lib/crypto';
import { AppError } from '../../src/server/lib/errors';
import { detectCv, processImage } from '../../src/server/lib/files';
import { assertMediaAllowed, isAllowedMediaUrl } from '../../src/server/lib/media-guard';
import { errorHandler } from '../../src/server/middleware/errors';
import { csrfProtection, mongoSanitize, noParamPollution } from '../../src/server/middleware/security';
import { signAccessToken, verifyAccessToken } from '../../src/server/modules/auth/tokens';
import { PDF } from './helpers';

describe('env validation', () => {
  it('refuses to start with missing secrets', () => {
    expect(() => parseEnv({ NODE_ENV: 'production' })).toThrow(/Invalid environment configuration/);
  });
  it('enforces production rules', () => {
    const e = {
      ...process.env,
      NODE_ENV: 'production',
      COOKIE_SECURE: 'false',
      WEB_ORIGIN: 'http://x.test',
      TURNSTILE_REQUIRED: 'true',
      TURNSTILE_SECRET_KEY: '',
      MAIL_PROVIDER: 'log',
    };
    const msg = (() => {
      try {
        parseEnv(e);
        return '';
      } catch (err) {
        return (err as Error).message;
      }
    })();
    expect(msg).toMatch(/COOKIE_SECURE/);
    expect(msg).toMatch(/TURNSTILE_SECRET_KEY/);
    expect(msg).toMatch(/MAIL_PROVIDER/);
    expect(msg).toMatch(/WEB_ORIGIN/);
  });
  it('ALLOW_INSECURE_LOCAL relaxes production rules only for a localhost origin', () => {
    const base = {
      ...process.env,
      NODE_ENV: 'production',
      COOKIE_SECURE: 'false',
      TURNSTILE_REQUIRED: 'false',
      MAIL_PROVIDER: 'smtp',
      ALLOW_INSECURE_LOCAL: 'true',
    };
    expect(() => parseEnv({ ...base, WEB_ORIGIN: 'http://localhost:3000' })).not.toThrow();
    expect(() => parseEnv({ ...base, WEB_ORIGIN: 'http://cerfern.com' })).toThrow(/ALLOW_INSECURE_LOCAL/);
    expect(() => parseEnv({ ...base, WEB_ORIGIN: 'http://localhost.evil.example' })).toThrow(/ALLOW_INSECURE_LOCAL/);
  });
  it('accepts only https media bases or the same-origin /media path', () => {
    expect(() => parseEnv({ ...process.env, MEDIA_PUBLIC_BASE_URL: 'http://media.example.test' })).toThrow(
      /MEDIA_PUBLIC_BASE_URL/,
    );
    expect(() => parseEnv({ ...process.env, MEDIA_PUBLIC_BASE_URL: '/media' })).not.toThrow();
  });
});

describe('crypto', () => {
  it('round-trips field encryption and detects tampering', () => {
    const c = encryptField('JBSWY3DPEHPK3PXP');
    expect(decryptField(c)).toBe('JBSWY3DPEHPK3PXP');
    const parts = c.split('.');
    parts[3] = Buffer.from('tampered').toString('base64url');
    expect(() => decryptField(parts.join('.'))).toThrow();
  });
  it('hashes IPs without storing them', () => {
    expect(hashIp('1.2.3.4')).toHaveLength(32);
    expect(hashIp('1.2.3.4')).not.toContain('1.2.3.4');
  });
  it('compares in constant time', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('access tokens', () => {
  it('verifies valid tokens and rejects tampered ones', async () => {
    const t = await signAccessToken({ sub: '507f1f77bcf86cd799439011', role: 'editor', tv: 0, sid: 's1' });
    expect((await verifyAccessToken(t))?.role).toBe('editor');
    const [h, p, s] = t.split('.');
    const payload = JSON.parse(Buffer.from(p ?? '', 'base64url').toString()) as Record<string, unknown>;
    payload.role = 'admin';
    const forged = [h, Buffer.from(JSON.stringify(payload)).toString('base64url'), s].join('.');
    expect(await verifyAccessToken(forged)).toBeNull();
    expect(await verifyAccessToken('not.a.jwt')).toBeNull();
  });
  it('rejects alg=none tokens', async () => {
    const none = `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${Buffer.from(JSON.stringify({ sub: 'x', role: 'admin', tv: 0, sid: 's' })).toString('base64url')}.`;
    expect(await verifyAccessToken(none)).toBeNull();
  });
});

describe('uploads', () => {
  it('accepts a real PDF by magic bytes', async () => {
    await expect(detectCv(PDF, 'cv.pdf')).resolves.toMatchObject({ ext: 'pdf' });
  });
  it('rejects a text file renamed to .pdf', async () => {
    await expect(detectCv(Buffer.from('hello world, definitely not a pdf'), 'cv.pdf')).rejects.toBeInstanceOf(AppError);
  });
  it('rejects an oversized CV', async () => {
    const big = Buffer.concat([PDF, Buffer.alloc(3 * 1024 * 1024)]);
    await expect(detectCv(big, 'cv.pdf')).rejects.toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });
  it('rejects SVG images', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    await expect(processImage(svg)).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });
  });
  it('re-encodes images to WebP and strips metadata', async () => {
    const png = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#ffea00' } })
      .png()
      .withMetadata({ exif: { IFD0: { Copyright: 'secret-gps-data' } } })
      .toBuffer();
    const out = await processImage(png);
    const meta = await sharp(out.main.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.exif).toBeUndefined();
    expect(out.variants.map((v) => v.width)).toEqual([480, 960]);
  });
  it('neutralises polyglot payloads appended to images', async () => {
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } })
      .png()
      .toBuffer();
    const poly = Buffer.concat([png, Buffer.from('<script>alert(1)</script>')]);
    const out = await processImage(poly);
    expect(out.main.buffer.includes(Buffer.from('<script>'))).toBe(false);
  });
});

describe('media allowlist', () => {
  it('allows local and own-host URLs only', () => {
    expect(isAllowedMediaUrl('/placeholders/hero.svg')).toBe(true);
    expect(isAllowedMediaUrl('https://media.example.test/media/a.webp')).toBe(true);
    expect(isAllowedMediaUrl('https://evil.example.com/a.png')).toBe(false);
    expect(isAllowedMediaUrl('http://media.example.test/a.png')).toBe(false);
    expect(() => assertMediaAllowed({ image: { url: 'https://evil.example.com/x.png', alt: 'x' } })).toThrow(AppError);
  });
});

describe('request hardening middleware', () => {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use(mongoSanitize);
  app.use(noParamPollution());
  app.post('/csrf', csrfProtection, (_req, res) => {
    res.json({ ok: true });
  });
  app.post('/echo', (_req, res) => {
    res.json({ ok: true });
  });
  app.get('/echo', (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);

  it('blocks Mongo operator keys', async () => {
    const r = await request(app)
      .post('/echo')
      .send({ email: { $ne: null } });
    expect(r.status).toBe(400);
  });
  it('blocks prototype pollution keys', async () => {
    const r = await request(app).post('/echo').set('content-type', 'application/json').send('{"__proto__":{"admin":true}}');
    expect(r.status).toBe(400);
  });
  it('blocks repeated query params', async () => {
    const r = await request(app).get('/echo?status=new&status=won');
    expect(r.status).toBe(400);
  });
  it('requires matching CSRF cookie + header and a trusted Origin', async () => {
    const noHeader = await request(app).post('/csrf').set('origin', 'http://localhost:3000').set('cookie', 'cf_csrf=abc');
    expect(noHeader.status).toBe(403);
    const badOrigin = await request(app)
      .post('/csrf')
      .set('origin', 'https://evil.test')
      .set('cookie', 'cf_csrf=abc')
      .set('x-csrf-token', 'abc');
    expect(badOrigin.status).toBe(403);
    const ok = await request(app)
      .post('/csrf')
      .set('origin', 'http://localhost:3000')
      .set('cookie', 'cf_csrf=abc')
      .set('x-csrf-token', 'abc');
    expect(ok.status).toBe(200);
  });
});
