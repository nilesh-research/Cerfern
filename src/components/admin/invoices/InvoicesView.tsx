'use client';

import {
  DOC_STATUSES,
  INVOICE_STATUSES,
  QUOTATION_STATUSES,
  fmtAmount,
  type DocStatus,
  type InvoiceSummary,
  type InvoiceSummaryStats,
  type InvoiceTotalsByCurrency,
  type PageMeta,
} from '@cerfern/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import { api, get } from '@/lib/admin/api';
import { bulkInChunks, collectIds, fmtDate, useIsClient, useMe } from '@/lib/admin/hooks';
import { useTableState } from '@/lib/admin/table-state';
import { Icon } from '@/lib/icons';
import { DataTable, type Row, type Selection } from '../DataTable';
import { Badge, EmptyState, PageHead, Skeleton, useConfirm, useToast } from '../ui';

const PATH = '/admin/invoices';
const FILTERS = ['kind', 'status', 'from', 'to'] as const;
type InvoiceRow = InvoiceSummary & Row;
const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const amount = (r: { total: number; currency: string }) =>
  `${r.currency ? `${r.currency} ` : ''}${fmtAmount(r.total, { label: r.currency, word: '', minor: '', decimals: 2, system: 'international' })}`;

export function StatusBadge({ r }: { r: Pick<InvoiceSummary, 'status' | 'overdue'> }) {
  return <Badge value={r.overdue ? 'overdue' : r.status} />;
}

/** Admin-only screens show a clear message to editors (the API refuses them anyway). */
export function AdminOnly({ children }: { children: React.ReactNode }) {
  const me = useMe().data;
  const hydrated = useIsClient();
  if (!hydrated || !me) return <Skeleton h={200} r={16} />;
  if (me.role !== 'admin')
    return (
      <>
        <PageHead title="Invoices & quotations" icon="receipt" />
        <div className="panel">
          <EmptyState
            icon="lock"
            title="Admins only"
            text="Invoices and quotations contain prices and bank details, so only admins can open them."
          />
        </div>
      </>
    );
  return <>{children}</>;
}

function Totals({ title, rows, hint, href }: { title: string; rows: InvoiceTotalsByCurrency[]; hint: string; href: string }) {
  const first = rows[0];
  const count = rows.reduce((a, r) => a + r.count, 0);
  return (
    <Link className="kpi" href={href}>
      <div className="kpi__text">
        <span className="kpi__label">{title}</span>
        <div className="kpi__value">
          <span className="inv-amount">{first ? amount(first) : '-'}</span>
          <span className="delta delta--flat">
            {count} {hint}
            {rows.length > 1 ? ` · +${String(rows.length - 1)} currencies` : ''}
          </span>
        </div>
      </div>
    </Link>
  );
}

