import { PAGE_KEYS, PAGE_SCHEMAS, RESOURCES, siteSettingsInput, type ResourceKey } from '@cerfern/shared';
import { connectDb, disconnectDb } from '../db/connect';
import { logger } from '../lib/logger';
import { contentModel } from '../models/content';
import { PageModel, SettingsModel } from '../models/system';
import { COLLECTIONS, PAGES, SETTINGS } from './seed-data';

/**
 * Idempotent seed: only fills what is missing. `--force` overwrites settings/pages and
 * replaces seeded collections (never touches users, leads, applications or media).
 */
export async function seed(force = false): Promise<void> {
  const settings = siteSettingsInput.parse(SETTINGS);
  if (force || !(await SettingsModel.exists({ key: 'site' })))
    await SettingsModel.updateOne({ key: 'site' }, { $set: { data: settings } }, { upsert: true });
  for (const k of PAGE_KEYS) {
    const data = PAGE_SCHEMAS[k].parse(PAGES[k]);
    if (force || !(await PageModel.exists({ key: k })))
      await PageModel.updateOne({ key: k }, { $set: { data } }, { upsert: true });
  }
  for (const [key, rows] of Object.entries(COLLECTIONS) as [ResourceKey, Record<string, unknown>[]][]) {
    const M = contentModel(key);
    if (!force && (await M.estimatedDocumentCount()) > 0) continue;
    const parsed = rows.map((r) => {
      const slug = r.slug;
      const d = RESOURCES[key].schema.parse(r) as Record<string, unknown>;
      if (key === 'jobs' && typeof slug === 'string') d.slug = slug;
      return d;
    });
    if (force) await M.deleteMany({});
    if (parsed.length) await M.insertMany(parsed);
  }
  for (const key of Object.keys(RESOURCES) as ResourceKey[]) await contentModel(key).syncIndexes();
}

const isMain = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isMain) {
  const force = process.argv.includes('--force');
  connectDb()
    .then(() => seed(force))
    .then(() => {
      logger.info({ force }, 'seed complete');
    })
    .catch((err: unknown) => {
      logger.error({ err }, 'seed failed');
      process.exitCode = 1;
    })
    .finally(() => void disconnectDb());
}
