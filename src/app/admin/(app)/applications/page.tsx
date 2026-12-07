import type { Metadata } from 'next';
import { InboxView } from '@/components/admin/InboxView';

export const metadata: Metadata = { title: 'Applications' };

export default function ApplicationsPage() {
  return <InboxView kind="applications" />;
}
