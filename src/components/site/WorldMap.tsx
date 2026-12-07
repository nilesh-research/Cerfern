import { WORLD_MAP } from '@/lib/world-map-data';
import type { Office } from '@/lib/types';

/** Server-rendered dotted world map with office pins positioned from latitude/longitude. */
export function WorldMap({ offices }: { offices: Office[] }) {
  const { w: W, h: H, k: K, latMax, d } = WORLD_MAP;
  const pos = (o: Office) => [(((o.lon + 180) * K) / W) * 100, (((latMax - o.lat) * K) / H) * 100] as const;
  return (
    <div className="cz-world">
      <svg
        viewBox={`0 0 ${String(W)} ${String(H)}`}
        width="100%"
        role="img"
        aria-label={`World map showing ${offices.map((o) => o.name).join(', ') || 'our offices'}`}
      >
        <path d={d} stroke="#d9d9d2" strokeWidth="5.2" strokeLinecap="round" fill="none" />
        {offices.map((o) => {
          const [x, y] = pos(o);
          return (
            <g key={o.id} transform={`translate(${String((x * W) / 100)} ${String((y * H) / 100)})`}>
              <circle r="30" fill="var(--cz-accent)" opacity=".25" className="cz-pulse" />
              <circle r="11" fill="#0a0a0a" stroke="var(--cz-accent)" strokeWidth="5" />
            </g>
          );
        })}
      </svg>
      {offices.map((o) => {
        const [x, y] = pos(o);
        return (
          <span key={o.id} className="cz-world__pin" style={{ left: `${x.toFixed(2)}%`, top: `${y.toFixed(2)}%` }}>
            <span className="cz-world__flag" aria-hidden="true">
              {o.flag}
            </span>
            <span>
              <b>{o.name}</b>
              <small>{o.note}</small>
            </span>
          </span>
        );
      })}
    </div>
  );
}
