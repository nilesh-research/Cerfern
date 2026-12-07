import {
  addDays,
  defaultInvoiceProfile,
  DOC_STATUSES,
  docTotal,
  escapeRegex,
  INVOICE_KINDS,
  INVOICE_STATUSES,
  invoiceCreateInput,
  invoiceDoc,
  invoiceProfileInput,
  invoiceUpdateInput,
  listQuery,
  pageMeta,
  QUOTATION_STATUSES,
  quotationToInvoiceDoc,
  recordProblems,
  type DocStatus,
  type InvoiceDoc,
  type InvoiceKind,
  type InvoiceProfile,
  type InvoiceRecord,
  type InvoiceSummary,
  type InvoiceSummaryStats,
  type InvoiceTotalsByCurrency,
} from '@cerfern/shared';
import type { Request } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { op } from '../../db/trusted';
import { AppError, notFound } from '../../lib/errors';
import { parse } from '../../lib/http';
import { searchText } from '../../models/common';
import { CounterModel, InvoiceModel } from '../../models/invoices';
import { SettingsModel } from '../../models/system';
import { audit } from '../audit/audit.service';
import { toSort } from '../content/content.repository';
import { getSettings } from '../pages/pages.service';

const PROFILE_KEY = 'invoices';
const date = z.union([z.literal(''), z.iso.date()]).default('');
export const invoiceListQuery = listQuery(
  ['issueDate', 'number', 'clientName', 'total', 'status', 'updatedAt'],
  { kind: z.enum(INVOICE_KINDS).optional(), status: z.enum(DOC_STATUSES).optional(), from: date, to: date },
  '-issueDate',
);
const kindQuery = z.strictObject({ kind: z.enum(INVOICE_KINDS) });
const optionalKindQuery = z.strictObject({ kind: z.enum(INVOICE_KINDS).optional() });
/** The browser sends its own calendar date so "today" matches the user's time zone. */
const copyInput = z.strictObject({ issueDate: z.iso.date().optional() });

type Lean = Record<string, unknown> & { _id: Types.ObjectId };
const SUMMARY_FIELDS =
  'kind number status clientName issueDate dueDate total currency convertedFrom convertedTo createdAt updatedAt';

