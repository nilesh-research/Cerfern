import { DOC_STATUSES, INVOICE_KINDS } from '@cerfern/shared';
import { Schema, type InferSchemaType } from 'mongoose';
import { audit, defineModel } from './common';

/* Invoices and quotations. `doc` is validated by the shared zod schema before every write. */
const invoiceSchema = new Schema(
  {
    kind: { type: String, enum: INVOICE_KINDS, required: true },
    number: { type: String, required: true, maxlength: 40 },
    status: { type: String, enum: DOC_STATUSES, default: 'draft' },
    clientName: { type: String, default: '', maxlength: 160 },
    // ISO dates kept as strings: they sort and compare correctly and never shift with time zones.
    issueDate: { type: String, required: true, maxlength: 10 },
    dueDate: { type: String, default: '', maxlength: 10 },
    total: { type: Number, default: 0 },
    currency: { type: String, default: '', maxlength: 12 },
    doc: { type: Schema.Types.Mixed, required: true },
    convertedFrom: { type: Schema.Types.ObjectId, default: null },
    convertedTo: { type: Schema.Types.ObjectId, default: null },
    search: { type: String, default: '' },
    ...audit,
  },
  { timestamps: true, versionKey: false, minimize: false, strict: 'throw' },
);
invoiceSchema.index({ kind: 1, number: 1 }, { unique: true });
invoiceSchema.index({ kind: 1, status: 1, issueDate: -1 });
invoiceSchema.index({ issueDate: -1 });
invoiceSchema.index({ search: 1 });
export const InvoiceModel = defineModel('Invoice', invoiceSchema, 'invoices');
export type InvoiceDocRecord = InferSchemaType<typeof invoiceSchema>;

/** Sequence per kind, prefix and year (e.g. "invoice:INV:2026"), incremented atomically. */
const counterSchema = new Schema(
  { _id: { type: String, required: true }, seq: { type: Number, default: 0 } },
  { versionKey: false },
);
export const CounterModel = defineModel('Counter', counterSchema, 'counters');
