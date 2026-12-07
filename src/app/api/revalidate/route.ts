import { createHmac, timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { webEnv } from '@/env';

const body = z.strictObject({
  tags: z
    .array(z.string().regex(/^[a-z]+(:[a-z]+)?$/))
    .min(1)
    .max(30),
  ts: z.number().int(),
});

/** Signed on-demand revalidation called by the API after content changes (HMAC-SHA256 + 5-minute replay window). */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > 4096) return NextResponse.json({ error: 'too large' }, { status: 413 });
  const sig = req.headers.get('x-cerfern-signature') ?? '';
  const expected = createHmac('sha256', webEnv().REVALIDATE_SECRET).update(raw).digest('hex');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  const parsed = body.safeParse(JSON.parse(raw) as unknown);
  if (!parsed.success) return NextResponse.json({ error: 'invalid body' }, { status: 400 });
  if (Math.abs(Date.now() - parsed.data.ts) > 5 * 60_000) return NextResponse.json({ error: 'stale' }, { status: 401 });
  for (const tag of parsed.data.tags) revalidateTag(tag, { expire: 0 });
  return NextResponse.json({ revalidated: parsed.data.tags });
}
