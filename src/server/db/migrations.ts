import mongoose, { type mongo } from 'mongoose';
import { logger } from '../lib/logger';

/**
 * Schema migrations as plain functions so they bundle into the serverless app and run from the
 * Vercel build step (scripts/setup-db.ts). Applied names are recorded in the `changelog` collection
 * using the same shape as migrate-mongo, so a database created by the original monorepo is recognised.
 * Every migration must be idempotent (createIndex is).
 */
type Db = mongo.Db;

interface Migration {
  name: string;
  up: (db: Db) => Promise<void>;
}

const index =
  (db: Db) =>
  (c: string, spec: mongo.IndexSpecification, opts: mongo.IndexOptions = {}) =>
    db.collection(c).createIndex(spec, opts, undefined);

export const MIGRATIONS: Migration[] = [
  {
    // Production runs with autoIndex disabled; this migration creates every index the queries rely on.
    name: '20261109000000-initial-indexes.cjs',
    async up(db) {
      const ix = index(db);
      for (const c of [
        'services',
        'capabilities',
        'processsteps',
        'casestudies',
        'testimonials',
        'clients',
        'whyus',
        'faqs',
        'founders',
        'offices',
        'values',
        'pledges',
        'benefits',
        'blogposts',
        'redirects',
      ]) {
        await ix(c, { active: 1, order: 1 });
        await ix(c, { order: 1 });
        await ix(c, { updatedAt: -1 });
      }
      await ix('faqs', { page: 1, active: 1, order: 1 });
      await ix('testimonials', { page: 1, active: 1, order: 1 });
      await ix('blogposts', { pages: 1, active: 1, order: 1 });
      await ix('redirects', { from: 1 }, { unique: true });
      await ix('jobs', { slug: 1 }, { unique: true });
      await ix('jobs', { previousSlugs: 1 });
      await ix('jobs', { status: 1, order: 1 });
      await ix('jobs', { status: 1, department: 1 });
      await ix('sitesettings', { key: 1 }, { unique: true });
      await ix('pagecontents', { key: 1 }, { unique: true });
      await ix('leads', { status: 1, createdAt: -1 });
      await ix('leads', { createdAt: -1 });
      await ix('leads', { email: 1 });
      await ix('leads', { search: 1 });
      await ix('applications', { status: 1, createdAt: -1 });
      await ix('applications', { jobId: 1, createdAt: -1 });
      await ix('applications', { createdAt: -1 });
      await ix('applications', { email: 1 });
      await ix('applications', { retainUntil: 1 });
      await ix('applications', { search: 1 });
      await ix('media', { key: 1 }, { unique: true });
      await ix('media', { createdAt: -1 });
      await ix('users', { email: 1 }, { unique: true });
      await ix('sessions', { tokenHash: 1 }, { unique: true });
      await ix('sessions', { familyId: 1 });
      await ix('sessions', { userId: 1 });
      await ix('sessions', { expiresAt: 1 }, { expireAfterSeconds: 0 });
      await ix('passwordresets', { tokenHash: 1 }, { unique: true });
      await ix('passwordresets', { expiresAt: 1 }, { expireAfterSeconds: 3600 });
      await ix('auditlogs', { createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 365 });
      await ix('auditlogs', { action: 1, createdAt: -1 });
      await ix('outbox', { status: 1, nextAttemptAt: 1 });
      await ix('ratelimits', { expiresAt: 1 }, { expireAfterSeconds: 0 });
    },
  },
  {
    // Portfolio page: projects + client reviews collections.
    name: '20261117000000-portfolio-indexes.cjs',
    async up(db) {
      const ix = index(db);
      for (const c of ['projects', 'reviews']) {
        await ix(c, { active: 1, order: 1 });
        await ix(c, { order: 1 });
        await ix(c, { updatedAt: -1 });
      }
      await ix('projects', { active: 1, featured: -1, order: 1 });
    },
  },
  {
    // Invoices & quotations (admin only) + numbering counters.
    name: '20261121000000-invoices.cjs',
    async up(db) {
      const ix = index(db);
      await ix('invoices', { kind: 1, number: 1 }, { unique: true });
      await ix('invoices', { kind: 1, status: 1, issueDate: -1 });
      await ix('invoices', { issueDate: -1 });
      await ix('invoices', { search: 1 });
    },
  },
  {
    // Uploaded files live in GridFS when no S3 bucket is configured (see lib/storage.ts).
    name: '20261207000000-gridfs-indexes',
    async up(db) {
      const ix = index(db);
      for (const bucket of ['media', 'private']) {
        await ix(`${bucket}.files`, { filename: 1, uploadDate: 1 });
        await ix(`${bucket}.chunks`, { files_id: 1, n: 1 }, { unique: true });
      }
    },
  },
];

/** Apply pending migrations in order. Returns the names that were applied. */
export async function runMigrations(db: Db = requireDb()): Promise<string[]> {
  const changelog = db.collection<{ fileName: string; appliedAt: Date }>('changelog');
  const done = new Set(
    (await changelog.find({}).project<{ fileName: string }>({ fileName: 1 }).toArray()).map((d) => d.fileName),
  );
  const applied: string[] = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.name)) continue;
    await m.up(db);
    await changelog.insertOne({ fileName: m.name, appliedAt: new Date() });
    applied.push(m.name);
    logger.info({ migration: m.name }, 'migration applied');
  }
  return applied;
}

function requireDb(): Db {
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB is not connected');
  return db;
}
