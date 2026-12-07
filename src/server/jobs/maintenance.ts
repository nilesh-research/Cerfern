import mongoose from 'mongoose';
import { logger } from '../lib/logger';
import { processOutbox } from '../modules/mail/mail.service';
import { runRetention } from './retention';

const DAY_MS = 86_400_000;
const CHECK_EVERY_MS = 60 * 60_000;
let lastCheck = 0;

/** Daily housekeeping: recruitment-data retention purge, then retry any queued emails. */
export async function runMaintenance(): Promise<{ deleted: number; sent: number }> {
  const { deleted } = await runRetention();
  const sent = await processOutbox(100);
  return { deleted, sent };
}

/**
 * Safety net for deployments without Vercel Cron (or without CRON_SECRET): each server instance checks at most once
 * an hour whether the daily run is overdue, and a conditional update lets exactly one instance claim it.
 */
export async function maybeRunMaintenance(now = Date.now()): Promise<boolean> {
  if (now - lastCheck < CHECK_EVERY_MS) return false;
  lastCheck = now;
  const db = mongoose.connection.db;
  if (!db) return false;
  const states = db.collection<{ _id: string; at: Date }>('setupstate');
  const claimed = await states
    .findOneAndUpdate(
      { _id: 'maintenance', at: { $lte: new Date(now - DAY_MS) } },
      { $set: { at: new Date(now) } },
      { returnDocument: 'after' },
    )
    .catch(() => null);
  if (!claimed) {
    // First run ever: create the marker, so the next check a day later does the work.
    await states
      .updateOne({ _id: 'maintenance' }, { $setOnInsert: { at: new Date(now) } }, { upsert: true })
      .catch(() => undefined);
    return false;
  }
  const result = await runMaintenance();
  logger.info(result, 'daily maintenance finished');
  return true;
}
