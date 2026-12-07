'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from '@/lib/navigation';
import { useEffect, useState } from 'react';
import { Icon } from '@/lib/icons';

export interface NavItem {
  label: string;
  href: string;
  external: boolean;
}

/** Sticky nav that narrows on scroll (desktop with a fine pointer only), plus an accessible mobile menu. */
export function Header({
  nav,
  cta,
  logo,
  siteName,
}: {
  nav: NavItem[];
  cta: { label: string; href: string };
  logo: string;
  siteName: string;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1181px) and (hover: hover) and (pointer: fine)');
    const update = () => {
      setScrolled(mq.matches && window.scrollY > 40);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    mq.addEventListener('change', update);
    return () => {
      window.removeEventListener('scroll', update);
      mq.removeEventListener('change', update);
    };
  }, []);
  // Close the mobile menu on navigation (adjusted during render rather than in an effect).
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  const isOn = (href: string) => href !== '/' && (pathname === href || pathname.startsWith(`${href}/`));
  const links = nav.map((n) =>
    n.external ? (
      <a key={n.href} href={n.href} target="_blank" rel="noopener noreferrer">
        {n.label}
      </a>
    ) : (
      <Link key={n.href} href={n.href} className={isOn(n.href) ? 'on' : ''} aria-current={isOn(n.href) ? 'page' : undefined}>
        {n.label}
      </Link>
    ),
  );
  const ctaEl = cta.href.startsWith('/') ? (
    <Link className="cz-btn" href={cta.href}>
      {cta.label}
    </Link>
  ) : (
    <a className="cz-btn" href={cta.href}>
      {cta.label}
    </a>
  );

  return (
    <header className={`cz-nav ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="cz-nav__bar">
        <Link href="/" className="cz-logo" aria-label={`${siteName} home`}>
          <Image src={logo} alt={siteName} width={155} height={28} priority unoptimized={logo.endsWith('.svg')} />
        </Link>
        <nav className="cz-nav__links" aria-label="Main">
          {links}
        </nav>
        {ctaEl}
        <button
          className="cz-burger"
          type="button"
          aria-expanded={open}
          aria-controls="mnav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => {
            setOpen((v) => !v);
          }}
        >
          <Icon name={open ? 'x' : 'menu'} size={24} />
        </button>
      </div>
      <nav id="mnav" className={`cz-mnav ${open ? 'open' : ''}`} aria-label="Mobile" hidden={!open}>
        {links}
        {ctaEl}
      </nav>
    </header>
  );
}
