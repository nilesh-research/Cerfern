import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/server/config/env';
import { safeEqual } from '@/server/lib/crypto';
import { logger } from '@/server/lib/logger';
import { runMaintenance } from '@/server/jobs/maintenance';
import { runRetention } from '@/server/jobs/retention';
import { processOutbox } from '@/server/modules/mail/mail.service';
import { ensureReady } from '@/server/setup';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/**
 * Scheduled jobs, triggered by Vercel Cron (vercel.json). Vercel signs each call with
 * `Authorization: Bearer <CRON_SECRET>`; without CRON_SECRET configured the routes are disabled.
 *  - daily:     recruitment-data retention purge + email outbox retry (works on the Hobby plan)
 *  - outbox:    email outbox retry only (schedule it every few minutes on Pro if you want faster retries)
 *  - retention: retention purge only
 */
const JOBS: Record<string, () => Promise<unknown>> = {
  daily: runMaintenance,
  async outbox() {
    return { sent: await processOutbox(100) };
  },
  async retention() {
    return runRetention();
  },
};

export async function GET(req: NextRequest, ctx: RouteContext<'/api/cron/[job]'>) {
  const { job } = await ctx.params;
  const secret = env().CRON_SECRET;
  const auth = req.headers.get('authorization') ?? '';
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    await ensureReady();
    const run = JOBS[job];
    if (!run) return NextResponse.json({ error: 'unknown job' }, { status: 404 });
    const result = await run();
    logger.info({ job, result }, 'cron job finished');
    return NextResponse.json({ ok: true, job, result });
  } catch (err) {
    logger.error({ err, job }, 'cron job failed');
    return NextResponse.json({ ok: false, job }, { status: 500 });
  }
}
