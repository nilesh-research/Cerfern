import { PAGE_KEYS, PAGE_SCHEMAS, RESOURCE_KEYS, RESOURCES, siteSettingsInput, type ResourceKey } from '@cerfern/shared';
import express, { Router } from 'express';
import { z } from 'zod';
import { AppError, zodFields } from '../../lib/errors';
import { revalidateTags } from '../../lib/external';
import { ok } from '../../lib/http';
import { assertMediaAllowed } from '../../lib/media-guard';
import { contentModel } from '../../models/content';
import { PageModel, SettingsModel } from '../../models/system';
import { asyncHandler } from '../../middleware/security';
import { requireRole } from '../auth/auth.middleware';
import { audit } from '../audit/audit.service';

const BACKUP_VERSION = 2;
const envelope = z.strictObject({
  format: z.literal('cerfern-backup'),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.string(),
  settings: z.unknown(),
  pages: z.record(z.string(), z.unknown()),
  collections: z.record(z.string(), z.array(z.unknown())),
});

const strip = (d: Record<string, unknown>) => {
  const { _id: _i, createdAt: _c, updatedAt: _u, createdBy: _cb, updatedBy: _ub, previousSlugs: _p, ...rest } = d;
  return rest;
};

export function backupRouter(): Router {
  const r = Router();
  r.use('/backup', requireRole('admin'));
  r.get(
    '/backup/export',
    asyncHandler(async (req, res) => {
      const settings = await SettingsModel.findOne({ key: 'site' }).lean();
      const pages = await PageModel.find({}).lean();
      const collections: Record<string, unknown[]> = {};
      for (const k of RESOURCE_KEYS)
        collections[k] = (await contentModel(k).find({}).sort({ order: 1 }).lean()).map((d) =>
          strip(d as Record<string, unknown>),
        );
      await audit(req, { action: 'backup.export' });
      res.setHeader('Content-Disposition', `attachment; filename="cerfern-backup-${new Date().toISOString().slice(0, 10)}.json"`);
      res.setHeader('Cache-Control', 'no-store');
      res.json({
        format: 'cerfern-backup',
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        settings: (settings?.data as unknown) ?? null,
        pages: Object.fromEntries(pages.map((p) => [p.key, p.data as unknown])),
        collections,
      });
    }),
  );

  /** Import replaces all website content. Everything is validated first; nothing is written unless the whole file is valid. */
  r.post(
    '/backup/import',
    express.json({ limit: '10mb' }),
    asyncHandler(async (req, res) => {
      const parsed = envelope.safeParse(req.body);
      if (!parsed.success)
        throw new AppError('VALIDATION_FAILED', 'This is not a valid Cerfern backup file', zodFields(parsed.error));
      const b = parsed.data;
      const settings = siteSettingsInput.safeParse(b.settings);
      if (!settings.success) throw new AppError('VALIDATION_FAILED', 'Backup settings are invalid', zodFields(settings.error));
      const pages: Partial<Record<(typeof PAGE_KEYS)[number], unknown>> = {};
      for (const k of PAGE_KEYS) {
        if (b.pages[k] === undefined) continue;
        const p = PAGE_SCHEMAS[k].safeParse(b.pages[k]);
        if (!p.success) throw new AppError('VALIDATION_FAILED', `Backup page "${k}" is invalid`, zodFields(p.error));
        pages[k] = p.data;
      }
      const cols: Partial<Record<ResourceKey, Record<string, unknown>[]>> = {};
      for (const [k, items] of Object.entries(b.collections)) {
        if (!RESOURCE_KEYS.includes(k as ResourceKey)) throw new AppError('VALIDATION_FAILED', `Unknown collection "${k}"`);
        const key = k as ResourceKey;
        cols[key] = items.map((it, i) => {
          const raw = { ...(it as Record<string, unknown>) };
          const slug = raw.slug;
          const res2 = RESOURCES[key].schema.safeParse(raw);
          if (!res2.success) throw new AppError('VALIDATION_FAILED', `Item ${i + 1} in "${k}" is invalid`, zodFields(res2.error));
          const data = res2.data as Record<string, unknown>;
          if (key === 'jobs' && typeof slug === 'string') data.slug = slug;
          return data;
        });
      }
      assertMediaAllowed({ settings: settings.data, pages, cols });
      await SettingsModel.updateOne(
        { key: 'site' },
        { $set: { data: settings.data, updatedBy: req.user?.id ?? null } },
        { upsert: true },
      );
      for (const k of PAGE_KEYS) {
        if (pages[k] === undefined) continue;
        await PageModel.updateOne({ key: k }, { $set: { data: pages[k], updatedBy: req.user?.id ?? null } }, { upsert: true });
      }
      for (const [k, items] of Object.entries(cols)) {
        const M = contentModel(k as ResourceKey);
        await M.deleteMany({});
        if (items.length)
          await M.insertMany(items.map((d) => ({ ...d, createdBy: req.user?.id ?? null, updatedBy: req.user?.id ?? null })));
      }
      await audit(req, { action: 'backup.import', meta: { collections: Object.keys(cols).length } });
      void revalidateTags(['site', 'sitemap', 'jobs', 'redirects', ...PAGE_KEYS.map((p) => `page:${p}`)]);
      ok(res, { imported: true });
    }),
  );
  return r;
}
