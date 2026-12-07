'use client';

import Script from 'next/script';
import { useEffect, useId, useRef } from 'react';

interface TurnstileApi {
  render: (
    el: HTMLElement,
    opts: { sitekey: string; callback: (t: string) => void; 'expired-callback': () => void; theme?: string },
  ) => string;
  reset: (id?: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/** Cloudflare Turnstile widget (verified server-side). Renders nothing when no site key is configured (development). */
export function Turnstile({ siteKey, onToken, resetKey }: { siteKey: string; onToken: (t: string) => void; resetKey: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const widget = useRef<string | undefined>(undefined);
  const id = useId();
  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    const tryRender = () => {
      if (cancelled || !ref.current) return;
      if (!window.turnstile) {
        setTimeout(tryRender, 200);
        return;
      }
      if (widget.current === undefined) {
        widget.current = window.turnstile.render(ref.current, {
          sitekey: siteKey,
          callback: onToken,
          'expired-callback': () => {
            onToken('');
          },
          theme: 'light',
        });
      } else window.turnstile.reset(widget.current);
    };
    tryRender();
    return () => {
      cancelled = true;
    };
  }, [siteKey, onToken, resetKey]);
  if (!siteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" />
      <div ref={ref} id={id} />
    </>
  );
}
