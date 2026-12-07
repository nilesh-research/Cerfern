import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AdminProviders } from '@/components/admin/Providers';
import { Shell } from '@/components/admin/Shell';

const SESSION_COOKIES = ['__Host-cf_rt', 'cf_rt', '__Host-cf_at', 'cf_at'];

export default async function AdminAppLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  // Defence in depth with proxy.ts. Authorisation itself is enforced by the API on every request.
  if (!SESSION_COOKIES.some((c) => jar.has(c))) redirect('/admin/login');
  return (
    <AdminProviders>
      <Shell
        initialCollapsed={jar.get('cf_admin_sb')?.value === '1'}
        initialTheme={jar.get('cf_admin_theme')?.value === 'dark' ? 'dark' : 'light'}
      >
        {children}
      </Shell>
    </AdminProviders>
  );
}
