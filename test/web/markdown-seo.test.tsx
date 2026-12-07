import type { SiteSettings } from '@cerfern/shared';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Markdown } from '@/components/Markdown';
import { safeHref } from '@/lib/format';
import { breadcrumb, faqJsonLd, pageMetadata } from '@/lib/seo';

describe('Markdown sanitiser', () => {
  it('drops raw HTML and script URLs', () => {
    const { container } = render(
      <Markdown>
        {'Hello <script>alert(1)</script> <img src=x onerror=alert(1)> [x](javascript:alert(1)) [ok](https://example.com)'}
      </Markdown>,
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    const links = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(links).toEqual(['https://example.com/']);
    expect(container.querySelector('a')?.getAttribute('rel')).toBe('noopener noreferrer');
  });
  it('safeHref allows only http(s) and site-relative URLs', () => {
    expect(safeHref('/careers')).toBe('/careers');
    expect(safeHref('//evil.example')).toBeUndefined();
    expect(safeHref('data:text/html,hi')).toBeUndefined();
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
  });
});

const site = {
  siteName: 'Cerfern',
  siteUrl: 'https://www.cerfern.com',
  defaultOgImage: '',
  twitterHandle: 'cerfern',
} as SiteSettings;
const seo = { title: '', description: '', ogImage: '', ogImageAlt: '', canonical: '', noindex: false };

describe('SEO helpers', () => {
  it('builds canonical, Open Graph and Twitter metadata with fallbacks', () => {
    const m = pageMetadata(site, seo, '/services', { title: 'Services', description: 'What we do' });
    expect(m.alternates?.canonical).toBe('https://www.cerfern.com/services');
    expect(m.title).toEqual({ absolute: 'Services | Cerfern' });
    expect(m.robots).toEqual({ index: true, follow: true });
    expect(JSON.stringify(m.openGraph)).toContain('https://www.cerfern.com/og?title=Services');
    expect(m.twitter).toMatchObject({ card: 'summary_large_image', site: '@cerfern' });
  });
  it('honours noindex and explicit canonical', () => {
    const m = pageMetadata(site, { ...seo, noindex: true, canonical: 'https://elsewhere.example/a' }, '/x', {
      title: 'X',
      description: '',
    });
    expect(m.robots).toEqual({ index: false, follow: false });
    expect(m.alternates?.canonical).toBe('https://elsewhere.example/a');
  });
  it('emits valid BreadcrumbList and FAQPage structures', () => {
    const b = breadcrumb(site, [{ name: 'Careers', path: '/careers' }]) as {
      itemListElement: { position: number; item: string }[];
    };
    expect(b.itemListElement.map((i) => [i.position, i.item])).toEqual([
      [1, 'https://www.cerfern.com/'],
      [2, 'https://www.cerfern.com/careers'],
    ]);
    expect(faqJsonLd([{ q: 'Q?', a: 'A.' }])).toMatchObject({
      '@type': 'FAQPage',
      mainEntity: [{ '@type': 'Question', name: 'Q?', acceptedAnswer: { text: 'A.' } }],
    });
  });
});
