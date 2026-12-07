import type { Metadata } from 'next';
import { PrivacyEditor } from '@/components/admin/PageEditors';

export const metadata: Metadata = { title: 'Privacy policy' };

export default function Page() {
  return <PrivacyEditor />;
}
