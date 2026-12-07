import { HIDEABLE_PAGES, PAGE_KEYS, PAGE_SCHEMAS, siteSettingsInput, type PageKey, type SiteSettings } from '@cerfern/shared';
import type { Request } from 'express';
import type { z } from 'zod';
import { AppError, notFound } from '../../lib/errors';
import { revalidateTags } from '../../lib/external';
import { parse } from '../../lib/http';
import { assertMediaAllowed } from '../../lib/media-guard';
import { PageModel, SettingsModel } from '../../models/system';
import { audit } from '../audit/audit.service';

export function isPageKey(k: string): k is PageKey {
  return (PAGE_KEYS as readonly string[]).includes(k);
}

export async function getSettings(): Promise<SiteSettings> {
  const doc = await SettingsModel.findOne({ key: 'site' }).lean();
  if (!doc) throw new AppError('NOT_FOUND', 'Site settings have not been seeded yet');
  return siteSettingsInput.parse(doc.data);
}

export async function updateSettings(req: Request, input: unknown): Promise<SiteSettings> {
  const data = parse(siteSettingsInput, input);
  assertMediaAllowed(data);
  await SettingsModel.updateOne({ key: 'site' }, { $set: { data, updatedBy: req.user?.id ?? null } }, { upsert: true });
  await audit(req, { action: 'settings.update' });
  void revalidateTags(['site', 'sitemap', ...PAGE_KEYS.map((p) => `page:${p}`)]);
  return data;
}

export async function getPage<K extends PageKey>(key: K): Promise<z.infer<(typeof PAGE_SCHEMAS)[K]>> {
  const doc = await PageModel.findOne({ key }).lean();
  if (!doc) throw notFound('Page');
  return PAGE_SCHEMAS[key].parse(doc.data) as z.infer<(typeof PAGE_SCHEMAS)[K]>;
}

export async function updatePage(req: Request, key: PageKey, input: unknown) {
  const data = parse(PAGE_SCHEMAS[key], input) as Record<string, unknown>;
  // Visibility is owned by setVisibility(); a content save must never flip it (e.g. a stale editor tab).
  const current = await PageModel.findOne({ key }).select('data.hidden').lean<{ data?: { hidden?: boolean } }>();
  data.hidden = key === 'home' ? false : current?.data?.hidden === true;
  assertMediaAllowed(data);
  await PageModel.updateOne({ key }, { $set: { data, updatedBy: req.user?.id ?? null } }, { upsert: true });
  await audit(req, { action: 'page.update', target: key });
  void revalidateTags([`page:${key}`, 'site', 'sitemap']);
  return data;
}

export async function setVisibility(req: Request, key: PageKey, hidden: boolean): Promise<void> {
  if (!(HIDEABLE_PAGES as readonly string[]).includes(key)) throw new AppError('BAD_REQUEST', 'The home page cannot be hidden');
  const r = await PageModel.updateOne({ key }, { $set: { 'data.hidden': hidden, updatedBy: req.user?.id ?? null } });
  if (r.matchedCount === 0) throw notFound('Page');
  await audit(req, { action: 'page.update', target: key, meta: { hidden } });
  void revalidateTags([`page:${key}`, 'site', 'sitemap']);
}

export async function visibilityMap(): Promise<Record<PageKey, boolean>> {
  const docs = await PageModel.find({}).select('key data.hidden').lean<{ key: PageKey; data: { hidden?: boolean } }[]>();
  const map = Object.fromEntries(PAGE_KEYS.map((k) => [k, false])) as Record<PageKey, boolean>;
  for (const d of docs) map[d.key] = d.key !== 'home' && d.data.hidden === true;
  return map;
}
