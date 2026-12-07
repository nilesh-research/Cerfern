import type { MetadataRoute } from 'next';
import { getSite } from '@/lib/api-server';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { settings } = await getSite();
  const base = settings.siteUrl.replace(/\/$/, '');
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api'] }], sitemap: `${base}/sitemap.xml`, host: base };
}
