import type { Metadata } from 'next';
import { AdminOnly, InvoicesView } from '@/components/admin/invoices/InvoicesView';

export const metadata: Metadata = { title: 'Invoices & quotations' };

export default function InvoicesPage() {
  return (
    <AdminOnly>
      <InvoicesView />
    </AdminOnly>
  );
}
