import { isResourceKey, RESOURCES } from '@cerfern/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ResourceView } from '@/components/admin/ResourceView';

export async function generateMetadata({ params }: { params: Promise<{ resource: string }> }): Promise<Metadata> {
  const { resource } = await params;
  return { title: isResourceKey(resource) ? RESOURCES[resource].label : 'Not found' };
}

export default async function ResourcePage({ params }: { params: Promise<{ resource: string }> }) {
  const { resource } = await params;
  if (!isResourceKey(resource)) notFound();
  return <ResourceView key={resource} rk={resource} />;
}
