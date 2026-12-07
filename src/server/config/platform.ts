import { hkdfSync } from 'node:crypto';

/**
 * Hosting defaults. On Vercel the only required settings are MONGODB_URI and APP_SECRET: everything else is
 * derived here from Vercel's system environment variables (VERCEL_ENV, VERCEL_URL, ...) unless set explicitly.
 * Pure function of its input so both the server config and the Next.js config can share it.
 */
type Source = Record<string, string | undefined>;

const https = (host: string | undefined) => (host ? `https://${host.replace(/^https?:\/\//, '').replace(/\/$/, '')}` : '');

/** Public origin of this deployment: the production domain in production, the deployment URL on previews. */
export function siteOrigin(src: Source = process.env): string {
  const explicit = src.SITE_URL || src.WEB_ORIGIN;
  if (explicit) return explicit.replace(/\/$/, '');
  if (src.VERCEL_ENV === 'production' && src.VERCEL_PROJECT_PRODUCTION_URL) return https(src.VERCEL_PROJECT_PRODUCTION_URL);
  if (src.VERCEL_URL) return https(src.VERCEL_URL);
  return `http://localhost:${src.PORT || '3000'}`;
}

/** Every origin this deployment answers on (production domain, deployment URL, branch URL). */
export function platformOrigins(src: Source = process.env): string[] {
  return [src.VERCEL_PROJECT_PRODUCTION_URL, src.VERCEL_URL, src.VERCEL_BRANCH_URL].filter(Boolean).map((h) => https(h));
}

/** Derive an independent sub-key from APP_SECRET (HKDF-SHA256), so one secret can seed every key. */
export function deriveSecret(appSecret: string, purpose: string, bytes = 32): Buffer {
  return Buffer.from(hkdfSync('sha256', appSecret, 'cerfern', purpose, bytes));
}

const SECRETS = {
  ACCESS_TOKEN_SECRET: (s: string) => deriveSecret(s, 'access-token').toString('base64url'),
  FIELD_ENCRYPTION_KEY: (s: string) => deriveSecret(s, 'field-encryption').toString('base64'),
  IP_HASH_SALT: (s: string) => deriveSecret(s, 'ip-hash').toString('base64url'),
  REVALIDATE_SECRET: (s: string) => deriveSecret(s, 'revalidate').toString('base64url'),
} as const;

/** Return a copy of `src` with platform defaults filled in. Explicit values always win. */
export function withPlatformDefaults(src: Source = process.env): Source {
  const out: Source = { ...src };
  const set = (k: string, v: string | undefined) => {
    if (!out[k] && v) out[k] = v;
  };
  const origin = siteOrigin(src);
  set('WEB_ORIGIN', origin);
  set('SITE_URL', origin);
  set('REVALIDATE_URL', `${origin}/api/revalidate`);
  const extra = platformOrigins(src).filter((o) => o !== origin);
  if (extra.length) out.CORS_ORIGINS = [...(src.CORS_ORIGINS ? src.CORS_ORIGINS.split(',') : []), ...extra].join(',');

  const appSecret = src.APP_SECRET;
  if (appSecret && appSecret.length >= 32) for (const [k, derive] of Object.entries(SECRETS)) set(k, derive(appSecret));

  // Uploads: an S3-compatible bucket when configured, otherwise GridFS in the same MongoDB database.
  const s3 = Boolean(src.S3_MEDIA_BUCKET && src.S3_ACCESS_KEY_ID);
  set('STORAGE_DRIVER', s3 ? 's3' : 'gridfs');
  set('MEDIA_PUBLIC_BASE_URL', '/media');

  // Mail: pick the provider whose credentials are present; with none, email is switched off.
  set('MAIL_PROVIDER', src.RESEND_API_KEY ? 'resend' : src.SMTP_HOST ? 'smtp' : 'none');
  set('MAIL_TEAM_TO', src.ADMIN_EMAIL);

  // Bot protection: Turnstile is enforced when its keys are present.
  set('TURNSTILE_REQUIRED', src.TURNSTILE_SECRET_KEY ? 'true' : 'false');

  if (src.VERCEL) {
    // Serverless: many short-lived instances, so keep each connection pool small.
    set('MONGODB_MAX_POOL', '5');
    // Vercel's edge network overwrites X-Forwarded-For, so exactly one proxy hop is trusted.
    set('TRUST_PROXY', '1');
  }
  set('COOKIE_SECURE', origin.startsWith('https://') ? 'true' : 'false');
  return out;
}

/** Headers for server-to-self requests on Vercel previews protected by Deployment Protection. */
export function selfFetchHeaders(src: Source = process.env): Record<string, string> {
  return src.VERCEL_AUTOMATION_BYPASS_SECRET ? { 'x-vercel-protection-bypass': src.VERCEL_AUTOMATION_BYPASS_SECRET } : {};
}
