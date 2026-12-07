import Link from 'next/link';
import { PageHead } from '@/components/admin/ui';

export default function AdminNotFound() {
  return (
    <>
      <PageHead title="Not found" icon="help" />
      <div className="panel empty">
        <b>This section doesn’t exist</b>
        <p>Check the address, or pick a section from the menu.</p>
        <div className="cta">
          <Link className="btn-secondary" href="/admin">
            Go to the dashboard
          </Link>
        </div>
      </div>
    </>
  );
}
