import { APPLICATION_STATUSES, csvCell, escapeRegex, LEAD_STATUSES, listQuery, pageMeta } from '@cerfern/shared';
import type { Request, Response } from 'express';
import { Types, type Model } from 'mongoose';
import { z } from 'zod';
import { AppError, notFound } from '../../lib/errors';
import { parse } from '../../lib/http';
import { storage } from '../../lib/storage';
import { ApplicationModel, LeadModel } from '../../models/system';
import { audit } from '../audit/audit.service';
import { toSort } from '../content/content.repository';
import { op } from '../../db/trusted';

export type InboxKind = 'leads' | 'applications';
const date = z.union([z.literal(''), z.iso.date()]).default('');

const leadQuery = listQuery(
  ['createdAt', 'name', 'status'],
  { status: z.enum(LEAD_STATUSES).optional(), from: date, to: date },
  '-createdAt',
);
const appQuery = listQuery(
  ['createdAt', 'name', 'status', 'jobTitle'],
  {
    status: z.enum(APPLICATION_STATUSES).optional(),
    jobId: z
      .string()
      .regex(/^[a-f0-9]{24}$/)
      .optional(),
    from: date,
    to: date,
  },
  '-createdAt',
);

const leadUpdate = z.strictObject({ status: z.enum(LEAD_STATUSES).optional(), notes: z.string().max(4000).optional() });
const appUpdate = z.strictObject({
  status: z.enum(APPLICATION_STATUSES).optional(),
  notes: z.string().max(4000).optional(),
  employmentEndedAt: z.union([z.literal(''), z.iso.date()]).optional(),
});

const RETENTION_MS = 365 * 86400_000;
const model = (k: InboxKind): Model<Record<string, unknown>> =>
  (k === 'leads' ? LeadModel : ApplicationModel) as unknown as Model<Record<string, unknown>>;

function buildFilter(q: { q: string; status?: string; from: string; to: string; jobId?: string }): Record<string, unknown> {
  const f: Record<string, unknown> = {};
  if (q.status) f.status = q.status;
  if (q.jobId) f.jobId = new Types.ObjectId(q.jobId);
  if (q.from || q.to) {
    const range: Record<string, Date> = {};
    if (q.from) range.$gte = new Date(`${q.from}T00:00:00.000Z`);
    if (q.to) range.$lte = new Date(`${q.to}T23:59:59.999Z`);
    f.createdAt = op(range);
  }
  if (q.q) f.search = new RegExp(escapeRegex(q.q.toLowerCase()));
  return f;
}

const LEAD_FIELDS = 'name email company need preferredDate preferredTime project status notes createdAt updatedAt';
const APP_FIELDS =
  'jobId jobTitle name email phone linkedin portfolio message cvName cvSize cvMime status notes employmentEndedAt retainUntil createdAt updatedAt';

function serialize(d: Record<string, unknown>): Record<string, unknown> {
  const { _id, jobId, ...rest } = d;
  return { id: String(_id), ...(jobId instanceof Types.ObjectId ? { jobId: jobId.toHexString() } : {}), ...rest };
}

