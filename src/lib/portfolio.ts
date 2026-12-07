import type { ReviewSource } from '@cerfern/shared';

/** Link to a project's detail view on /portfolio (shareable, and works before JavaScript loads). */
export const projectHref = (id: string) => `/portfolio?project=${encodeURIComponent(id)}`;

/** "February 2023" from an ISO date, independent of the server's time zone. */
export function monthYear(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** "1 month ago" style label (en), relative to `now`. */
export function relativeDate(iso: string, now = new Date()): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  const days = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (days < 1) return 'today';
  if (days < 7) return rtf.format(-days, 'day');
  if (days < 30) return rtf.format(-Math.floor(days / 7), 'week');
  if (days < 365) return rtf.format(-Math.max(1, Math.floor(days / 30)), 'month');
  return rtf.format(-Math.floor(days / 365), 'year');
}

/** Emoji flag from an ISO 3166-1 alpha-2 code ("US" → 🇺🇸); empty for anything else. */
export function flagEmoji(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(0x1f1e6 + code.charCodeAt(0) - 65, 0x1f1e6 + code.charCodeAt(1) - 65);
}

const SOURCE_LABELS: Record<ReviewSource, string> = {
  direct: '',
  fiverr: 'Fiverr',
  upwork: 'Upwork',
  google: 'Google',
  clutch: 'Clutch',
  linkedin: 'LinkedIn',
  other: 'the original site',
};
export const sourceLabel = (s: ReviewSource): string => SOURCE_LABELS[s];

/** Deterministic, high-contrast background for initials avatars (white text passes WCAG AA on all of these). */
const AVATAR_BG = ['#8b1e1e', '#1e3a8a', '#14532d', '#4c1d95', '#7c2d12', '#0a0a0a', '#134e4a'];
export function avatarColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_BG[h % AVATAR_BG.length] ?? '#0a0a0a';
}

export interface RatingSummary {
  average: number;
  count: number;
  /** index 0 = 5 stars … index 4 = 1 star */
  distribution: number[];
}
export function summarise(ratings: number[]): RatingSummary {
  const distribution = [5, 4, 3, 2, 1].map((s) => ratings.filter((r) => r === s).length);
  const count = ratings.length;
  const average = count ? Math.round((ratings.reduce((a, b) => a + b, 0) / count) * 10) / 10 : 0;
  return { average, count, distribution };
}
