import type { Metadata } from 'next';
import { LoginForm } from '@/components/admin/AuthForms';
import { safeNext } from '@/lib/admin/safe-next';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const next = (await searchParams).next;
  return <LoginForm next={safeNext(typeof next === 'string' ? next : null)} />;
}
