import 'server-only';
import type { SiteInfo } from '@/lib/types';
import type { NavItem } from '@/components/site/Header';

const NAV: { key: 'services' | 'portfolio' | 'culture' | 'careers' | 'contact'; label: string; href: string }[] = [
  { key: 'services', label: 'Services', href: '/services' },
  { key: 'portfolio', label: 'Portfolio', href: '/portfolio' },
  { key: 'culture', label: 'Culture', href: '/culture' },
  { key: 'careers', label: 'Careers', href: '/careers' },
  { key: 'contact', label: 'Contact', href: '/contact' },
];

/** Navigation derived from page visibility; externalCareersUrl overrides the Careers link. */
export function navFor(site: SiteInfo): NavItem[] {
  return NAV.filter((n) => !site.visibility[n.key] || (n.key === 'careers' && site.settings.externalCareersUrl)).map((n) =>
    n.key === 'careers' && site.settings.externalCareersUrl
      ? { label: n.label, href: site.settings.externalCareersUrl, external: true }
      : { label: n.label, href: n.href, external: false },
  );
}
export function ctaFor(site: SiteInfo): { label: string; href: string } {
  return { label: site.settings.ctaLabel, href: site.visibility.contact ? `mailto:${site.settings.email}` : '/contact' };
}
