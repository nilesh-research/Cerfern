import 'server-only';
import { PAGE_KEYS, type PageKey } from '@cerfern/shared';
import { unstable_cache } from 'next/cache';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { AppError } from '@/server/lib/errors';
import { logger } from '@/server/lib/logger';
import { jobBySlug, pageBundle, siteInfo, sitemapData } from '@/server/modules/public/public.service';
import { ensureReady } from '@/server/setup';
import type { Bundles, Job, SiteInfo } from './types';

export class ApiUnavailableError extends Error {}

/** During `next build`, defer a route to request time instead of failing the build when the database can't serve it yet. */
async function deferIfBuilding(): Promise<void> {
  if (process.env.NEXT_PHASE === 'phase-production-build') await connection();
}

/**
 * Server-side read of public content, straight from the database (no HTTP hop), through Next's Data Cache.
 * Every entry is tagged so content changes revalidate it on demand (ISR at the data layer, see /api/revalidate).
 * Results are JSON round-tripped so cached and fresh reads have the exact shape the public REST API returns.
 */
async function read<T>(key: string, tags: string[], load: () => Promise<unknown>, revalidate = 3600): Promise<T | null> {
  const cached = unstable_cache(
    async () => {
      await ensureReady();
      try {
        return JSON.parse(JSON.stringify(await load())) as unknown;
      } catch (err) {
        if (err instanceof AppError && err.status === 404) return null;
        throw err;
      }
    },
    ['public-api', key],
    { tags, revalidate },
  );
  try {
    return (await cached()) as T | null;
  } catch (err) {
    await deferIfBuilding();
    logger.error({ err, key }, 'content read failed (see /api/setup-status)');
    throw new ApiUnavailableError(err instanceof Error ? err.message : 'Content unavailable');
  }
}

export async function getSite(): Promise<SiteInfo> {
  const s = await read<SiteInfo>('site', ['site'], siteInfo);
  if (!s) {
    await deferIfBuilding();
    throw new ApiUnavailableError('Site settings missing - run `pnpm db:setup`');
  }
  return s;
}

export async function getBundle<K extends PageKey>(key: K): Promise<Bundles[K]> {
  if (!(PAGE_KEYS as readonly string[]).includes(key)) notFound();
  const b = await read<Bundles[K]>(`page:${key}`, [`page:${key}`, 'site'], () => pageBundle(key));
  if (!b) notFound();
  return b;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export async function getJob(slug: string): Promise<{ job: Job } | { redirectTo: string }> {
  if (!SLUG.test(slug) || slug.length > 120) notFound();
  const j = await read<{ job: Job } | { redirectTo: string }>(`job:${slug}`, ['jobs', 'page:careers', 'site'], () =>
    jobBySlug(slug),
  );
  if (!j) notFound();
  return j;
}

export async function getSitemap(): Promise<{
  pages: { key: PageKey; lastModified: string }[];
  jobs: { slug: string; lastModified: string }[];
}> {
  return (await read('sitemap', ['sitemap', 'site', 'jobs'], sitemapData)) ?? { pages: [], jobs: [] };
}
