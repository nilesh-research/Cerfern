import type { Metadata } from 'next';
import { ToolsView } from '@/components/admin/SystemViews';

export const metadata: Metadata = { title: 'Backup & data requests' };

export default function Page() {
  return <ToolsView />;
}
