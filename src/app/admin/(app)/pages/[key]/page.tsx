import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageEditor } from '@/components/admin/PageEditors';
import { PAGE_TABS } from '@/lib/admin/page-fields';

type EditableKey = 'home' | 'services' | 'portfolio' | 'culture' | 'careers' | 'contact';
const isEditable = (k: string): k is EditableKey => PAGE_TABS.some(([key]) => key === k);

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const { key } = await params;
  const label = PAGE_TABS.find(([k]) => k === key)?.[1];
  return { title: label ? `${label} page` : 'Pages' };
}

export default async function PageEditorPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!isEditable(key)) notFound();
  return <PageEditor key={key} pageKey={key} />;
}
