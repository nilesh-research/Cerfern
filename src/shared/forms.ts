import { z } from 'zod';
import { email, httpUrl, singleLine, text } from './primitives';

export const CV_MAX_BYTES_DEFAULT = 2 * 1024 * 1024;
export const CV_ALLOWED_MIME = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;
export const CV_ALLOWED_EXT = ['pdf', 'doc', 'docx'] as const;
export const IMAGE_ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;
/** Kept under Vercel's 4.5 MB request-body limit for serverless functions. */
export const IMAGE_MAX_BYTES = 4 * 1024 * 1024;

/** Preferred call times: Sri Lanka business hours 09:00–18:00 in 30-minute steps. */
export const CALL_TIMES: readonly string[] = (() => {
  const out: string[] = [];
  for (let h = 9; h <= 18; h++) {
    out.push(`${String(h).padStart(2, '0')}:00`);
    if (h < 18) out.push(`${String(h).padStart(2, '0')}:30`);
  }
  return out;
})();

const consent = z.literal(true, { error: 'Please agree to the privacy policy' });
const honeypot = z.string().max(0, { error: 'Invalid submission' }).default('');
const turnstile = z.string().max(4096).default('');

export const leadSubmission = z
  .strictObject({
    name: singleLine(120).pipe(z.string().min(2, { error: 'Enter your name' })),
    email,
    company: singleLine(160).default(''),
    need: singleLine(120).pipe(z.string().min(1, { error: 'Tell us what you need' })),
    preferredDate: z.union([z.literal(''), z.iso.date()]).default(''),
    preferredTime: z.union([z.literal(''), z.enum(CALL_TIMES as [string, ...string[]])]).default(''),
    project: text(4000).pipe(z.string().min(10, { error: 'Tell us a little more about what you are building' })),
    consent,
    website: honeypot,
    turnstileToken: turnstile,
  })
  .refine(
    (v) => {
      if (!v.preferredDate) return true;
      const d = new Date(`${v.preferredDate}T00:00:00Z`);
      const day = d.getUTCDay();
      return day !== 0 && day !== 6;
    },
    { error: 'Pick a weekday (Monday–Friday)', path: ['preferredDate'] },
  );
export type LeadSubmission = z.infer<typeof leadSubmission>;

/** Text fields of the job application (the CV arrives as a multipart file). */
export const applicationSubmission = z.strictObject({
  jobId: z.string().regex(/^[a-f0-9]{24}$/i, { error: 'Invalid job' }),
  name: singleLine(120).pipe(z.string().min(2, { error: 'Enter your full name' })),
  email,
  phone: singleLine(40)
    .refine((s) => s === '' || /^[+()\d\s-]{6,40}$/.test(s), { error: 'Enter a valid phone number' })
    .default(''),
  linkedin: z
    .union([z.literal(''), httpUrl])
    .refine((s) => s === '' || /^https?:\/\/([a-z]{2,3}\.)?linkedin\.com\//i.test(s), {
      error: 'Enter a linkedin.com profile URL',
    })
    .default(''),
  portfolio: z.union([z.literal(''), httpUrl]).default(''),
  message: text(4000).default(''),
  consent: z
    .union([z.literal(true), z.literal('true'), z.literal('on')], { error: 'Please agree to the recruitment privacy notice' })
    .transform(() => true as const),
  website: honeypot,
  turnstileToken: turnstile,
});
export type ApplicationSubmission = z.infer<typeof applicationSubmission>;
