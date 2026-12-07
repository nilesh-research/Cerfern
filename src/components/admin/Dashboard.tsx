'use client';

import { QueryErrorResetBoundary, useSuspenseQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Component, Suspense, type ReactNode } from 'react';
import { get } from '@/lib/admin/api';
import { fmtDate, qk, useIsClient } from '@/lib/admin/hooks';
import { initials } from '@/lib/format';
import { Icon } from '@/lib/icons';
import type { Row } from './DataTable';
import { Badge, ErrorState, PageHead, Skeleton } from './ui';

interface Stats {
  kpis: {
    newLeads: number;
    leadsThisWeek: number;
    totalLeads: number;
    wonLeads: number;
    applications: number;
    newApplications: number;
    openJobs: number;
    totalJobs: number;
  };
  days: { date: string; leads: number; applications: number }[];
  pipeline: { status: string; count: number }[];
  content: { key: string; label: string; live: number }[];
}

const useStats = () =>
  useSuspenseQuery({
    queryKey: qk.stats,
    queryFn: async ({ signal }) => (await get<Stats>('/admin/dashboard/stats', signal)).data,
    staleTime: 60_000,
  });

class Boundary extends Component<{ children: ReactNode; onReset: () => void }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override render() {
    if (this.state.error) {
      return (
        <div className="panel">
          <ErrorState
            message={this.state.error.message}
            onRetry={() => {
              this.props.onReset();
              this.setState({ error: null });
            }}
          />
        </div>
      );
    }
    return this.props.children;
  }
}

