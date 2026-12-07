// Deterministic, non-secret test configuration (never used outside tests).
const base: Record<string, string> = {
  NODE_ENV: 'test',
  MONGODB_URI: process.env.MONGODB_TEST_URI ?? 'mongodb://127.0.0.1:27017/cerfern_test',
  WEB_ORIGIN: 'http://localhost:3000',
  ACCESS_TOKEN_SECRET: 'test-access-secret-0123456789-abcdefghijklmnop',
  FIELD_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  IP_HASH_SALT: 'test-ip-salt-0123456789-abcdefghijklmnopqrstuv',
  COOKIE_SECURE: 'false',
  REVALIDATE_URL: 'http://127.0.0.1:9/api/revalidate',
  REVALIDATE_SECRET: 'test-revalidate-secret-0123456789-abcdefghijk',
  S3_ACCESS_KEY_ID: 'test',
  S3_SECRET_ACCESS_KEY: 'test',
  S3_MEDIA_BUCKET: 'media',
  S3_PRIVATE_BUCKET: 'private',
  MEDIA_PUBLIC_BASE_URL: 'https://media.example.test',
  MAIL_PROVIDER: 'log',
  MAIL_FROM: 'Cerfern <no-reply@example.test>',
  MAIL_TEAM_TO: 'team@example.test',
  TURNSTILE_REQUIRED: 'false',
  HIBP_ENABLED: 'false',
  LOG_LEVEL: 'silent',
};
for (const [k, v] of Object.entries(base)) process.env[k] ??= v;
