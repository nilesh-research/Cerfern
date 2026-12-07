import { env } from '../config/env';
import { AppError } from './errors';

function allowedHosts(): Set<string> {
  const base = env().MEDIA_PUBLIC_BASE_URL;
  const own = base.startsWith('/') ? [] : [new URL(base).host];
  return new Set([...own, ...env().MEDIA_ALLOWED_HOSTS]);
}

/** A media URL is allowed if it is a local asset path or lives on an allow-listed host. */
export function isAllowedMediaUrl(url: string): boolean {
  if (url === '') return true;
  if (url.startsWith('/')) return /^\/(placeholders|brand|media)\//.test(url);
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && allowedHosts().has(u.host);
  } catch {
    return false;
  }
}

const MEDIA_KEYS = new Set(['url', 'logo', 'favicon', 'ogImage', 'defaultOgImage']);

/** Walk validated content and reject image URLs from hosts that are not allow-listed. */
export function assertMediaAllowed(value: unknown, path: string[] = []): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => {
      assertMediaAllowed(v, [...path, String(i)]);
    });
    return;
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const isImage = typeof obj.url === 'string' && 'alt' in obj;
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string' && MEDIA_KEYS.has(k) && (isImage || k !== 'url') && !isAllowedMediaUrl(v)) {
        throw new AppError('VALIDATION_FAILED', 'Images must come from the media library', {
          [[...path, k].join('.')]: 'Upload this image to the media library first',
        });
      }
      assertMediaAllowed(v, [...path, k]);
    }
  }
}
