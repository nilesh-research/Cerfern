'use client';

import { SetupNotice } from '@/components/SetupNotice';

export default function SiteError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="cz-phero" style={{ minHeight: '60vh' }}>
      <div className="cz-wrap">
        <h1 className="cz-h1">Something went wrong</h1>
        <p>Please try again in a moment.</p>
        <button
          type="button"
          className="cz-btn"
          style={{ marginTop: 30 }}
          onClick={() => {
            reset();
          }}
        >
          Try again
        </button>
        <SetupNotice />
      </div>
    </section>
  );
}
