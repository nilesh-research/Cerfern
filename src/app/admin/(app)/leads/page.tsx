import type { Metadata } from 'next';
import { InboxView } from '@/components/admin/InboxView';

export const metadata: Metadata = { title: 'Leads' };

export default function LeadsPage() {
  return <InboxView kind="leads" />;
}
