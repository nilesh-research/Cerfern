import { attachDatabasePool } from '@vercel/functions';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { logger } from '../lib/logger';

mongoose.set('strictQuery', true);
mongoose.set('sanitizeFilter', true);

/**
 * Process-wide state. Next.js can load this module more than once in one process (separate bundles for pages, API
 * and cron routes), while Mongoose is a single shared instance, so the in-flight connection must live on globalThis.
 */
const shared = globalThis as typeof globalThis & { __cerfernDb?: Promise<typeof mongoose> };

/** Resolves only once the connection is really open (mongoose.connect resolves early when another attempt is in flight). */
async function untilOpen(): Promise<void> {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) await mongoose.connection.asPromise();
}

export async function connectDb(uri = env().MONGODB_URI): Promise<typeof mongoose> {
  if (env().NODE_ENV === 'development') {
    mongoose.set('debug', (coll: string, method: string, q: unknown) => {
      logger.debug({ coll, method, q }, 'mongo');
    });
  }
  if (mongoose.connection.readyState === mongoose.ConnectionStates.connecting) {
    await untilOpen();
    return mongoose;
  }
  const conn = await mongoose.connect(uri, {
    maxPoolSize: env().MONGODB_MAX_POOL,
    serverSelectionTimeoutMS: 10_000,
    autoIndex: env().NODE_ENV !== 'production',
  });
  await untilOpen();
  // Fluid compute: let Vercel close idle pooled sockets before an instance is suspended.
  if (process.env.VERCEL) attachDatabasePool(mongoose.connection.getClient());
  logger.info('mongodb connected');
  return conn;
}

/**
 * Serverless-friendly connect: reuses the open connection (or the in-flight attempt) across invocations of a warm
 * instance and across bundles, and retries on the next call when an attempt fails.
 */
export function ensureDb(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === mongoose.ConnectionStates.connected) return Promise.resolve(mongoose);
  shared.__cerfernDb ??= connectDb().catch((err: unknown) => {
    shared.__cerfernDb = undefined;
    throw err;
  });
  return shared.__cerfernDb;
}

export async function disconnectDb(): Promise<void> {
  shared.__cerfernDb = undefined;
  await mongoose.disconnect();
}

export async function dbReady(): Promise<boolean> {
  try {
    const db = mongoose.connection.db;
    if (!db) return false;
    await db.admin().ping();
    return true;
  } catch {
    return false;
  }
}
