import { NextResponse, type NextRequest } from 'next/server';

interface RedirectRule {
  from: string;
  to: string;
  permanent: boolean;
}
const SESSION_COOKIES = ['__Host-cf_rt', 'cf_rt', '__Host-cf_at', 'cf_at'];
const PUBLIC_ADMIN = ['/admin/login', '/admin/reset-password'];
let redirectCache: { at: number; rules: RedirectRule[] } | undefined;

/** Admin-managed redirects, read from this deployment's own public API (CDN-cached) and kept for a minute. */
async function redirects(origin: string): Promise<RedirectRule[]> {
  if (redirectCache && Date.now() - redirectCache.at < 60_000) return redirectCache.rules;
  try {
    const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
    const res = await fetch(`${origin}/api/v1/public/site`, {
      signal: AbortSignal.timeout(2000),
      headers: bypass ? { 'x-vercel-protection-bypass': bypass } : {},
    });
    const json = (await res.json()) as { data?: { redirects?: RedirectRule[] } };
    redirectCache = { at: Date.now(), rules: json.data?.redirects ?? [] };
  } catch {
    redirectCache = { at: Date.now(), rules: redirectCache?.rules ?? [] };
  }
  return redirectCache.rules;
}

function csp(nonce: string): string {
  const dev = process.env.NODE_ENV !== 'production';
  const media = (process.env.MEDIA_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean)
    .map((h) => (h.includes('://') ? new URL(h).origin : `https://${h}`))
    .join(' ');
  const analytics = process.env.NEXT_PUBLIC_ANALYTICS_SRC ? new URL(process.env.NEXT_PUBLIC_ANALYTICS_SRC).origin : '';
  return [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${dev ? " 'unsafe-eval'" : ''}`,
    // React style attributes require 'unsafe-inline' for styles (scripts stay nonce-only).
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob: ${media}`.trim(),
    `font-src 'self'`,
    `connect-src 'self' https://challenges.cloudflare.com ${analytics}${dev ? ' ws:' : ''}`.trim(),
    `frame-src https://challenges.cloudflare.com`,
    `frame-ancestors 'none'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `manifest-src 'self'`,
    ...(dev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

export async function proxy(req: NextRequest): Promise<NextResponse> {
  const url = req.nextUrl;
  const canonical = process.env.CANONICAL_HOST;
  if (canonical && req.headers.get('host') !== canonical) {
    const to = new URL(url.pathname + url.search, `https://${canonical}`);
    return NextResponse.redirect(to, 301);
  }
  if (!url.pathname.startsWith('/admin')) {
    const rule = (await redirects(url.origin)).find((r) => r.from === url.pathname);
    if (rule) return NextResponse.redirect(new URL(rule.to, req.url), rule.permanent ? 301 : 302);
  }

  // Cheap UX gate only: without any session cookie, go straight to sign-in. Real authorisation is enforced by the API.
  if (
    url.pathname.startsWith('/admin') &&
    !PUBLIC_ADMIN.some((p) => url.pathname === p) &&
    !SESSION_COOKIES.some((c) => req.cookies.has(c))
  ) {
    const to = new URL('/admin/login', req.url);
    if (url.pathname !== '/admin') to.searchParams.set('next', url.pathname + url.search);
    return NextResponse.redirect(to, 307);
  }

  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64');
  const policy = csp(nonce);
  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', policy);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set('Content-Security-Policy', policy);
  if (url.pathname.startsWith('/admin')) {
    res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.headers.set('Cache-Control', 'no-store');
  }
  return res;
}

export const config = {
  matcher: [
    {
      source:
        '/((?!api/|media/|_next/static|_next/image|brand/|placeholders/|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest).*)',
    },
  ],
};
