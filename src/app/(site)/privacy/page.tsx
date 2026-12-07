import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { getBundle, getSite } from '@/lib/api-server';
import { breadcrumb, pageMetadata } from '@/lib/seo';
import { PolicyView } from './PolicyView';

export async function generateMetadata(): Promise<Metadata> {
  const [{ settings }, b] = await Promise.all([getSite(), getBundle('privacy')]);
  return pageMetadata(settings, b.page.seo, '/privacy', {
    title: 'Privacy Policy',
    description: `How ${settings.siteName} handles personal information.`,
  });
}

export default async function PrivacyPolicy() {
  const [site, b] = await Promise.all([getSite(), getBundle('privacy')]);
  return (
    <>
      <PolicyView page={b.page} settings={site.settings} tab="website" />
      <JsonLd data={breadcrumb(site.settings, [{ name: 'Privacy Policy', path: '/privacy' }])} />
    </>
  );
}
