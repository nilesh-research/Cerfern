import { pino } from 'pino';

export const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.currentPassword',
  '*.token',
  '*.refreshToken',
  '*.totp',
  '*.email',
  'email',
  'password',
  'token',
];

const LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];
const configured = process.env.LOG_LEVEL ?? 'info';

/** Reads LOG_LEVEL directly (not the validated config) so importing the logger never fails, e.g. during `next build`. */
export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : LEVELS.includes(configured) ? configured : 'info',
  redact: { paths: REDACT_PATHS, censor: '[redacted]' },
  base: { service: 'cerfern-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
});
