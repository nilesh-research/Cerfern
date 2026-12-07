import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { InvoiceEditor } from '@/components/admin/invoices/InvoiceEditor';
import { AdminOnly } from '@/components/admin/invoices/InvoicesView';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: id === 'new' ? 'New document' : 'Invoice' };
}

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id !== 'new' && !/^[a-f0-9]{24}$/.test(id)) notFound();
  return (
    <AdminOnly>
      <InvoiceEditor key={id} id={id} />
    </AdminOnly>
  );
}
