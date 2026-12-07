import type { Types } from 'mongoose';
import { logger } from '../lib/logger';
import { storage } from '../lib/storage';
import { ApplicationModel } from '../models/system';
import { audit } from '../modules/audit/audit.service';
import { op } from '../db/trusted';

const YEAR_MS = 365 * 86400_000;

/**
 * Enforces the Recruitment Privacy Notice:
 *  - rejected / withdrawn applications: deleted 12 months after the decision (retainUntil)
 *  - hired: 12 months after employment ends (retainUntil set when employmentEndedAt is recorded)
 *  - safety net: rejected/withdrawn without retainUntil older than 12 months by updatedAt
 * The CV object is deleted together with the record.
 */
export async function runRetention(now = new Date()): Promise<{ deleted: number }> {
  let deleted = 0;
  const due = ApplicationModel.find({ retainUntil: op({ $ne: null, $lte: now }) })
    .select('cvKey')
    .lean<{ _id: Types.ObjectId; cvKey: string }[]>();
  const stale = ApplicationModel.find({
    status: op({ $in: ['rejected', 'withdrawn'] as ('rejected' | 'withdrawn')[] }),
    retainUntil: null,
    updatedAt: op({ $lte: new Date(now.getTime() - YEAR_MS) }),
  })
    .select('cvKey')
    .lean<{ _id: Types.ObjectId; cvKey: string }[]>();
  const rows = [...(await due), ...(await stale)];
  for (const a of rows) {
    try {
      await storage().deletePrivate(a.cvKey);
      await ApplicationModel.deleteOne({ _id: a._id });
      deleted++;
    } catch (err) {
      logger.error({ err, id: String(a._id) }, 'retention delete failed');
    }
  }
  if (deleted) await audit(null, { action: 'retention.purge', meta: { deleted } });
  logger.info({ deleted }, 'retention job finished');
  return { deleted };
}