/** Suspense that only suspends in the browser: admin data needs the user's cookies, so nothing is fetched during SSR. */
function Widget({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  const mounted = useIsClient();
  if (!mounted) return <>{fallback}</>;
  return (
    <QueryErrorResetBoundary>
      {({ reset }) => (
        <Boundary onReset={reset}>
          <Suspense fallback={fallback}>{children}</Suspense>
        </Boundary>
      )}
    </QueryErrorResetBoundary>
  );
}

const PanelSkeleton = ({ h = 180, label }: { h?: number; label: string }) => (
  <div className="panel" aria-busy="true" role="status" aria-label={label}>
    <Skeleton w={160} h={12} />
    <Skeleton h={h} r={10} style={{ marginTop: 14 }} />
  </div>
);

function Kpis() {
  const { data: s } = useStats();
  const k = s.kpis;
  const items: [string, number, string, string][] = [
    ['New leads', k.newLeads, `${String(k.leadsThisWeek)} this week`, '/admin/leads?status=new'],
    ['Total leads', k.totalLeads, `${String(k.wonLeads)} won`, '/admin/leads'],
    ['Applications', k.applications, `${String(k.newApplications)} new`, '/admin/applications'],
    ['Open jobs', k.openJobs, `${String(k.totalJobs)} total`, '/admin/jobs'],
  ];
  return (
    <div className="kpis">
      {items.map(([l, v, sub, href]) => (
        <Link key={l} className="kpi" href={href}>
          <div className="kpi__text">
            <span className="kpi__label">{l}</span>
            <div className="kpi__value">
              {v}
              <span className="delta delta--flat">{sub}</span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

function Activity() {
  const { data: s } = useStats();
  const totals = s.days.map((d) => d.leads + d.applications);
  const max = Math.max(1, ...totals);
  const sum = totals.reduce((a, b) => a + b, 0);
  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title" id="act-title">
          Enquiries &amp; applications - last 14 days
        </span>
        <span className="panel-count">{sum} total</span>
      </div>
      <div className="adm-bars" role="img" aria-labelledby="act-title" aria-describedby="act-desc">
        {s.days.map((d, i) => (
          <div key={d.date} title={`${fmtDate(d.date)}: ${String(d.leads)} leads, ${String(d.applications)} applications`}>
            <i style={{ height: `${String(Math.round(((totals[i] ?? 0) / max) * 100))}%` }} />
            <span>{Number(d.date.slice(8, 10))}</span>
          </div>
        ))}
      </div>
      <table className="adm-sr" id="act-desc">
        <caption>Daily submissions</caption>
        <thead>
          <tr>
            <th>Date</th>
            <th>Leads</th>
            <th>Applications</th>
          </tr>
        </thead>
        <tbody>
          {s.days.map((d) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td>{d.leads}</td>
              <td>{d.applications}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Pipeline() {
  const { data: s } = useStats();
  const max = Math.max(1, ...s.pipeline.map((p) => p.count));
  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Lead pipeline</span>
      </div>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {s.pipeline.map((p) => (
          <li key={p.status} className="adm-hbar">
            <Link className="link" href={`/admin/leads?status=${p.status}`}>
              {p.status.charAt(0).toUpperCase() + p.status.slice(1)}
            </Link>
            <b aria-hidden="true">
              <i style={{ width: `${String((p.count / max) * 100)}%` }} />
            </b>
            <span className="dtable__num">{p.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RecentLeads() {
  const { data } = useSuspenseQuery({
    queryKey: ['list', '/admin/leads', 'recent'],
    queryFn: async ({ signal }) => (await get<Row[]>('/admin/leads?limit=6&sort=-createdAt', signal)).data,
  });
  const s = (v: unknown) => (typeof v === 'string' ? v : '');
  return (
    <div className="panel flush">
      <div className="panel-header" style={{ padding: '14px 16px 10px' }}>
        <span className="panel-title">Recent leads</span>
        <Link className="btn-plain" href="/admin/leads">
          View all <Icon name="chevR" size={14} />
        </Link>
      </div>
      {data.length ? (
        <div className="table-scroll">
          <table className="dtable">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col" className="hide-sm">
                  Need
                </th>
                <th scope="col">Status</th>
                <th scope="col" className="dtable__num">
                  Received
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link href={`/admin/leads?open=${l.id}`} className="cust-cell">
                      <span className="cust-avatar" aria-hidden="true">
                        {initials(s(l.name))}
                      </span>
                      <div>
                        <strong>{s(l.name)}</strong>
                        <span className="cust-cell__sub muted small">{s(l.company) || s(l.email)}</span>
                      </div>
                    </Link>
                  </td>
                  <td className="hide-sm">{s(l.need)}</td>
                  <td>
                    <Badge value={s(l.status)} />
                  </td>
                  <td className="dtable__num muted">{fmtDate(l.createdAt, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty">
          <b>No leads yet</b>
          <p>Contact-form submissions will appear here.</p>
        </div>
      )}
    </div>
  );
}

function ContentCounts() {
  const { data: s } = useStats();
  return (
    <div className="panel">
      <div className="panel-header">
        <span className="panel-title">Website content</span>
        <Link className="btn-plain" href="/admin/pages/home">
          Edit pages
        </Link>
      </div>
      {s.content.map((c) => (
        <div className="kv" key={c.key}>
          <Link className="link" href={`/admin/${c.key}`}>
            {c.label}
          </Link>
          <span>{c.live} live</span>
        </div>
      ))}
      <div className="subhead">Quick links</div>
      <div className="adm-quick">
        <Link href="/admin/pages/home">
          <Icon name="layers" size={16} /> Home page
        </Link>
        <Link href="/admin/caseStudies?new=1">
          <Icon name="plus" size={16} /> Case study
        </Link>
        <Link href="/admin/testimonials?new=1">
          <Icon name="plus" size={16} /> Testimonial
        </Link>
        <Link href="/admin/settings">
          <Icon name="settings" size={16} /> Settings
        </Link>
      </div>
    </div>
  );
}

export function DashboardKpisSkeleton() {
  return (
    <div className="kpis" aria-busy="true" role="status" aria-label="Loading key figures">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="kpi">
          <div className="kpi__text">
            <Skeleton w={80} h={10} />
            <Skeleton w={60} h={22} style={{ marginTop: 8 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Dashboard() {
  return (
    <>
      <PageHead
        title="Dashboard"
        icon="home"
        desc="Welcome back. Here’s what’s happening on the website."
        actions={
          <>
            <a className="btn-secondary" href="/" target="_blank" rel="noopener noreferrer">
              <Icon name="ext" size={15} /> View site
            </a>
            <Link className="btn-primary" href="/admin/jobs?new=1">
              <Icon name="plus" size={15} /> New job
            </Link>
          </>
        }
      />
      <Widget fallback={<DashboardKpisSkeleton />}>
        <Kpis />
      </Widget>
      <div className="grid-2-1">
        <Widget fallback={<PanelSkeleton label="Loading activity chart" />}>
          <Activity />
        </Widget>
        <Widget fallback={<PanelSkeleton label="Loading pipeline" />}>
          <Pipeline />
        </Widget>
      </div>
      <div className="grid-2-1">
        <Widget fallback={<PanelSkeleton h={260} label="Loading recent leads" />}>
          <RecentLeads />
        </Widget>
        <Widget fallback={<PanelSkeleton h={220} label="Loading content summary" />}>
          <ContentCounts />
        </Widget>
      </div>
    </>
  );
}