export const inboxService = {
  async list(kind: InboxKind, raw: unknown) {
    const q = kind === 'leads' ? parse(leadQuery, raw) : parse(appQuery, raw);
    const filter = buildFilter(q);
    const M = model(kind);
    const [rows, total] = await Promise.all([
      M.find(filter)
        .select(kind === 'leads' ? LEAD_FIELDS : APP_FIELDS)
        .sort(toSort(q.sort))
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      M.countDocuments(filter),
    ]);
    return { data: rows.map((r) => serialize(r as Record<string, unknown>)), meta: pageMeta(q.page, q.limit, total) };
  },

  async counts(kind: InboxKind) {
    const rows = await model(kind).aggregate<{ _id: string; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
    return Object.fromEntries(rows.map((r) => [r._id, r.n]));
  },

  async get(kind: InboxKind, id: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    const d = await model(kind)
      .findById(id)
      .select(kind === 'leads' ? LEAD_FIELDS : APP_FIELDS)
      .lean();
    if (!d) throw notFound(kind === 'leads' ? 'Lead' : 'Application');
    return serialize(d);
  },

  async update(req: Request, kind: InboxKind, id: string, raw: unknown) {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    const set: Record<string, unknown> = { updatedBy: req.user?.id ?? null };
    if (kind === 'leads') Object.assign(set, parse(leadUpdate, raw));
    else {
      const u = parse(appUpdate, raw);
      const current = await ApplicationModel.findById(id).select('status employmentEndedAt').lean();
      if (!current) throw notFound('Application');
      if (u.status !== undefined) set.status = u.status;
      if (u.notes !== undefined) set.notes = u.notes;
      if (u.employmentEndedAt !== undefined)
        set.employmentEndedAt = u.employmentEndedAt ? new Date(`${u.employmentEndedAt}T00:00:00Z`) : null;
      const status = u.status ?? current.status;
      const ended = set.employmentEndedAt !== undefined ? (set.employmentEndedAt as Date | null) : current.employmentEndedAt;
      // Retention policy (Recruitment Privacy Notice): unsuccessful/withdrawn → 12 months; hired → 12 months after employment ends.
      if (status === 'rejected' || status === 'withdrawn') set.retainUntil = new Date(Date.now() + RETENTION_MS);
      else if (status === 'hired') set.retainUntil = ended ? new Date(ended.getTime() + RETENTION_MS) : null;
      else set.retainUntil = null;
    }
    const d = await model(kind)
      .findByIdAndUpdate(id, { $set: set }, { returnDocument: 'after' })
      .select(kind === 'leads' ? LEAD_FIELDS : APP_FIELDS)
      .lean();
    if (!d) throw notFound();
    await audit(req, {
      action: 'content.update',
      target: kind,
      targetId: id,
      meta: { fields: Object.keys(set).filter((k) => k !== 'updatedBy') },
    });
    return serialize(d);
  },

  async remove(req: Request, kind: InboxKind, id: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    const d = await model(kind).findByIdAndDelete(id).lean();
    if (!d) throw notFound();
    if (kind === 'applications' && typeof d.cvKey === 'string') await storage().deletePrivate(d.cvKey);
    await audit(req, { action: 'content.delete', target: kind, targetId: id });
  },

  async bulk(req: Request, kind: InboxKind, ids: string[], action: 'delete' | 'setStatus', status?: string) {
    const oids = ids.map((i) => new Types.ObjectId(i));
    let affected: number;
    if (action === 'delete') {
      if (req.user?.role !== 'admin') throw new AppError('FORBIDDEN', 'Only admins can delete records');
      if (kind === 'applications') {
        const docs = await ApplicationModel.find({ _id: op({ $in: oids }) })
          .select('cvKey')
          .lean();
        await Promise.all(docs.map((d) => storage().deletePrivate(d.cvKey)));
      }
      affected = (await model(kind).deleteMany({ _id: op({ $in: oids }) })).deletedCount;
    } else {
      const allowed: readonly string[] = kind === 'leads' ? LEAD_STATUSES : APPLICATION_STATUSES;
      if (!status || !allowed.includes(status)) throw new AppError('BAD_REQUEST', 'Invalid status');
      const set: Record<string, unknown> = { status, updatedBy: req.user?.id ?? null };
      if (kind === 'applications' && (status === 'rejected' || status === 'withdrawn'))
        set.retainUntil = new Date(Date.now() + RETENTION_MS);
      affected = (await model(kind).updateMany({ _id: op({ $in: oids }) }, { $set: set })).modifiedCount;
    }
    await audit(req, { action: 'content.bulk', target: kind, meta: { action, count: ids.length, status } });
    return { affected };
  },

  /** Streams CSV for the active filters with formula-injection protection. */
  async exportCsv(kind: InboxKind, raw: unknown, res: Response) {
    const q = kind === 'leads' ? parse(leadQuery, raw) : parse(appQuery, raw);
    const filter = buildFilter(q);
    const cols =
      kind === 'leads'
        ? ['createdAt', 'name', 'email', 'company', 'need', 'preferredDate', 'preferredTime', 'project', 'status', 'notes']
        : ['createdAt', 'name', 'email', 'phone', 'jobTitle', 'linkedin', 'portfolio', 'cvName', 'message', 'status', 'notes'];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${kind}-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.write(`\uFEFF${cols.join(',')}\n`);
    const cursor = model(kind).find(filter).select(cols.join(' ')).sort(toSort(q.sort)).lean().cursor();
    for await (const doc of cursor) {
      const row = doc as Record<string, unknown>;
      if (!res.write(`${cols.map((c) => csvCell(row[c])).join(',')}\n`)) await new Promise((r) => res.once('drain', r));
    }
    res.end();
  },

  async cvLink(req: Request, id: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    const d = await ApplicationModel.findById(id).select('cvKey cvName name').lean();
    if (!d) throw notFound('Application');
    const url = await storage().signedPrivateUrl(d.cvKey, 60, d.cvName);
    await audit(req, { action: 'cv.download', target: 'applications', targetId: id });
    return { url, expiresIn: 60 };
  },
};
