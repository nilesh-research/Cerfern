import { Schema, type InferSchemaType } from 'mongoose';
import { APPLICATION_STATUSES, AUDIT_ACTIONS, LEAD_STATUSES, PAGE_KEYS, ROLES } from '@cerfern/shared';
import { audit, defineModel } from './common';

const opts = { timestamps: true, versionKey: false, minimize: false } as const;

/* ---------- singletons ---------- */
const settingsSchema = new Schema(
  { key: { type: String, default: 'site', unique: true }, data: { type: Schema.Types.Mixed, required: true }, ...audit },
  opts,
);
export const SettingsModel = defineModel('SiteSettings', settingsSchema, 'sitesettings');

const pageSchema = new Schema(
  {
    key: { type: String, enum: PAGE_KEYS, required: true, unique: true },
    data: { type: Schema.Types.Mixed, required: true },
    ...audit,
  },
  opts,
);
export const PageModel = defineModel('PageContent', pageSchema, 'pagecontents');

/* ---------- inbox ---------- */
const leadSchema = new Schema(
  {
    name: { type: String, required: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, maxlength: 254 },
    company: { type: String, default: '', maxlength: 160 },
    need: { type: String, default: '', maxlength: 120 },
    preferredDate: { type: String, default: '' },
    preferredTime: { type: String, default: '' },
    project: { type: String, default: '', maxlength: 4000 },
    status: { type: String, enum: LEAD_STATUSES, default: 'new' },
    notes: { type: String, default: '', maxlength: 4000 },
    consentAt: { type: Date, required: true },
    ipHash: { type: String, default: '' },
    search: { type: String, default: '' },
    ...audit,
  },
  opts,
);
leadSchema.index({ status: 1, createdAt: -1 });
leadSchema.index({ createdAt: -1 });
leadSchema.index({ email: 1 });
leadSchema.index({ search: 1 });
export const LeadModel = defineModel('Lead', leadSchema, 'leads');
export type LeadDoc = InferSchemaType<typeof leadSchema>;

const applicationSchema = new Schema(
  {
    jobId: { type: Schema.Types.ObjectId, ref: 'Jobs', required: true },
    jobTitle: { type: String, default: '' },
    name: { type: String, required: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, maxlength: 254 },
    phone: { type: String, default: '', maxlength: 40 },
    linkedin: { type: String, default: '', maxlength: 2048 },
    portfolio: { type: String, default: '', maxlength: 2048 },
    message: { type: String, default: '', maxlength: 4000 },
    cvKey: { type: String, required: true },
    cvName: { type: String, required: true, maxlength: 200 },
    cvSize: { type: Number, required: true },
    cvMime: { type: String, required: true },
    status: { type: String, enum: APPLICATION_STATUSES, default: 'new' },
    notes: { type: String, default: '', maxlength: 4000 },
    consentAt: { type: Date, required: true },
    employmentEndedAt: { type: Date, default: null },
    retainUntil: { type: Date, default: null },
    ipHash: { type: String, default: '' },
    search: { type: String, default: '' },
    ...audit,
  },
  opts,
);
applicationSchema.index({ status: 1, createdAt: -1 });
applicationSchema.index({ jobId: 1, createdAt: -1 });
applicationSchema.index({ createdAt: -1 });
applicationSchema.index({ email: 1 });
applicationSchema.index({ retainUntil: 1 });
applicationSchema.index({ search: 1 });
export const ApplicationModel = defineModel('Application', applicationSchema, 'applications');
export type ApplicationDoc = InferSchemaType<typeof applicationSchema>;

/* ---------- media ---------- */
const mediaSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    url: { type: String, required: true },
    variants: { type: [new Schema({ width: Number, key: String, url: String }, { _id: false })], default: [] },
    mime: { type: String, required: true },
    width: Number,
    height: Number,
    bytes: Number,
    alt: { type: String, required: true, maxlength: 250 },
    originalName: { type: String, default: '', maxlength: 200 },
    search: { type: String, default: '' },
    ...audit,
  },
  opts,
);
mediaSchema.index({ createdAt: -1 });
mediaSchema.index({ search: 1 });
export const MediaModel = defineModel('Media', mediaSchema, 'media');

/* ---------- auth ---------- */
const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, maxlength: 80 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'editor' },
    totpSecret: { type: String, default: null, select: false },
    totpEnabled: { type: Boolean, default: false },
    recoveryCodes: { type: [String], default: [], select: false },
    failedLogins: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lockouts: { type: Number, default: 0 },
    tokenVersion: { type: Number, default: 0 },
    mustChangePassword: { type: Boolean, default: false },
    disabled: { type: Boolean, default: false },
    lastLoginAt: { type: Date, default: null },
    ...audit,
  },
  opts,
);
export const UserModel = defineModel('User', userSchema, 'users');
export type UserDoc = InstanceType<typeof UserModel>;

const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    familyId: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedAt: { type: Date, default: null },
    userAgent: { type: String, default: '', maxlength: 300 },
    ipHash: { type: String, default: '' },
    lastUsedAt: { type: Date, default: () => new Date() },
  },
  opts,
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const SessionModel = defineModel('Session', sessionSchema, 'sessions');

const resetSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  opts,
);
resetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });
export const PasswordResetModel = defineModel('PasswordReset', resetSchema, 'passwordresets');

/* ---------- audit ---------- */
const auditSchema = new Schema(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorEmail: { type: String, default: '' },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    target: { type: String, default: '' },
    targetId: { type: String, default: '' },
    meta: { type: Schema.Types.Mixed, default: {} },
    ipHash: { type: String, default: '' },
    requestId: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);
/** Audit events are kept for 12 months (TTL), long enough for incident investigation; see docs/SECURITY.md. */
auditSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });
auditSchema.index({ action: 1, createdAt: -1 });
auditSchema.index({ actorId: 1, createdAt: -1 });
export const AuditLogModel = defineModel('AuditLog', auditSchema, 'auditlogs');

/* ---------- outbox (email retry queue) ---------- */
const outboxSchema = new Schema(
  {
    to: { type: String, required: true },
    replyTo: { type: String, default: '' },
    subject: { type: String, required: true },
    text: { type: String, required: true },
    html: { type: String, required: true },
    status: { type: String, enum: ['pending', 'sent', 'failed'], default: 'pending' },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: () => new Date() },
    lastError: { type: String, default: '' },
    sentAt: { type: Date, default: null },
  },
  opts,
);
outboxSchema.index({ status: 1, nextAttemptAt: 1 });
outboxSchema.index({ sentAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30, partialFilterExpression: { status: 'sent' } });
export const OutboxModel = defineModel('Outbox', outboxSchema, 'outbox');

/* ---------- rate limiting (shared store) ---------- */
const rateSchema = new Schema(
  { _id: String, hits: { type: Number, default: 0 }, expiresAt: { type: Date, required: true } },
  { versionKey: false },
);
rateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RateLimitModel = defineModel('RateLimit', rateSchema, 'ratelimits');
