'use client';

import Script from 'next/script';
import { useState, useSyncExternalStore } from 'react';

const KEY = 'cf-analytics-consent';
type Choice = 'granted' | 'denied' | null;

function readChoice(): Choice {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}
const noop = () => () => undefined;

/**
 * Privacy-friendly analytics, loaded only after explicit consent. Nothing is requested before the visitor chooses;
 * the choice is kept in this browser only. Renders nothing unless both a script URL and a domain are configured.
 */
export function Analytics({
  src,
  domain,
  nonce,
  privacyHref,
}: {
  src: string;
  domain: string;
  nonce?: string;
  privacyHref: string | null;
}) {
  const stored = useSyncExternalStore(noop, readChoice, () => null);
  const [choice, setChoice] = useState<Choice>(null);
  const current = choice ?? stored;
  const hydrated = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  if (!src || !domain || !hydrated) return null;

  const decide = (c: 'granted' | 'denied') => {
    try {
      window.localStorage.setItem(KEY, c);
    } catch {
      /* storage blocked: the choice still applies for this page view */
    }
    setChoice(c);
  };

  if (current === 'granted') return <Script src={src} data-domain={domain} strategy="afterInteractive" nonce={nonce} />;
  if (current === 'denied') return null;
  return (
    <section className="cz-cookie" aria-label="Analytics preferences">
      <p>
        We’d like to count visits with privacy-friendly analytics (no cookies, no personal data).{' '}
        {privacyHref ? (
          <a className="cz-link" href={privacyHref}>
            Privacy policy
          </a>
        ) : null}
      </p>
      <div className="cz-cookie__actions">
        <button
          type="button"
          className="cz-btn cz-btn--ghost"
          onClick={() => {
            decide('denied');
          }}
        >
          No thanks
        </button>
        <button
          type="button"
          className="cz-btn"
          onClick={() => {
            decide('granted');
          }}
        >
          Allow
        </button>
      </div>
    </section>
  );
}
