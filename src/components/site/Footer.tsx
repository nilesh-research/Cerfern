import Image from 'next/image';
import Link from 'next/link';
import type { SiteSettings } from '@cerfern/shared';
import { Icon } from '@/lib/icons';
import { safeHref } from '@/lib/format';
import type { NavItem } from './Header';
import { BackToTop } from './Interactive';

const SOCIAL = ['linkedin', 'facebook', 'instagram', 'youtube', 'tiktok'] as const;

export function Footer({ settings: s, nav, showPrivacy }: { settings: SiteSettings; nav: NavItem[]; showPrivacy: boolean }) {
  let ring = `${(s.tagline || s.siteName).toUpperCase().trim()} `;
  while (ring.length < 34) ring += ring;
  const socials = SOCIAL.map((k) => [k, safeHref(s[k])] as const).filter(([, href]) => href);
  return (
    <footer className="cz-footer">
      <div className="cz-footer__badge" aria-hidden="true">
        <svg viewBox="0 0 220 220" width="100%" height="100%">
          <circle cx="110" cy="110" r="108" fill="var(--cz-accent)" />
          <defs>
            <path id="cz-ring" d="M110 110m-78 0a78 78 0 1 1 156 0a78 78 0 1 1-156 0" />
          </defs>
          <text fontFamily="var(--cz-head)" fontWeight="700" fontSize="17" letterSpacing="3.6" fill="#0a0a0a">
            <textPath href="#cz-ring" textLength="486" lengthAdjust="spacing">
              {ring.trim()}
            </textPath>
          </text>
        </svg>
        <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
          <Image src="/brand/mark-black.png" alt="" width={54} height={54} style={{ width: 54, height: 'auto' }} />
        </span>
      </div>
      <div className="cz-wrap">
        <Image
          src={s.logoLight?.url ?? '/brand/logo-white.png'}
          alt={s.siteName}
          width={167}
          height={30}
          style={{ height: 30, width: 'auto' }}
          unoptimized={(s.logoLight?.url ?? '').endsWith('.svg')}
        />
        <h2>{s.footerHeading}</h2>
        <div className="cz-footer__grid">
          <div className="cz-footer__cols">
            {s.email ? (
              <div>
                <b>Email</b>
                <a href={`mailto:${s.email}`}>{s.email}</a>
              </div>
            ) : null}
            {s.phone ? (
              <div>
                <b>Phone</b>
                <a href={`tel:${s.phone.replace(/\s+/g, '')}`}>{s.phone}</a>
              </div>
            ) : null}
            {s.locations ? (
              <div>
                <b>Locations</b>
                {s.locations}
              </div>
            ) : null}
            {socials.length ? (
              <div>
                <b>Social</b>
                <div className="cz-social">
                  {socials.map(([k, href]) => (
                    <a key={k} href={href} target="_blank" rel="noopener noreferrer" aria-label={k}>
                      <Icon name={k} size={22} brand />
                    </a>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          <div style={{ display: 'flex', gap: 40, flexWrap: 'wrap', alignItems: 'center' }}>
            <nav className="cz-footer__nav" aria-label="Footer">
              <Link href="/">Home</Link>
              {nav.map((n) =>
                n.external ? (
                  <a key={n.href} href={n.href} target="_blank" rel="noopener noreferrer">
                    {n.label}
                  </a>
                ) : (
                  <Link key={n.href} href={n.href}>
                    {n.label}
                  </Link>
                ),
              )}
            </nav>
            <BackToTop />
          </div>
        </div>
        <div className="cz-footer__bottom">
          {showPrivacy ? <Link href="/privacy">Privacy Policy</Link> : <span />}
          <span>{s.copyright}</span>
        </div>
      </div>
    </footer>
  );
}
