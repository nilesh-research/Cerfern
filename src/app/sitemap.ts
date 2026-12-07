import type { MetadataRoute } from 'next';
import { getSitemap, getSite } from '@/lib/api-server';

const PATHS: Record<string, string> = {
  home: '/',
  services: '/services',
  portfolio: '/portfolio',
  culture: '/culture',
  careers: '/careers',
  contact: '/contact',
  privacy: '/privacy',
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ settings }, data] = await Promise.all([getSite(), getSitemap()]);
  const base = settings.siteUrl.replace(/\/$/, '');
  const pages = data.pages.flatMap((p) => {
    const path = PATHS[p.key];
    if (!path) return [];
    const entries: MetadataRoute.Sitemap = [
      {
        url: `${base}${path === '/' ? '' : path}` || base,
        lastModified: new Date(p.lastModified),
        changeFrequency: 'weekly',
        priority: p.key === 'home' ? 1 : 0.7,
      },
    ];
    if (p.key === 'privacy')
      entries.push({
        url: `${base}/privacy/recruitment`,
        lastModified: new Date(p.lastModified),
        changeFrequency: 'yearly',
        priority: 0.2,
      });
    return entries;
  });
  const jobs = data.jobs.map((j) => ({
    url: `${base}/careers/${j.slug}`,
    lastModified: new Date(j.lastModified),
    changeFrequency: 'weekly' as const,
    priority: 0.6,
  }));
  return [...pages, ...jobs];
}
