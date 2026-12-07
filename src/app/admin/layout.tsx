import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { inter } from '@/lib/fonts';
import '@/styles/admin.css';
import '@/styles/admin-extra.css';

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s · Cerfern admin' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  referrer: 'same-origin',
  icons: { icon: [{ url: '/brand/favicon-32.png' }], apple: [{ url: '/brand/apple-touch-icon.png' }] },
};
export const viewport: Viewport = { themeColor: '#0a0a0a', width: 'device-width', initialScale: 1 };

/** Separate root layout: the admin never loads site CSS and vice versa. Theme comes from a cookie to avoid a flash. */
export default async function AdminRootLayout({ children }: { children: ReactNode }) {
  const theme = (await cookies()).get('cf_admin_theme')?.value === 'dark' ? 'dark' : 'light';
  return (
    <html lang="en" data-theme={theme} className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
