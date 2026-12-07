import 'server-only';
import { z } from 'zod';
import { withPlatformDefaults } from '@/server/config/platform';

/** Settings the Next.js side reads. Defaults (site URL, derived secrets) come from the hosting platform, see platform.ts. */
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** Canonical public URL of the site, e.g. https://cerfern.com (defaults to the Vercel production domain). */
  SITE_URL: z.url().default('http://localhost:3000'),
  REVALIDATE_SECRET: z.string({ error: 'Set APP_SECRET (32+ random characters) or REVALIDATE_SECRET' }).min(32),
  /** Optional: force a single canonical host (301 from any other host). */
  CANONICAL_HOST: z.string().default(''),
  MEDIA_HOSTS: z.string().default(''),
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().default(''),
});

let cached: z.infer<typeof schema> | undefined;
/** Validated lazily so a missing setting fails the request that needs it, not `next build`. */
export function webEnv(): z.infer<typeof schema> {
  if (cached) return cached;
  const parsed = schema.safeParse(withPlatformDefaults(process.env));
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid web environment configuration:\n${lines}`);
  }
  cached = parsed.data;
  return cached;
}
