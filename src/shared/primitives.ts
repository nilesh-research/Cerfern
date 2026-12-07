import { z } from 'zod';

/** Plain text: trimmed, control characters removed (except newline/tab), bounded length. */
export const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    // eslint-disable-next-line no-control-regex -- stripping control characters is the point of this transform
    .transform((s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ''));
export const requiredText = (max: number, label = 'This field') =>
  text(max).pipe(z.string().min(1, { error: `${label} is required` }));
export const markdown = (max = 20000) => text(max);

/** Single-line text that may be used in email headers: no CR/LF allowed (header-injection safe). */
export const singleLine = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((s) => !/[\r\n]/.test(s), { error: 'Line breaks are not allowed here' });

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email({ error: 'Enter a valid email address' }))
  .refine((s) => !/[\r\n]/.test(s), { error: 'Enter a valid email address' });

const HTTP_URL = /^https?:\/\/[^\s/$.?#][^\s]*$/i;

/** Absolute http(s) URL only. Blocks javascript:, data:, vbscript: and friends. */
export const httpUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((s) => HTTP_URL.test(s), { error: 'Enter a full web address starting with https://' })
  .refine(
    (s) => {
      try {
        const u = new URL(s);
        return u.protocol === 'http:' || u.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { error: 'Enter a valid web address' },
  );

/** Optional URL: empty string allowed (means "not set"). */
export const optionalUrl = z.union([z.literal(''), httpUrl]).default('');

/** Site-internal path like "/contact" (no protocol, no "//" host smuggling). */
export const internalPath = z
  .string()
  .trim()
  .max(512)
  .refine((s) => /^\/(?!\/)[A-Za-z0-9\-._~!$&'()*+,;=:@%/?]*$/.test(s), { error: 'Use a path that starts with /' });

/** Link target that is either an internal path or an http(s) URL. */
export const linkTarget = z.union([internalPath, httpUrl]);

/**
 * Media URL stored in content: either a local asset path (/placeholders/..., /brand/...)
 * or an absolute https URL. The API additionally enforces a host allowlist (MEDIA_ALLOWED_HOSTS).
 */
export const mediaUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((s) => /^\/(placeholders|brand|media)\/[A-Za-z0-9._\-/]+$/.test(s) || /^https:\/\/[^\s]+$/i.test(s), {
    error: 'Pick an image from the media library or upload one',
  });

export const image = z
  .object({
    url: mediaUrl,
    alt: text(250),
    decorative: z.boolean().default(false),
  })
  .strict()
  .refine((v) => v.decorative || v.alt.length > 0, {
    error: 'Add alt text describing the image (or mark it decorative)',
    path: ['alt'],
  });
export type ImageRef = z.infer<typeof image>;
export const optionalImage = image.nullable().default(null);

export const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, { error: 'Use a 6-digit hex colour like #ffea00' });

export const objectId = z.string().regex(/^[a-f0-9]{24}$/i, { error: 'Invalid id' });

export const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: 'Use lowercase letters, numbers and dashes' });

export const isoDate = z.iso.date();
export const order = z.coerce.number().int().min(0).max(100000);

export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

/** Escape a user string for safe use inside a MongoDB $regex. */
export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Pick black or white text for a given background colour (port of the prototype's textOn()). */
export function textOn(bg: string): '#0a0a0a' | '#ffffff' {
  const m = /^#?([0-9a-f]{6})$/i.exec(bg);
  if (!m?.[1]) return '#0a0a0a';
  const n = parseInt(m[1], 16);
  const r = n >> 16;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#0a0a0a' : '#ffffff';
}

/** Prevent CSV formula injection: prefix cells starting with = + - @ (and tab / CR) with a quote. */
export function csvCell(value: unknown): string {
  let s: string;
  if (value === null || value === undefined) s = '';
  else if (value instanceof Date) s = value.toISOString();
  else if (typeof value === 'object') s = JSON.stringify(value);
  else if (typeof value === 'string') s = value;
  else if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') s = value.toString();
  else s = '';
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}
