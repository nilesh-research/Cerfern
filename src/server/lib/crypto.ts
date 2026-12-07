import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env';
import { deriveSecret } from '../config/platform';

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}
export function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}
export function hmac(secret: string, input: string): string {
  return createHmac('sha256', secret).update(input).digest('hex');
}
/** Salted, non-reversible IP fingerprint (we never store raw IP addresses). */
export function hashIp(ip: string | undefined): string {
  return hmac(env().IP_HASH_SALT, ip ?? 'unknown').slice(0, 32);
}
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

/** AES-256-GCM field encryption. Output: v1.<iv>.<tag>.<ciphertext> (base64url). */
export function encryptField(plain: string): string {
  const key = Buffer.from(env().FIELD_ENCRYPTION_KEY, 'base64');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), enc.toString('base64url')].join('.');
}
/** Raised when no configured key can decrypt a field (the encryption key changed since it was written). */
export class FieldKeyMismatchError extends Error {
  constructor() {
    super('Encrypted field was written with a different FIELD_ENCRYPTION_KEY / APP_SECRET');
    this.name = 'FieldKeyMismatchError';
  }
}

/** The current key first, then retired ones (PREVIOUS_APP_SECRETS / PREVIOUS_FIELD_ENCRYPTION_KEYS) for rotation. */
function decryptionKeys(): Buffer[] {
  const e = env();
  return [
    Buffer.from(e.FIELD_ENCRYPTION_KEY, 'base64'),
    ...e.PREVIOUS_FIELD_ENCRYPTION_KEYS.map((k) => Buffer.from(k, 'base64')),
    ...e.PREVIOUS_APP_SECRETS.map((secret) => deriveSecret(secret, 'field-encryption')),
  ].filter((k) => k.length === 32);
}

/**
 * Decrypt a field. `stale` is true when a retired key was needed: callers should re-encrypt with encryptField so
 * the value moves to the current key.
 */
export function decryptFieldWithStatus(payload: string): { plain: string; stale: boolean } {
  const [v, iv, tag, data] = payload.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Unsupported ciphertext');
  const keys = decryptionKeys();
  for (const [i, key] of keys.entries()) {
    try {
      const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
      decipher.setAuthTag(Buffer.from(tag, 'base64url'));
      const plain = Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
      return { plain, stale: i > 0 };
    } catch {
      // wrong key: try the next one
    }
  }
  throw new FieldKeyMismatchError();
}
export function decryptField(payload: string): string {
  return decryptFieldWithStatus(payload).plain;
}
