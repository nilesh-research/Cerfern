import type { AuditAction } from '@cerfern/shared';
import type { Request } from 'express';
import { Types } from 'mongoose';
import { hashIp } from '../../lib/crypto';
import { logger } from '../../lib/logger';
import { AuditLogModel } from '../../models/system';

export interface AuditEntry {
  action: AuditAction;
  target?: string;
  targetId?: string;
  meta?: Record<string, unknown>;
  actorId?: string | null;
  actorEmail?: string;
}

/** Writes an audit record. Never throws (auditing must not break the request), but logs failures. */
export async function audit(req: Request | null, entry: AuditEntry): Promise<void> {
  try {
    const actorId = entry.actorId ?? req?.user?.id ?? null;
    await AuditLogModel.create({
      actorId: actorId && Types.ObjectId.isValid(actorId) ? new Types.ObjectId(actorId) : null,
      actorEmail: entry.actorEmail ?? req?.user?.email ?? '',
      action: entry.action,
      target: entry.target ?? '',
      targetId: entry.targetId ?? '',
      meta: entry.meta ?? {},
      ipHash: req ? hashIp(req.ip) : '',
      requestId: req && typeof req.id === 'string' ? req.id : '',
    });
  } catch (err) {
    logger.error({ err, action: entry.action }, 'audit write failed');
  }
}
