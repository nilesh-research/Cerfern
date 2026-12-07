import { NextResponse } from 'next/server';
import { checkSetup } from '@/server/diagnostics';

export const dynamic = 'force-dynamic';

/** What stops the site from working, if anything: missing settings or an unreachable database (see diagnostics.ts). */
export async function GET() {
  const status = await checkSetup();
  return NextResponse.json(status, {
    status: status.ok ? 200 : 503,
    headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}
