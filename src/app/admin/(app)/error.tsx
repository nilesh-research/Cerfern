'use client';

import { ErrorState, PageHead } from '@/components/admin/ui';

export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <PageHead title="Something went wrong" icon="help" />
      <div className="panel">
        <ErrorState message={error.digest ? `Reference: ${error.digest}` : 'An unexpected error occurred.'} onRetry={reset} />
      </div>
    </>
  );
}