const utcToday = (): string => new Date().toISOString().slice(0, 10);
const hex = (v: unknown): string | null => (v instanceof Types.ObjectId ? v.toHexString() : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const iso = (v: unknown): string => (v instanceof Date ? v.toISOString() : '');

function summary(d: Lean, today = utcToday()): InvoiceSummary {
  const kind = d.kind === 'quotation' ? 'quotation' : 'invoice';
  const status = (DOC_STATUSES as readonly string[]).includes(str(d.status)) ? (d.status as DocStatus) : 'draft';
  const dueDate = str(d.dueDate);
  return {
    id: d._id.toHexString(),
    kind,
    number: str(d.number),
    status,
    clientName: str(d.clientName),
    issueDate: str(d.issueDate),
    dueDate,
    total: typeof d.total === 'number' ? d.total : 0,
    currency: str(d.currency),
    convertedFrom: hex(d.convertedFrom),
    convertedTo: hex(d.convertedTo),
    overdue: kind === 'invoice' && status === 'sent' && dueDate !== '' && dueDate < today,
    createdAt: iso(d.createdAt),
    updatedAt: iso(d.updatedAt),
  };
}
function record(d: Lean): InvoiceRecord {
  return { ...summary(d), doc: invoiceDoc.parse(d.doc) };
}
const derived = (doc: InvoiceDoc, number: string, clientName: string) => ({
  total: docTotal(doc),
  currency: doc.currency.label.slice(0, 12),
  search: searchText(number, clientName),
});
function assertRecord(v: { kind: InvoiceKind; status: DocStatus; issueDate: string; dueDate: string }): void {
  const problems = recordProblems(v);
  if (problems.length)
    throw new AppError(
      'VALIDATION_FAILED',
      'Some fields need attention',
      Object.fromEntries(problems.map((p) => [p.path, p.message])),
    );
}
const isDuplicateKey = (err: unknown): boolean => typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
const numberTaken = () => new AppError('CONFLICT', 'That number is already used', { number: 'That number is already used' });

async function load(id: string): Promise<Lean> {
  if (!Types.ObjectId.isValid(id)) throw notFound('Document');
  const d = await InvoiceModel.findById(id).lean<Lean>();
  if (!d) throw notFound('Document');
  return d;
}

/* ---------------- profile (business defaults) ---------------- */
export async function getProfile(): Promise<{ profile: InvoiceProfile; saved: boolean }> {
  const doc = await SettingsModel.findOne({ key: PROFILE_KEY }).lean();
  const parsed = doc ? invoiceProfileInput.safeParse(doc.data) : null;
  if (parsed?.success) return { profile: parsed.data, saved: true };
  const s = await getSettings().catch(() => null);
  let website: string;
  try {
    website = s ? new URL(s.siteUrl).host : '';
  } catch {
    website = '';
  }
  return {
    profile: defaultInvoiceProfile({
      siteName: s?.siteName ?? 'Your Business',
      tagline: s?.tagline ?? '',
      email: s?.email ?? '',
      phone: s?.phone ?? '',
      address: s?.locations ?? '',
      website,
    }),
    saved: false,
  };
}
async function updateProfile(req: Request, raw: unknown): Promise<InvoiceProfile> {
  const data = parse(invoiceProfileInput, raw);
  await SettingsModel.updateOne({ key: PROFILE_KEY }, { $set: { data, updatedBy: req.user?.id ?? null } }, { upsert: true });
  await audit(req, { action: 'settings.update', target: 'invoices' });
  return data;
}

/* ---------------- numbering ---------------- */
const formatNumber = (prefix: string, year: string, seq: number) => `${prefix}-${year}-${String(seq).padStart(4, '0')}`;
/**
 * Next free number for the kind and year (INV-2026-0001). `peek` reads without reserving. Numbers typed by hand
 * are skipped so an automatic number never collides with them.
 */
async function nextNumber(kind: InvoiceKind, issueDate: string, peek = false): Promise<string> {
  const { profile } = await getProfile();
  const prefix = profile.prefixes[kind];
  const year = issueDate.slice(0, 4);
  const key = `${kind}:${prefix}:${year}`;
  let seq = peek ? ((await CounterModel.findById(key).lean())?.seq ?? 0) : 0;
  for (let attempt = 0; attempt < 200; attempt++) {
    if (peek) seq += 1;
    else {
      const c = await CounterModel.findOneAndUpdate(
        { _id: key },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: 'after' },
      ).lean();
      seq = c.seq;
    }
    const candidate = formatNumber(prefix, year, seq);
    if (!(await InvoiceModel.exists({ kind, number: candidate }))) return candidate;
  }
  throw new AppError('CONFLICT', 'Could not find a free number - enter one by hand');
}

async function insert(
  req: Request,
  v: {
    kind: InvoiceKind;
    number: string;
    status: DocStatus;
    clientName: string;
    issueDate: string;
    dueDate: string;
    doc: InvoiceDoc;
    convertedFrom?: Types.ObjectId | null;
  },
): Promise<Lean> {
  const auto = v.number === '';
  // The unique index is the real guard; this check gives a clear error even before migrations have run.
  if (!auto && (await InvoiceModel.exists({ kind: v.kind, number: v.number }))) throw numberTaken();
  for (let attempt = 0; attempt < 3; attempt++) {
    const number = auto ? await nextNumber(v.kind, v.issueDate) : v.number;
    try {
      const created = await InvoiceModel.create({
        ...v,
        number,
        ...derived(v.doc, number, v.clientName),
        createdBy: req.user?.id ?? null,
        updatedBy: req.user?.id ?? null,
      });
      return created.toObject();
    } catch (err) {
      if (!isDuplicateKey(err)) throw err;
      if (!auto) throw numberTaken();
    }
  }
  throw numberTaken();
}

