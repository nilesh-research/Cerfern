import { createHash } from 'node:crypto';
import { waitUntil } from '@vercel/functions';
import { env } from '../config/env';
import { selfFetchHeaders } from '../config/platform';
import { hmac } from './crypto';
import { logger } from './logger';

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** Cloudflare Turnstile server-side verification. */
export async function verifyTurnstile(token: string, ip: string | undefined): Promise<boolean> {
  const e = env();
  if (!e.TURNSTILE_SECRET_KEY) return !e.TURNSTILE_REQUIRED;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret: e.TURNSTILE_SECRET_KEY, response: token, ...(ip ? { remoteip: ip } : {}) });
    const res = await fetchWithTimeout(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      { method: 'POST', body },
      5000,
    );
    const json = (await res.json()) as { success?: boolean };
    return json.success === true;
  } catch (err) {
    logger.warn({ err }, 'turnstile verification failed');
    return false;
  }
}

/** Small local fallback list used when the HIBP range API is unreachable. */
const COMMON = new Set([
  'password1234',
  '123456789012',
  'qwertyuiopas',
  'passwordpassword',
  'iloveyou1234',
  'administrator',
  'welcome12345',
  'letmein12345',
  'changeme1234',
  'admin1234567',
  'admin123admin',
  'qwerty123456',
  '1q2w3e4r5t6y',
  'p@ssw0rd1234',
  'cerfern12345',
  'cerfernadmin',
]);
/** k-anonymity breached-password check: only the first 5 hex chars of the SHA-1 leave the server. */
export async function isBreachedPassword(password: string): Promise<boolean> {
  if (COMMON.has(password.toLowerCase())) return true;
  if (!env().HIBP_ENABLED) return false;
  const hash = createHash('sha1').update(password).digest('hex').toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);
  try {
    const res = await fetchWithTimeout(
      `https://api.pwnedpasswords.com/range/${prefix}`,
      { headers: { 'Add-Padding': 'true' } },
      3000,
    );
    if (!res.ok) return false;
    const text = await res.text();
    return text.split('\n').some((line) => {
      const [suf, count] = line.trim().split(':');
      return suf === suffix && Number(count) > 0;
    });
  } catch (err) {
    logger.warn({ err }, 'HIBP check unavailable; relying on local list');
    return false;
  }
}

/**
 * Ask the web app to revalidate ISR cache tags. Signed with HMAC + timestamp to prevent replay.
 * Callers may fire and forget: waitUntil keeps a serverless function alive until the request completes.
 */
export function revalidateTags(tags: string[]): Promise<void> {
  const pending = sendRevalidation(tags);
  waitUntil(pending);
  return pending;
}

async function sendRevalidation(tags: string[]): Promise<void> {
  if (tags.length === 0) return;
  const e = env();
  const payload = JSON.stringify({ tags: [...new Set(tags)], ts: Date.now() });
  const signature = hmac(e.REVALIDATE_SECRET, payload);
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetchWithTimeout(
        e.REVALIDATE_URL,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-cerfern-signature': signature, ...selfFetchHeaders() },
          body: payload,
        },
        5000,
      );
      if (res.ok) return;
      logger.warn({ status: res.status, tags }, 'revalidation rejected');
    } catch (err) {
      logger.warn({ err, attempt }, 'revalidation request failed');
    }
  }
}