export function InvoicesView() {
  const [state, update] = useTableState('-issueDate', FILTERS);
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const kind = state.filters.kind === 'invoice' || state.filters.kind === 'quotation' ? state.filters.kind : '';
  const statuses: readonly DocStatus[] =
    kind === 'invoice' ? INVOICE_STATUSES : kind === 'quotation' ? QUOTATION_STATUSES : DOC_STATUSES;

  const queryString = useMemo(() => {
    const p = new URLSearchParams({ page: String(state.page), limit: String(state.limit), sort: state.sort });
    if (state.q) p.set('q', state.q);
    for (const [k, v] of Object.entries(state.filters)) p.set(k, v);
    return p.toString();
  }, [state]);
  const list = useQuery({
    queryKey: ['list', PATH, queryString],
    queryFn: async ({ signal }): Promise<{ data: InvoiceRow[]; meta: PageMeta | null }> =>
      api<InvoiceRow[]>(`${PATH}?${queryString}`, { signal }),
    placeholderData: keepPreviousData,
  });
  const stats = useQuery({
    queryKey: ['list', PATH, 'stats', kind],
    queryFn: async ({ signal }) => (await get<InvoiceSummaryStats>(`${PATH}/stats${kind ? `?kind=${kind}` : ''}`, signal)).data,
  });
  const allCount = Object.values(stats.data?.byStatus ?? {}).reduce((a, b) => a + b, 0);

  const columns = useMemo<ColumnDef<InvoiceRow>[]>(
    () => [
      {
        id: 'number',
        accessorKey: 'number',
        header: 'Number',
        meta: { className: 'dtable__title' },
        cell: ({ row: { original: r } }) => (
          <div>
            <strong>{r.number}</strong>
            <span className="cust-cell__sub muted small">{r.kind === 'invoice' ? 'Invoice' : 'Quotation'}</span>
          </div>
        ),
      },
      {
        id: 'clientName',
        accessorKey: 'clientName',
        header: 'Client',
        cell: ({ row }) => row.original.clientName || <span className="muted">-</span>,
      },
      {
        id: 'issueDate',
        accessorKey: 'issueDate',
        header: 'Date',
        meta: { className: 'hide-sm' },
        cell: ({ row }) => <span className="muted">{fmtDate(row.original.issueDate)}</span>,
      },
      {
        id: 'dueDate',
        header: 'Due / valid until',
        enableSorting: false,
        meta: { className: 'hide-sm' },
        cell: ({ row }) => <span className="muted">{row.original.dueDate ? fmtDate(row.original.dueDate) : '-'}</span>,
      },
      { id: 'status', accessorKey: 'status', header: 'Status', cell: ({ row }) => <StatusBadge r={row.original} /> },
      {
        id: 'total',
        accessorKey: 'total',
        header: 'Total',
        meta: { className: 'dtable__num' },
        cell: ({ row }) => <span className="inv-amount">{amount(row.original)}</span>,
      },
    ],
    [],
  );

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['list', PATH] });
  };
  const runBulk = async (sel: Selection, clear: () => void, payload: Record<string, unknown>, msg: string, danger?: string) => {
    if (danger && !(await confirm(danger))) return;
    try {
      const ids = sel.allMatching ? await collectIds(PATH, new URLSearchParams(queryString)) : sel.ids;
      const n = await bulkInChunks(`${PATH}/bulk`, ids, payload);
      toast(`${msg} (${String(n)})`);
      clear();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Bulk action failed', { tone: 'error' });
    } finally {
      refresh();
    }
  };

  return (
    <>
      <PageHead
        title="Invoices & quotations"
        icon="receipt"
        desc="Create, send and track invoices and quotations. Download them as PDF or Word."
        actions={
          <>
            <Link className="btn-secondary" href="/admin/invoices/new?kind=quotation">
              <Icon name="plus" size={15} /> New quotation
            </Link>
            <Link className="btn-primary" href="/admin/invoices/new?kind=invoice">
              <Icon name="plus" size={15} /> New invoice
            </Link>
          </>
        }
      />
      {stats.data ? (
        <div className="kpis">
          <Totals
            title="Outstanding"
            rows={stats.data.outstanding}
            hint="unpaid invoices"
            href="/admin/invoices?kind=invoice&status=sent"
          />
          <Totals
            title="Paid this year"
            rows={stats.data.paidThisYear}
            hint="paid invoices"
            href="/admin/invoices?kind=invoice&status=paid"
          />
          <Totals
            title="Open quotations"
            rows={stats.data.openQuotes}
            hint="awaiting an answer"
            href="/admin/invoices?kind=quotation&status=sent"
          />
          <Link className="kpi" href="/admin/invoices?status=draft">
            <div className="kpi__text">
              <span className="kpi__label">Drafts</span>
              <div className="kpi__value">
                {stats.data.byStatus.draft ?? 0}
                <span className="delta delta--flat">not sent yet</span>
              </div>
            </div>
          </Link>
        </div>
      ) : (
        <div className="kpis" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} h={68} r={14} />
          ))}
        </div>
      )}
      <div className="filters" style={{ marginBottom: 8 }}>
        <div className="segment" role="group" aria-label="Type">
          {(
            [
              ['', 'All'],
              ['invoice', 'Invoices'],
              ['quotation', 'Quotations'],
            ] as const
          ).map(([k, l]) => (
            <button
              key={l}
              type="button"
              className={`chip ${kind === k ? 'on' : ''}`}
              aria-pressed={kind === k}
              onClick={() => {
                update({ filters: { ...state.filters, kind: k, status: '' } });
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="filter-tabs" role="group" aria-label="Status">
          <button
            type="button"
            className={`chip ${state.filters.status ? '' : 'on'}`}
            aria-pressed={!state.filters.status}
            onClick={() => {
              update({ filters: { ...state.filters, status: '' } });
            }}
          >
            All{' '}
            <span className="muted" style={{ marginLeft: 4 }}>
              {allCount}
            </span>
          </button>
          {statuses.map((s) => (
            <button
              key={s}
              type="button"
              className={`chip ${state.filters.status === s ? 'on' : ''}`}
              aria-pressed={state.filters.status === s}
              onClick={() => {
                update({ filters: { ...state.filters, status: s } });
              }}
            >
              {label(s)}{' '}
              <span className="muted" style={{ marginLeft: 4 }}>
                {stats.data?.byStatus[s] ?? 0}
              </span>
            </button>
          ))}
        </div>
      </div>
      <DataTable<InvoiceRow>
        label="Invoices and quotations"
        columns={columns}
        rows={list.data?.data}
        meta={list.data?.meta}
        state={state}
        onState={update}
        fetching={list.isFetching}
        error={list.error}
        onRetry={() => {
          void list.refetch();
        }}
        onRowClick={(r) => {
          router.push(`/admin/invoices/${r.id}`);
        }}
        storageKey="invoices"
        searchPlaceholder="Search number or client"
        selectable
        toolbar={
          <>
            <label className="muted small" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              From{' '}
              <input
                type="date"
                className="btn-secondary btn-sm"
                value={state.filters.from ?? ''}
                max={state.filters.to}
                onChange={(e) => {
                  update({ filters: { ...state.filters, from: e.target.value } });
                }}
              />
            </label>
            <label className="muted small" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              To{' '}
              <input
                type="date"
                className="btn-secondary btn-sm"
                value={state.filters.to ?? ''}
                min={state.filters.from}
                onChange={(e) => {
                  update({ filters: { ...state.filters, to: e.target.value } });
                }}
              />
            </label>
          </>
        }
        bulk={(sel, clear) => (
          <>
            <select
              className="btn-secondary btn-sm"
              aria-label="Set status"
              defaultValue=""
              onChange={(e) => {
                const v = e.target.value;
                e.target.value = '';
                if (v) void runBulk(sel, clear, { action: 'setStatus', status: v }, `Marked ${v}`);
              }}
            >
              <option value="" disabled>
                Set status…
              </option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn-secondary btn-sm btn-danger"
              onClick={() => {
                void runBulk(
                  sel,
                  clear,
                  { action: 'delete' },
                  'Deleted',
                  `Delete ${sel.allMatching ? `all ${String(sel.total)}` : String(sel.ids.length)} documents? This cannot be undone.`,
                );
              }}
            >
              <Icon name="trash" size={14} /> Delete
            </button>
          </>
        )}
        card={(r) => (
          <Link href={`/admin/invoices/${r.id}`} style={{ display: 'block' }}>
            <strong>{r.number}</strong> <StatusBadge r={r} />
            <span className="cust-cell__sub muted small" style={{ display: 'block' }}>
              {r.clientName || 'No client'} · {fmtDate(r.issueDate)}
            </span>
            <span className="inv-amount">{amount(r)}</span>
          </Link>
        )}
        empty={
          <EmptyState
            icon="receipt"
            title={state.q || Object.keys(state.filters).length ? 'Nothing matches' : 'No invoices or quotations yet'}
            text={
              state.q || Object.keys(state.filters).length
                ? 'Try another search or clear the filters.'
                : 'Start a quotation for a new client, or an invoice for finished work.'
            }
            action={
              <Link className="btn-primary" href="/admin/invoices/new?kind=quotation">
                <Icon name="plus" size={15} /> New quotation
              </Link>
            }
          />
        }
      />
    </>
  );
}
