'use client';

import { usePathname } from '@/lib/navigation';
import { useEffect } from 'react';

/** Reveal-on-scroll for `.cz-reveal` elements (no-op when reduced motion is requested). */
export function RevealObserver() {
  const pathname = usePathname();
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('.cz-reveal:not(.in)'));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (en.isIntersecting) {
            en.target.classList.add('in');
            io.unobserve(en.target);
          }
        }
      },
      { rootMargin: '0px 0px -60px 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => {
      io.disconnect();
    };
  }, [pathname]);
  return null;
}
