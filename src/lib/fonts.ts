import localFont from 'next/font/local';

/** Self-hosted fonts (no third-party font CDN). Satoshi: see docs/DECISIONS.md. */
export const jakarta = localFont({
  src: [
    { path: '../fonts/plus-jakarta-sans-latin-500-normal.woff2', weight: '500' },
    { path: '../fonts/plus-jakarta-sans-latin-600-normal.woff2', weight: '600' },
    { path: '../fonts/plus-jakarta-sans-latin-700-normal.woff2', weight: '700' },
    { path: '../fonts/plus-jakarta-sans-latin-800-normal.woff2', weight: '800' },
  ],
  variable: '--font-jakarta',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});

export const inter = localFont({
  src: [{ path: '../fonts/inter-latin-wght.woff2', weight: '100 900' }],
  variable: '--font-inter',
  display: 'swap',
  fallback: ['ui-sans-serif', 'system-ui', 'sans-serif'],
});
