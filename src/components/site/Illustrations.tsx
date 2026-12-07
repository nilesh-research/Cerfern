import { Icon } from '@/lib/icons';

const L = 'var(--cz-accent)';

export function HeroArt() {
  const code: [number, number, string][] = [
    [0, 140, L],
    [24, 220, '#3a3a3a'],
    [24, 160, '#5a5a5a'],
    [48, 260, '#3a3a3a'],
    [48, 120, L],
    [24, 190, '#5a5a5a'],
    [0, 90, '#3a3a3a'],
    [0, 200, L],
    [24, 240, '#3a3a3a'],
    [24, 150, '#5a5a5a'],
  ];
  return (
    <div className="cz-art cz-art--hero">
      <svg
        viewBox="0 0 1400 720"
        preserveAspectRatio="xMidYMid slice"
        width="100%"
        height="100%"
        role="img"
        aria-label="Illustration of a team building software"
      >
        <rect width="1400" height="720" fill="#0a0a0a" />
        <circle cx="1180" cy="120" r="260" fill={L} opacity=".12" />
        <circle cx="160" cy="680" r="220" fill={L} opacity=".08" />
        <g transform="translate(60 70)">
          <rect width="560" height="560" rx="28" fill="#161616" stroke="#2a2a2a" />
          <circle cx="34" cy="34" r="7" fill="#ff5f57" />
          <circle cx="58" cy="34" r="7" fill="#febc2e" />
          <circle cx="82" cy="34" r="7" fill="#28c840" />
          {code.map(([x, w, c], i) => (
            <rect key={i} x={70 + x} y={130 + i * 30} width={w} height="12" rx="6" fill={c} />
          ))}
          <rect x="70" y="460" width="190" height="56" rx="14" fill={L} />
          <text x="165" y="495" textAnchor="middle" fontFamily="var(--cz-head)" fontWeight="700" fontSize="20" fill="#0a0a0a">
            git push
          </text>
        </g>
        <g transform="translate(680 90)">
          <rect width="640" height="250" rx="28" fill="#fff" />
          <text x="36" y="58" fontFamily="var(--cz-head)" fontWeight="700" fontSize="24" fill="#0a0a0a">
            Sprint velocity
          </text>
          {[70, 110, 90, 150, 130, 180, 170, 210].map((h, i) => (
            <rect key={i} x={40 + i * 72} y={220 - h} width="44" height={h} rx="10" fill={i === 7 ? L : '#e8e8e2'} />
          ))}
        </g>
        <g transform="translate(680 370)">
          <rect width="310" height="260" rx="28" fill={L} />
          <text x="32" y="70" fontFamily="var(--cz-head)" fontWeight="800" fontSize="64" fill="#0a0a0a">
            98%
          </text>
          <text x="34" y="110" fontFamily="var(--cz-head)" fontWeight="600" fontSize="20" fill="#0a0a0a">
            tests passing
          </text>
          <path
            d="M34 200l40-30 40 20 50-50 50 26 60-46"
            fill="none"
            stroke="#0a0a0a"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
        <g transform="translate(1010 370)">
          <rect width="310" height="260" rx="28" fill="#fff" />
          {[0, 1, 2, 3].map((i) => (
            <circle
              key={i}
              cx={70 + i * 58}
              cy="90"
              r="34"
              fill={['#e8e8e2', '#0a0a0a', '#fff3a3', '#cfcfc8'][i]}
              stroke="#fff"
              strokeWidth="6"
            />
          ))}
          <text x="36" y="180" fontFamily="var(--cz-head)" fontWeight="700" fontSize="22" fill="#0a0a0a">
            Your team,
          </text>
          <text x="36" y="212" fontFamily="var(--cz-head)" fontWeight="700" fontSize="22" fill="#6b6b6b">
            ready to ship.
          </text>
        </g>
      </svg>
    </div>
  );
}

function ring(cx: number, cy: number, r: number, n: number, off = 0): [number, number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + off;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

export function TeamArt({ kind }: { kind: 'augment' | 'dedicated' }) {
  const dedicated = kind === 'dedicated';
  const pts = ring(200, 170, 130, dedicated ? 6 : 5, dedicated ? 0.3 : 0.5);
  return (
    <svg
      viewBox="0 0 400 340"
      width="100%"
      role="img"
      aria-label={
        dedicated ? 'Illustration: a dedicated team around your company' : 'Illustration: specialists joining your team'
      }
    >
      <circle cx="200" cy="170" r="74" fill="#fff" stroke={L} strokeWidth="4" />
      <circle cx="200" cy="170" r="104" fill="none" stroke="#e6e6e0" strokeWidth="2" strokeDasharray="6 8" />
      <text x="200" y="166" textAnchor="middle" fontFamily="var(--cz-head)" fontWeight="700" fontSize="18" fill="#0a0a0a">
        Your
      </text>
      <text x="200" y="190" textAnchor="middle" fontFamily="var(--cz-head)" fontWeight="600" fontSize="14" fill="#6b6b6b">
        {dedicated ? 'company' : 'team'}
      </text>
      {pts.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r="26"
          fill={dedicated || i === 1 ? L : ['#0a0a0a', '#e8e8e2', '#cfcfc8', '#fff3a3'][i % 4]}
          stroke="#fff"
          strokeWidth="5"
        />
      ))}
    </svg>
  );
}

export function JourneyArt() {
  const steps: [number, number, number, string][] = [
    [60, 372, 1, '1 expert'],
    [230, 300, 3, 'Small squad'],
    [430, 170, 5, 'Product team'],
    [570, 80, 7, 'Dedicated team'],
  ];
  return (
    <svg viewBox="0 0 640 420" width="100%" role="img" aria-label="Illustration: growing from one expert to a dedicated team">
      <path
        d="M10 380C150 380 210 300 300 250S470 120 630 40"
        fill="none"
        stroke="#fff6b3"
        strokeWidth="22"
        strokeLinecap="round"
      />
      {steps.map(([x, y, n, label]) => (
        <g key={label}>
          {Array.from({ length: n }, (_, i) => (
            <circle
              key={i}
              cx={x + (i - (n - 1) / 2) * 22}
              cy={y - 12}
              r="18"
              fill={i === Math.floor(n / 2) ? L : ['#0a0a0a', '#cfcfc8', '#e8e8e2'][i % 3]}
              stroke="#fff"
              strokeWidth="4"
            />
          ))}
          <text x={x} y={y + 34} textAnchor="middle" fontFamily="var(--cz-head)" fontWeight="700" fontSize="15" fill="#0a0a0a">
            {label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function PanelArt({ icon = 'code', label }: { icon?: string; label?: string }) {
  return (
    <div className="cz-art cz-art--panel" role="img" aria-label={label ?? 'Illustration'}>
      <span className="cz-art__icon">
        <Icon name={icon} size={64} />
      </span>
      {label ? <b>{label}</b> : null}
    </div>
  );
}
