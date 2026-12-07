import { attachDatabasePool } from '@vercel/functions';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { logger } from '../lib/logger';

mongoose.set('strictQuery', true);
mongoose.set('sanitizeFilter', true);

export async function connectDb(uri = env().MONGODB_URI): Promise<typeof mongoose> {
  if (env().NODE_ENV === 'development') {
    mongoose.set('debug', (coll: string, method: string, q: unknown) => {
      logger.debug({ coll, method, q }, 'mongo');
    });
  }
  const conn = await mongoose.connect(uri, {
    maxPoolSize: env().MONGODB_MAX_POOL,
    serverSelectionTimeoutMS: 10_000,
    autoIndex: env().NODE_ENV !== 'production',
  });
  // Fluid compute: let Vercel close idle pooled sockets before an instance is suspended.
  if (process.env.VERCEL) attachDatabasePool(mongoose.connection.getClient());
  logger.info('mongodb connected');
  return conn;
}

let pending: Promise<typeof mongoose> | undefined;
/**
 * Serverless-friendly connect: reuses the open connection (or the in-flight attempt) across invocations of a warm
 * instance, and retries on the next call when an attempt fails.
 */
export function ensureDb(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === mongoose.ConnectionStates.connected) return Promise.resolve(mongoose);
  pending ??= connectDb().catch((err: unknown) => {
    pending = undefined;
    throw err;
  });
  return pending;
}

export async function disconnectDb(): Promise<void> {
  pending = undefined;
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
