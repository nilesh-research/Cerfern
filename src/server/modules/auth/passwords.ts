import argon2 from 'argon2';
import { PASSWORD_MIN } from '@cerfern/shared';
import { AppError } from '../../lib/errors';
import { isBreachedPassword } from '../../lib/external';

/** OWASP-recommended Argon2id parameters (19 MiB, t=2, p=1). */
const OPTIONS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;
let dummyHash: string | undefined;

export async function hashPassword(pw: string): Promise<string> {
  return argon2.hash(pw, OPTIONS);
}
export async function verifyPassword(hash: string | undefined | null, pw: string): Promise<boolean> {
  // Always run a verification so response timing does not reveal whether the account exists.
  dummyHash ??= await argon2.hash('timing-equaliser-not-a-real-password', OPTIONS);
  try {
    const ok = await argon2.verify(hash ?? dummyHash, pw);
    return Boolean(hash) && ok;
  } catch {
    return false;
  }
}
/** Policy: length only (no composition rules) + breached-password check. */
export async function assertPasswordPolicy(pw: string, context: string[] = []): Promise<void> {
  if (pw.length < PASSWORD_MIN)
    throw new AppError('VALIDATION_FAILED', `Use at least ${PASSWORD_MIN} characters`, {
      newPassword: `Use at least ${PASSWORD_MIN} characters`,
    });
  const lower = pw.toLowerCase();
  if (context.some((c) => c.length >= 4 && lower.includes(c.toLowerCase()))) {
    throw new AppError('VALIDATION_FAILED', 'Password must not contain your name or email', {
      newPassword: 'Avoid using your name or email in the password',
    });
  }
  if (await isBreachedPassword(pw)) {
    throw new AppError('VALIDATION_FAILED', 'This password appears in known data breaches. Choose another.', {
      newPassword: 'This password appears in known data breaches',
    });
  }
}
