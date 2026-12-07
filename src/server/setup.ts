import mongoose from 'mongoose';
import { email as emailSchema } from '@cerfern/shared';
import { env } from './config/env';
import { ensureDb } from './db/connect';
import { MIGRATIONS, runMigrations } from './db/migrations';
import { logger } from './lib/logger';
import { UserModel } from './models/system';
import { assertPasswordPolicy, hashPassword } from './modules/auth/passwords';
import { seed } from './scripts/seed';

/**
 * First-run and upgrade setup, so a fresh deployment needs no manual commands:
 *  1. schema migrations (indexes), 2. starter content for empty collections, 3. the first admin account.
 * Runs from the Vercel build (scripts/setup-db.ts) and, as a fallback, once per server instance on first use.
 * Every step is idempotent.
 */
const SETUP_VERSION = `m${String(MIGRATIONS.length)}-s1`;
const STATE_ID = 'setup';

interface SetupState {
  _id: string;
  version: string;
  at: Date;
}
const stateCollection = () => {
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB is not connected');
  return db.collection<SetupState>('setupstate');
};

export interface SetupResult {
  migrations: string[];
  seeded: boolean;
  admin: 'created' | 'exists' | 'skipped';
}

/** Create the first admin from ADMIN_EMAIL / ADMIN_PASSWORD when no user exists yet. */
export async function bootstrapAdmin(): Promise<SetupResult['admin']> {
  const e = env();
  if (!e.ADMIN_EMAIL || !e.ADMIN_PASSWORD) return 'skipped';
  if ((await UserModel.estimatedDocumentCount()) > 0) return 'exists';
  const email = emailSchema.parse(e.ADMIN_EMAIL);
  try {
    await assertPasswordPolicy(e.ADMIN_PASSWORD, [email.split('@')[0] ?? '', e.ADMIN_NAME]);
  } catch (err) {
    logger.error(
      { reason: err instanceof Error ? err.message : String(err) },
      'ADMIN_PASSWORD rejected; first admin not created',
    );
    return 'skipped';
  }
  await UserModel.updateOne(
    { email },
    {
      $setOnInsert: {
        email,
        name: e.ADMIN_NAME,
        role: 'admin',
        passwordHash: await hashPassword(e.ADMIN_PASSWORD),
        mustChangePassword: true,
        disabled: false,
        failedLogins: 0,
        lockedUntil: null,
      },
    },
    { upsert: true },
  );
  logger.info('first admin account created from ADMIN_EMAIL; change the password at first sign-in');
  return 'created';
}

export async function runSetup(): Promise<SetupResult> {
  await ensureDb();
  const migrations = await runMigrations();
  await seed(false);
  const admin = await bootstrapAdmin();
  await stateCollection().updateOne({ _id: STATE_ID }, { $set: { version: SETUP_VERSION, at: new Date() } }, { upsert: true });
  return { migrations, seeded: true, admin };
}

let ready: Promise<void> | undefined;
/**
 * Connect and make sure setup has run for this code version. Costs one small read per server instance once the
 * database is set up; the first admin is still created later if ADMIN_EMAIL / ADMIN_PASSWORD are added afterwards.
 */
export function ensureReady(): Promise<void> {
  ready ??= (async () => {
    await ensureDb();
    const state = await stateCollection().findOne({ _id: STATE_ID });
    if (state?.version !== SETUP_VERSION) {
      const r = await runSetup();
      logger.info(r, 'setup completed at runtime');
    } else if (env().ADMIN_EMAIL && env().ADMIN_PASSWORD) {
      await bootstrapAdmin();
    }
  })().catch((err: unknown) => {
    ready = undefined;
    throw err;
  });
  return ready;
}
