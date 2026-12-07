import { Skeleton } from './ui';

/** Server-renderable route skeletons (used by loading.tsx) that mirror each view's real layout to avoid layout shift. */
export function HeadSkeleton({ actions = 1 }: { actions?: number }) {
  return (
    <div className="page-head" aria-hidden="true">
      <div className="page-head__row">
        <div className="page-head__titles">
          <Skeleton w={200} h={22} />
          <Skeleton w={320} h={12} style={{ marginTop: 8, display: 'block' }} />
        </div>
        <div className="page-actions">
          {Array.from({ length: actions }, (_, i) => (
            <Skeleton key={i} w={110} h={32} r={10} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function TablePageSkeleton({
  label,
  cols = 4,
  rows = 8,
  tabs = false,
}: {
  label: string;
  cols?: number;
  rows?: number;
  tabs?: boolean;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <HeadSkeleton />
      {tabs ? (
        <div className="filters" aria-hidden="true">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} w={70} h={24} r={8} />
          ))}
        </div>
      ) : null}
      <div className="filters" aria-hidden="true">
        <Skeleton w="40%" h={24} r={8} />
        <Skeleton w={90} h={24} r={8} style={{ marginLeft: 'auto' }} />
      </div>
      <div className="panel flush" aria-hidden="true">
        <div className="table-scroll">
          <table className="dtable">
            <thead>
              <tr>
                {Array.from({ length: cols }, (_, i) => (
                  <th key={i}>
                    <Skeleton w={i === 0 ? 120 : 70} h={10} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rows }, (_, r) => (
                <tr key={r}>
                  {Array.from({ length: cols }, (_, c) => (
                    <td key={c}>
                      <Skeleton w={c === 0 ? '70%' : '45%'} h={12} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="pager">
          <Skeleton w={140} h={12} />
          <Skeleton w={220} h={28} r={8} />
        </div>
      </div>
    </div>
  );
}

export function FormPageSkeleton({ label, panels = 3, tabs = false }: { label: string; panels?: number; tabs?: boolean }) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <HeadSkeleton />
      {tabs ? (
        <div className="filters" aria-hidden="true">
          <Skeleton w={320} h={28} r={10} />
        </div>
      ) : null}
      <div className="stack" aria-hidden="true">
        {Array.from({ length: panels }, (_, i) => (
          <div className="panel" key={i}>
            <Skeleton w={140} h={12} />
            {Array.from({ length: 3 }, (__, j) => (
              <div key={j} style={{ marginTop: 14 }}>
                <Skeleton w={110} h={10} />
                <Skeleton h={32} style={{ marginTop: 6, display: 'block' }} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading dashboard">
      <HeadSkeleton actions={2} />
      <div className="kpis" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="kpi">
            <div className="kpi__text">
              <Skeleton w={80} h={10} />
              <Skeleton w={60} h={22} style={{ marginTop: 8, display: 'block' }} />
            </div>
          </div>
        ))}
      </div>
      <div className="grid-2-1" aria-hidden="true">
        <div className="panel">
          <Skeleton w={200} h={12} />
          <Skeleton h={150} r={10} style={{ marginTop: 14, display: 'block' }} />
        </div>
        <div className="panel">
          <Skeleton w={120} h={12} />
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} h={10} style={{ marginTop: 14, display: 'block' }} />
          ))}
        </div>
      </div>
      <div className="grid-2-1" aria-hidden="true">
        <div className="panel">
          <Skeleton w={120} h={12} />
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} h={28} style={{ marginTop: 10, display: 'block' }} />
          ))}
        </div>
        <div className="panel">
          <Skeleton w={140} h={12} />
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} h={14} style={{ marginTop: 12, display: 'block' }} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function MediaPageSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading media library">
      <HeadSkeleton actions={0} />
      <div className="panel" aria-hidden="true">
        <Skeleton w={160} h={12} />
        <Skeleton h={32} style={{ marginTop: 12, display: 'block' }} />
      </div>
      <div className="panel" aria-hidden="true">
        <div className="adm-media-grid">
          {Array.from({ length: 12 }, (_, i) => (
            <Skeleton key={i} h={160} r={12} />
          ))}
        </div>
      </div>
    </div>
  );
}
