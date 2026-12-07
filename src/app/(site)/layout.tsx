import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { headers } from 'next/headers';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Analytics } from '@/components/site/Analytics';
import { Footer } from '@/components/site/Footer';
import { Header } from '@/components/site/Header';
import { RevealObserver } from '@/components/site/Reveal';
import { JsonLd } from '@/components/JsonLd';
import { getSite } from '@/lib/api-server';
import { jakarta } from '@/lib/fonts';
import { Icon } from '@/lib/icons';
import { absolute } from '@/lib/seo';
import { ctaFor, navFor } from './site-shell';
import '@/styles/site.css';

export const viewport: Viewport = { themeColor: '#0a0a0a', width: 'device-width', initialScale: 1 };

export async function generateMetadata(): Promise<Metadata> {
  const { settings: s } = await getSite();
  return {
    metadataBase: new URL(s.siteUrl),
    title: { default: s.metaTitle || s.siteName, template: `%s | ${s.siteName}` },
    applicationName: s.siteName,
    icons: { icon: [{ url: s.favicon || '/brand/favicon-32.png' }], apple: [{ url: '/brand/apple-touch-icon.png' }] },
    manifest: '/manifest.webmanifest',
    formatDetection: { telephone: false },
  };
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  // Every HTML response carries a per-request CSP nonce, so pages must never be prerendered to static HTML.
  // Data is still cached (tagged fetch cache + on-demand revalidation) - see docs/DECISIONS.md.
  await connection();
  const site = await getSite();
  const s = site.settings;
  const nav = navFor(site);
  const sameAs = [s.linkedin, s.facebook, s.instagram, s.youtube, s.tiktok].filter(Boolean);
  return (
    <html
      lang="en"
      className={jakarta.variable}
      style={{ ['--cz-accent' as string]: s.accent, ['--cz-brand' as string]: s.brand }}
    >
      <body className="site-mode">
        <a className="cz-skip" href="#main">
          Skip to content
        </a>
        <Header nav={nav} cta={ctaFor(site)} logo={s.logoDark?.url ?? '/brand/logo-black.png'} siteName={s.siteName} />
        <main id="main">{children}</main>
        <Footer settings={s} nav={nav} showPrivacy={!site.visibility.privacy} />
        {s.showAdminButton ? (
          <Link className="cz-admin-fab" href="/admin" prefetch={false}>
            <Icon name="settings" size={16} /> Admin
          </Link>
        ) : null}
        <RevealObserver />
        <Analytics
          src={process.env.NEXT_PUBLIC_ANALYTICS_SRC ?? ''}
          domain={s.analyticsDomain}
          nonce={(await headers()).get('x-nonce') ?? undefined}
          privacyHref={site.visibility.privacy ? null : '/privacy'}
        />
        <JsonLd
          data={[
            {
              '@context': 'https://schema.org',
              '@type': 'Organization',
              name: s.siteName,
              url: s.siteUrl,
              logo: absolute(s, s.logoDark?.url ?? '/brand/logo-black.png'),
              ...(sameAs.length ? { sameAs } : {}),
              ...(s.email
                ? {
                    contactPoint: [
                      {
                        '@type': 'ContactPoint',
                        contactType: 'sales',
                        email: s.email,
                        ...(s.phone ? { telephone: s.phone } : {}),
                      },
                    ],
                  }
                : {}),
            },
            { '@context': 'https://schema.org', '@type': 'WebSite', name: s.siteName, url: s.siteUrl },
          ]}
        />
      </body>
    </html>
  );
}
