import type { Metadata } from 'next';
import { ResetForm } from '@/components/admin/AuthForms';

// The reset token arrives in the query string, so this page never sends a Referer anywhere.
export const metadata: Metadata = { title: 'Reset password', referrer: 'no-referrer' };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const t = (await searchParams).token;
  const token = typeof t === 'string' && /^[A-Za-z0-9_-]{32,256}$/.test(t) ? t : '';
  return <ResetForm token={token} />;
}
