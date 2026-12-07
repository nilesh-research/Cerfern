import { ImageResponse } from 'next/og';
import type { NextRequest } from 'next/server';

/** Dynamic Open Graph image used when a page has no custom OG image. */
export function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('title') ?? 'Cerfern';
  const title = raw.replace(/[^\p{L}\p{N}\s.,:;!?'’&()\--|]/gu, '').slice(0, 90) || 'Cerfern';
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: '#0a0a0a',
        padding: 72,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ width: 56, height: 56, borderRadius: 14, background: '#ffea00' }} />
        <div style={{ color: '#fff', fontSize: 40, fontWeight: 800, letterSpacing: -1 }}>CERFERN</div>
      </div>
      <div style={{ color: '#fff', fontSize: 68, fontWeight: 800, lineHeight: 1.08, letterSpacing: -2, maxWidth: 1000 }}>
        {title}
      </div>
      <div style={{ display: 'flex', height: 14, width: 220, borderRadius: 8, background: '#ffea00' }} />
    </div>,
    { width: 1200, height: 630, headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=604800, immutable' } },
  );
}
