import type { Metadata } from 'next';
import type { SeoInput, SiteSettings } from '@cerfern/shared';

export function absolute(site: SiteSettings, path: string): string {
  return new URL(path, site.siteUrl).toString();
}

/** Build page metadata from CMS SEO fields with sensible fallbacks. */
export function pageMetadata(
  site: SiteSettings,
  seo: SeoInput,
  path: string,
  fallback: { title: string; description: string },
): Metadata {
  const title = seo.title || fallback.title;
  const description = seo.description || fallback.description;
  const canonical = seo.canonical || absolute(site, path);
  const og = seo.ogImage || site.defaultOgImage || `/og?title=${encodeURIComponent(title.slice(0, 90))}`;
  const ogAbs = absolute(site, og);
  return {
    title: { absolute: path === '/' ? title : `${title} | ${site.siteName}` },
    description,
    alternates: { canonical },
    robots: seo.noindex ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: {
      type: 'website',
      siteName: site.siteName,
      title,
      description,
      url: canonical,
      images: [{ url: ogAbs, width: 1200, height: 630, alt: seo.ogImageAlt || title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogAbs],
      ...(site.twitterHandle ? { site: site.twitterHandle.startsWith('@') ? site.twitterHandle : `@${site.twitterHandle}` } : {}),
    },
  };
}

export function breadcrumb(site: SiteSettings, items: { name: string; path: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: 'Home', path: '/' }, ...items].map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: absolute(site, it.path),
    })),
  };
}

export function faqJsonLd(faqs: { q: string; a: string }[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}
