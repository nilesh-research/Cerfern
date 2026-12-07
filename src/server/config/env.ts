import { z } from 'zod';
import { withPlatformDefaults } from './platform';

const bool = z.enum(['true', 'false', '1', '0']).transform((v) => v === 'true' || v === '1');
const secret = (name: string) =>
  z
    .string({ error: `Set APP_SECRET (32+ random characters) or ${name}` })
    .min(32, { error: `${name} must be at least 32 characters` });
const list = z
  .string()
  .default('')
  .transform((s) =>
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
  );

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(1),

    MONGODB_URI: z
      .string({ error: 'MONGODB_URI is required (MongoDB Atlas connection string)' })
      .regex(/^mongodb(\+srv)?:\/\//, { error: 'MONGODB_URI must be a mongodb:// or mongodb+srv:// URI' }),
    MONGODB_MAX_POOL: z.coerce.number().int().min(1).max(500).default(20),

    /** Public origin of the Next.js web app, e.g. https://cerfern.com (used for CSRF Origin checks, links, CORS). */
    WEB_ORIGIN: z.url(),
    /** Extra origins allowed to call the API with credentials (comma separated). Usually empty in production. */
    CORS_ORIGINS: list,

    ACCESS_TOKEN_SECRET: secret('ACCESS_TOKEN_SECRET'),
    /** 32-byte key (base64) used for AES-256-GCM field encryption (TOTP secrets). */
    FIELD_ENCRYPTION_KEY: z
      .string({ error: 'Set APP_SECRET (32+ random characters) or FIELD_ENCRYPTION_KEY' })
      .refine((s) => Buffer.from(s, 'base64').length === 32, { error: 'FIELD_ENCRYPTION_KEY must be 32 bytes, base64 encoded' }),
    IP_HASH_SALT: secret('IP_HASH_SALT'),
    /**
     * Key rotation: earlier APP_SECRET values / FIELD_ENCRYPTION_KEY values (comma separated). Two-factor secrets written
     * with them still work and are re-encrypted with the current key at the next sign-in.
     */
    PREVIOUS_APP_SECRETS: list,
    PREVIOUS_FIELD_ENCRYPTION_KEYS: list,
    COOKIE_SECURE: bool.default(true),
    ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),

    REVALIDATE_URL: z.url(),
    REVALIDATE_SECRET: secret('REVALIDATE_SECRET'),

    /** Where uploads live: `gridfs` (inside MongoDB, the default) or `s3` (any S3-compatible bucket such as R2). */
    STORAGE_DRIVER: z.enum(['gridfs', 's3']).default('gridfs'),
    S3_ENDPOINT: z.union([z.literal(''), z.url()]).default(''),
    S3_REGION: z.string().default('auto'),
    S3_ACCESS_KEY_ID: z.string().default(''),
    S3_SECRET_ACCESS_KEY: z.string().default(''),
    S3_FORCE_PATH_STYLE: bool.default(false),
    S3_MEDIA_BUCKET: z.string().default(''),
    S3_PRIVATE_BUCKET: z.string().default(''),
    /**
     * Public base for media URLs: the same-origin path `/media` (served by this app from GridFS, cached by the CDN),
     * or an https CDN / R2 domain when STORAGE_DRIVER=s3.
     */
    MEDIA_PUBLIC_BASE_URL: z
      .union([z.url({ protocol: /^https$/ }), z.literal('/media')], {
        error: 'MEDIA_PUBLIC_BASE_URL must be an https URL or /media',
      })
      .default('/media'),
    /** Hosts admins may reference for images besides our own media host (comma separated). */
    MEDIA_ALLOWED_HOSTS: list,

    CV_MAX_BYTES: z.coerce
      .number()
      .int()
      .min(100_000)
      .max(20_000_000)
      .default(2 * 1024 * 1024),
    CLAMAV_HOST: z.string().default(''),
    CLAMAV_PORT: z.coerce.number().int().default(3310),

    /** `none` switches email off (messages stay queued in the outbox and are delivered once a provider is set). */
    MAIL_PROVIDER: z.enum(['smtp', 'resend', 'log', 'none']).default('none'),
    MAIL_FROM: z.string().min(3).default('Cerfern <no-reply@cerfern.com>'),
    /** Inbox for new lead / application notifications. Defaults to ADMIN_EMAIL; empty disables team notifications. */
    MAIL_TEAM_TO: z.union([z.literal(''), z.email()]).default(''),
    SMTP_HOST: z.string().default('localhost'),
    SMTP_PORT: z.coerce.number().int().default(1025),
    SMTP_SECURE: bool.default(false),
    SMTP_USER: z.string().default(''),
    SMTP_PASS: z.string().default(''),
    RESEND_API_KEY: z.string().default(''),

    TURNSTILE_SECRET_KEY: z.string().default(''),
    TURNSTILE_REQUIRED: bool.default(false),
    HIBP_ENABLED: bool.default(true),

    RATE_LIMIT_GLOBAL_PER_MIN: z.coerce.number().int().min(10).default(300),
    /** Vercel sends `Authorization: Bearer <CRON_SECRET>` to the scheduled job routes (see vercel.json). */
    CRON_SECRET: z.string().default(''),
    /** First-run bootstrap: when no user exists yet, this admin is created (password must be changed at first sign-in). */
    ADMIN_EMAIL: z.union([z.literal(''), z.email()]).default(''),
    ADMIN_PASSWORD: z.string().default(''),
    ADMIN_NAME: z.string().default('Administrator'),
    /**
     * Break-glass account recovery (no shell on Vercel): with ADMIN_RESET=true the ADMIN_EMAIL account is created or
     * reset to ADMIN_PASSWORD, unlocked and two-factor is turned off, once per email + password pair. Remove afterwards.
     */
    ADMIN_RESET: bool.default(false),
    /**
     * Local container stack only (docker compose --profile app): run the production build over plain http on
     * localhost. Relaxes COOKIE_SECURE / https / Turnstile checks and is rejected for any non-localhost WEB_ORIGIN.
     */
    ALLOW_INSECURE_LOCAL: bool.default(false),
  })
  .superRefine((e, ctx) => {
    const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(e.WEB_ORIGIN);
    if (e.ALLOW_INSECURE_LOCAL && !local) {
      ctx.addIssue({
        code: 'custom',
        path: ['ALLOW_INSECURE_LOCAL'],
        message: 'ALLOW_INSECURE_LOCAL is only permitted with a localhost WEB_ORIGIN',
      });
    }
    if (e.STORAGE_DRIVER === 's3' && !(e.S3_ACCESS_KEY_ID && e.S3_SECRET_ACCESS_KEY && e.S3_MEDIA_BUCKET && e.S3_PRIVATE_BUCKET))
      ctx.addIssue({
        code: 'custom',
        path: ['STORAGE_DRIVER'],
        message: 'STORAGE_DRIVER=s3 needs S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_MEDIA_BUCKET and S3_PRIVATE_BUCKET',
      });
    if (e.NODE_ENV === 'production' && !(e.ALLOW_INSECURE_LOCAL && local)) {
      if (!e.COOKIE_SECURE)
        ctx.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'COOKIE_SECURE must be true in production' });
      if (e.TURNSTILE_REQUIRED && !e.TURNSTILE_SECRET_KEY)
        ctx.addIssue({
          code: 'custom',
          path: ['TURNSTILE_SECRET_KEY'],
          message: 'TURNSTILE_SECRET_KEY is required in production',
        });
      if (e.MAIL_PROVIDER === 'log')
        ctx.addIssue({ code: 'custom', path: ['MAIL_PROVIDER'], message: 'MAIL_PROVIDER=log is not allowed in production' });
      if (e.MAIL_PROVIDER === 'resend' && !e.RESEND_API_KEY)
        ctx.addIssue({
          code: 'custom',
          path: ['RESEND_API_KEY'],
          message: 'RESEND_API_KEY is required for MAIL_PROVIDER=resend',
        });
      if (!e.WEB_ORIGIN.startsWith('https://'))
        ctx.addIssue({ code: 'custom', path: ['WEB_ORIGIN'], message: 'WEB_ORIGIN must use https in production' });
    }
  });

export type Env = z.infer<typeof schema>;

/** Every configuration problem as `{ setting, message }` (no values), for the setup-status page. */
export function envIssues(source: Record<string, string | undefined> = process.env): { setting: string; message: string }[] {
  const result = schema.safeParse(withPlatformDefaults(source));
  return result.success ? [] : result.error.issues.map((i) => ({ setting: i.path.join('.') || 'config', message: i.message }));
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(withPlatformDefaults(source));
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${lines}`);
  }
  return result.data;
}

let cached: Env | undefined;
/** Validated config. The process refuses to start when configuration is invalid. */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
/** Test hook: reset cached env after mutating process.env. */
export function resetEnvCache(): void {
  cached = undefined;
}