/* ---------------- service ---------------- */
export const invoicesService = {
  getProfile,
  updateProfile,

  async list(raw: unknown) {
    const q = parse(invoiceListQuery, raw);
    const f: Record<string, unknown> = {};
    if (q.kind) f.kind = q.kind;
    if (q.status) f.status = q.status;
    if (q.from || q.to) {
      const range: Record<string, string> = {};
      if (q.from) range.$gte = q.from;
      if (q.to) range.$lte = q.to;
      f.issueDate = op(range);
    }
    if (q.q) f.search = new RegExp(escapeRegex(searchText(q.q)));
    const [rows, total] = await Promise.all([
      InvoiceModel.find(f)
        .select(SUMMARY_FIELDS)
        .sort(toSort(q.sort))
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean<Lean[]>(),
      InvoiceModel.countDocuments(f),
    ]);
    const today = utcToday();
    return { data: rows.map((r) => summary(r, today)), meta: pageMeta(q.page, q.limit, total) };
  },

  async stats(raw: unknown): Promise<InvoiceSummaryStats> {
    const { kind } = parse(optionalKindQuery, raw);
    const year = utcToday().slice(0, 4);
    const sum = async (match: Record<string, unknown>): Promise<InvoiceTotalsByCurrency[]> => {
      const rows = await InvoiceModel.aggregate<{ _id: string; total: number; count: number }>([
        { $match: match },
        { $group: { _id: '$currency', total: { $sum: '$total' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]);
      return rows.map((r) => ({ currency: r._id, total: Math.round(r.total * 100) / 100, count: r.count }));
    };
    const [statusRows, outstanding, paidThisYear, openQuotes] = await Promise.all([
      InvoiceModel.aggregate<{ _id: string; n: number }>([
        ...(kind ? [{ $match: { kind } }] : []),
        { $group: { _id: '$status', n: { $sum: 1 } } },
      ]),
      sum({ kind: 'invoice', status: op({ $in: ['sent', 'overdue'] }) }),
      sum({ kind: 'invoice', status: 'paid', issueDate: op({ $gte: `${year}-01-01`, $lte: `${year}-12-31` }) }),
      sum({ kind: 'quotation', status: 'sent' }),
    ]);
    return { byStatus: Object.fromEntries(statusRows.map((r) => [r._id, r.n])), outstanding, paidThisYear, openQuotes };
  },

  async peekNumber(raw: unknown): Promise<{ number: string }> {
    const { kind } = parse(kindQuery, raw);
    return { number: await nextNumber(kind, utcToday(), true) };
  },

  async get(id: string): Promise<InvoiceRecord> {
    return record(await load(id));
  },

  async create(req: Request, raw: unknown): Promise<InvoiceRecord> {
    const v = parse(invoiceCreateInput, raw);
    const d = await insert(req, v);
    await audit(req, { action: 'content.create', target: 'invoices', targetId: d._id.toHexString(), meta: { kind: v.kind } });
    return record(d);
  },

  async update(req: Request, id: string, raw: unknown): Promise<InvoiceRecord> {
    const current = await load(id);
    const v = parse(invoiceUpdateInput, raw);
    const kind: InvoiceKind = current.kind === 'quotation' ? 'quotation' : 'invoice';
    assertRecord({ kind, ...v });
    if (await InvoiceModel.exists({ kind, number: v.number, _id: op({ $ne: current._id }) })) throw numberTaken();
    try {
      const d = await InvoiceModel.findByIdAndUpdate(
        id,
        { $set: { ...v, ...derived(v.doc, v.number, v.clientName), updatedBy: req.user?.id ?? null } },
        { returnDocument: 'after' },
      ).lean<Lean>();
      if (!d) throw notFound('Document');
      await audit(req, { action: 'content.update', target: 'invoices', targetId: id, meta: { status: v.status } });
      return record(d);
    } catch (err) {
      if (isDuplicateKey(err)) throw numberTaken();
      throw err;
    }
  },

  /** Copy as a new draft with the next number and today's dates. */
  async duplicate(req: Request, id: string, raw: unknown): Promise<InvoiceRecord> {
    const src = record(await load(id));
    const issueDate = parse(copyInput, raw ?? {}).issueDate ?? utcToday();
    const { profile } = await getProfile();
    const days = src.kind === 'invoice' ? profile.dueDays : profile.validDays;
    const d = await insert(req, {
      kind: src.kind,
      number: '',
      status: 'draft',
      clientName: src.clientName,
      issueDate,
      dueDate: src.dueDate ? addDays(issueDate, days) : '',
      doc: src.doc,
    });
    await audit(req, { action: 'content.create', target: 'invoices', targetId: d._id.toHexString(), meta: { duplicateOf: id } });
    return record(d);
  },

  /** Turns a quotation into a new invoice (linked both ways) and marks the quotation accepted. */
  async convert(req: Request, id: string, raw: unknown): Promise<InvoiceRecord> {
    const src = await load(id);
    const q = record(src);
    if (q.kind !== 'quotation') throw new AppError('BAD_REQUEST', 'Only quotations can be converted to invoices');
    if (q.convertedTo) {
      const existing = await InvoiceModel.findById(q.convertedTo).select('number').lean();
      if (existing) throw new AppError('CONFLICT', `This quotation is already invoice ${existing.number}`);
    }
    const issueDate = parse(copyInput, raw ?? {}).issueDate ?? utcToday();
    const { profile } = await getProfile();
    const d = await insert(req, {
      kind: 'invoice',
      number: '',
      status: 'draft',
      clientName: q.clientName,
      issueDate,
      dueDate: addDays(issueDate, profile.dueDays),
      doc: quotationToInvoiceDoc(q.doc),
      convertedFrom: src._id,
    });
    await InvoiceModel.updateOne(
      { _id: src._id },
      { $set: { status: 'accepted', convertedTo: d._id, updatedBy: req.user?.id ?? null } },
    );
    await audit(req, {
      action: 'content.create',
      target: 'invoices',
      targetId: d._id.toHexString(),
      meta: { convertedFrom: id },
    });
    return record(d);
  },

  async remove(req: Request, id: string): Promise<void> {
    const d = await load(id);
    await InvoiceModel.deleteOne({ _id: d._id });
    // Keep the other half of a quotation ↔ invoice pair consistent.
    await InvoiceModel.updateMany({ convertedTo: d._id }, { $set: { convertedTo: null } });
    await InvoiceModel.updateMany({ convertedFrom: d._id }, { $set: { convertedFrom: null } });
    await audit(req, { action: 'content.delete', target: 'invoices', targetId: id, meta: { number: d.number } });
  },

  async bulk(req: Request, ids: string[], action: 'delete' | 'setStatus', status?: DocStatus): Promise<{ affected: number }> {
    const oids = ids.map((i) => new Types.ObjectId(i));
    let affected: number;
    if (action === 'delete') {
      affected = (await InvoiceModel.deleteMany({ _id: op({ $in: oids }) })).deletedCount;
      await InvoiceModel.updateMany({ convertedTo: op({ $in: oids }) }, { $set: { convertedTo: null } });
      await InvoiceModel.updateMany({ convertedFrom: op({ $in: oids }) }, { $set: { convertedFrom: null } });
    } else {
      if (!status) throw new AppError('BAD_REQUEST', 'Choose a status');
      // Only records whose kind allows the status are changed (e.g. "paid" never applies to a quotation).
      const kinds = INVOICE_KINDS.filter((k) =>
        (k === 'invoice' ? (INVOICE_STATUSES as readonly string[]) : (QUOTATION_STATUSES as readonly string[])).includes(status),
      );
      affected = (
        await InvoiceModel.updateMany(
          { _id: op({ $in: oids }), kind: op({ $in: kinds }) },
          { $set: { status, updatedBy: req.user?.id ?? null } },
        )
      ).modifiedCount;
    }
    await audit(req, { action: 'content.bulk', target: 'invoices', meta: { action, count: ids.length, status } });
    return { affected };
  },
};
