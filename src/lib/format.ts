import type { SiteSettings } from '@cerfern/shared';

/** Replace {privacyEmail} / {email} / {siteName} tokens from settings (port of the prototype's tpl()). */
export function tpl(text: string, s: Pick<SiteSettings, 'email' | 'privacyEmail' | 'siteName'>): string {
  return text.replace(/\{(privacyEmail|email|siteName)\}/g, (_m, k: 'privacyEmail' | 'email' | 'siteName') => s[k]);
}
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}
export function paragraphs(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}
/** Only allow http(s) and site-relative links when rendering admin-entered URLs. */
export function safeHref(href: string): string | undefined {
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  try {
    const u = new URL(href);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}
export const isExternal = (href: string) => /^https?:\/\//.test(href);
