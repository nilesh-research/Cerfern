'use client';

import { SetupNotice } from '@/components/SetupNotice';

/** Last-resort error page (the site layout itself failed, e.g. the database is unreachable). Self-contained styles. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#0a0a0a',
          color: '#f5f5f0',
          fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
          padding: 24,
        }}
      >
        <main style={{ maxWidth: 680 }}>
          <h1 style={{ fontSize: 28, margin: '0 0 8px' }}>This page couldn’t load</h1>
          <p style={{ margin: 0 }}>A server error occurred. Please try again in a moment.</p>
          <button
            type="button"
            onClick={() => {
              reset();
            }}
            style={{
              marginTop: 20,
              padding: '10px 18px',
              borderRadius: 8,
              border: 0,
              background: '#ffea00',
              color: '#0a0a0a',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
          <SetupNotice />
          {error.digest ? (
            <p style={{ marginTop: 28, fontSize: 12, opacity: 0.6, fontFamily: 'monospace' }}>Error {error.digest}</p>
          ) : null}
        </main>
      </body>
    </html>
  );
}
