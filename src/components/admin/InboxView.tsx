'use client';

import { APPLICATION_STATUSES, LEAD_STATUSES, type PageMeta } from '@cerfern/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { usePathname, useRouter, useSearchParams } from '@/lib/navigation';
import { useCallback, useMemo, useState } from 'react';
import { ApiError, api, get, hardNavigate, send } from '@/lib/admin/api';
import { bulkInChunks, collectIds, fmtBytes, fmtDate, qk, useIsAdmin } from '@/lib/admin/hooks';
import { useTableState } from '@/lib/admin/table-state';
import { initials } from '@/lib/format';
import { Icon } from '@/lib/icons';
import { DataTable, type Row, type Selection } from './DataTable';
import { Badge, Dialog, EmptyState, ErrorState, PageHead, Skeleton, useConfirm, useToast } from './ui';

export type InboxKind = 'leads' | 'applications';
interface ListData {
  data: Row[];
  meta: PageMeta | null;
}
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function InboxView({ kind }: { kind: InboxKind }) {
  const isLead = kind === 'leads';
  const statuses: readonly string[] = isLead ? LEAD_STATUSES : APPLICATION_STATUSES;
  const filterKeys = useMemo(() => (isLead ? ['status', 'from', 'to'] : ['status', 'from', 'to', 'jobId']), [isLead]);
  const [state, update] = useTableState('-createdAt', filterKeys);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const isAdmin = useIsAdmin();
  const path = `/admin/${kind}`;

  const queryString = useMemo(() => {
    const p = new URLSearchParams({ page: String(state.page), limit: String(state.limit), sort: state.sort });
    if (state.q) p.set('q', state.q);
    for (const [k, v] of Object.entries(state.filters)) p.set(k, v);
    return p.toString();
  }, [state]);
  const list = useQuery({
    queryKey: ['list', path, queryString],
    queryFn: async ({ signal }): Promise<ListData> => api<Row[]>(`${path}?${queryString}`, { signal }),
    placeholderData: keepPreviousData,
  });
  const counts = useQuery({
    queryKey: ['list', path, 'counts'],
    queryFn: async ({ signal }) => (await get<Record<string, number>>(`${path}/counts`, signal)).data,
  });
  const jobs = useQuery({
    queryKey: ['all', 'jobs'],
    queryFn: async ({ signal }) => (await get<Row[]>('/admin/jobs/all', signal)).data,
    enabled: !isLead,
    staleTime: 60_000,
  });
  const allCount = Object.values(counts.data ?? {}).reduce((a, b) => a + b, 0);

  const openId = params.get('open');
  const setOpen = useCallback(
    (id: string | null) => {
      const next = new URLSearchParams(params.toString());
      if (id) next.set('open', id);
      else next.delete('open');
      const s = next.toString();
      router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    },
    [params, router, pathname],
  );

  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      {
        id: 'name',
        accessorKey: 'name',
        header: isLead ? 'Contact' : 'Candidate',
        meta: { className: 'dtable__title' },
        cell: ({ row: { original: r } }) => (
          <div className="cust-cell">
            <span className="cust-avatar" aria-hidden="true">
              {initials(str(r.name))}
            </span>
            <div>
              <strong>{str(r.name)}</strong>
              <span className="cust-cell__sub muted small">
                {isLead && str(r.company) ? `${str(r.company)} · ` : ''}
                {str(r.email)}
              </span>
            </div>
          </div>
        ),
      },
      isLead
        ? {
            id: 'need',
            header: 'Need',
            enableSorting: false,
            meta: { className: 'hide-sm' },
            cell: ({ row }) => str(row.original.need),
          }
        : {
            id: 'jobTitle',
            accessorKey: 'jobTitle',
            header: 'Role',
            meta: { className: 'hide-sm' },
            cell: ({ row }) => str(row.original.jobTitle),
          },
      isLead
        ? {
            id: 'call',
            header: 'Preferred call',
            enableSorting: false,
            meta: { className: 'hide-sm' },
            cell: ({ row }) => (
              <span className="muted">
                {[str(row.original.preferredDate), str(row.original.preferredTime)].filter(Boolean).join(' ') || '-'}
              </span>
            ),
          }
        : {
            id: 'cv',
            header: 'CV / links',
            enableSorting: false,
            meta: { className: 'hide-sm' },
            cell: ({ row }) => (
              <span className="muted">
                {str(row.original.cvName) ? (
                  <span className="badge badge-info">
                    <Icon name="file" size={12} /> CV
                  </span>
                ) : null}{' '}
                <span className="adm-clip" style={{ maxWidth: 200, display: 'inline-block', verticalAlign: 'middle' }}>
                  {str(row.original.linkedin) || str(row.original.portfolio)}
                </span>
              </span>
            ),
          },
      { id: 'status', accessorKey: 'status', header: 'Status', cell: ({ row }) => <Badge value={str(row.original.status)} /> },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: 'Received',
        meta: { className: 'dtable__num' },
        cell: ({ row }) => <span className="muted">{fmtDate(row.original.createdAt, true)}</span>,
      },
    ],
    [isLead],
  );

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['list', path] });
    void qc.invalidateQueries({ queryKey: qk.navCounts });
    void qc.invalidateQueries({ queryKey: qk.stats });
  };
  const runBulk = async (sel: Selection, clear: () => void, payload: Record<string, unknown>, msg: string, danger?: string) => {
    if (danger && !(await confirm(danger))) return;
    try {
      const ids = sel.allMatching ? await collectIds(path, new URLSearchParams(queryString)) : sel.ids;
      const n = await bulkInChunks(`${path}/bulk`, ids, payload);
      toast(`${msg} (${String(n)})`);
      clear();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Bulk action failed', { tone: 'error' });
    } finally {
      refresh();
    }
  };

  /** CSV export respects the active filters. A cheap authenticated call first lets an expired access token refresh. */
  const exportCsv = async () => {
    try {
      await get('/auth/me');
      const p = new URLSearchParams(queryString);
      p.delete('page');
      p.delete('limit');
      hardNavigate(`/api/v1${path}/export.csv?${p.toString()}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Export failed', { tone: 'error' });
    }
  };

  const filtered = Boolean(state.q) || Object.keys(state.filters).length > 0;
  return (
    <>
      <PageHead
        title={isLead ? 'Leads' : 'Applications'}
        icon={isLead ? 'inbox' : 'file'}
        desc={
          isLead
            ? 'Submissions from the contact form.'
            : 'Applications submitted through the Careers page. CVs are stored privately and open through short-lived links.'
        }
        actions={
          <button
            type="button"
            className="btn-secondary"
            disabled={!list.data?.meta?.total}
            onClick={() => {
              void exportCsv();
            }}
          >
            <Icon name="download" size={15} /> Export CSV
          </button>
        }
      />
      <div className="filters" style={{ marginBottom: 8 }}>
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
                {counts.data?.[s] ?? 0}
              </span>
            </button>
          ))}
        </div>
      </div>
      <DataTable<Row>
        label={isLead ? 'Leads' : 'Applications'}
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
          setOpen(r.id);
        }}
        storageKey={kind}
        searchPlaceholder={isLead ? 'Search name, email, company' : 'Search name, email, role'}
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
                style={{ width: 'auto' }}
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
                style={{ width: 'auto' }}
              />
            </label>
            {!isLead ? (
              <select
                className="btn-secondary btn-sm"
                aria-label="Filter by job"
                value={state.filters.jobId ?? ''}
                onChange={(e) => {
                  update({ filters: { ...state.filters, jobId: e.target.value } });
                }}
                style={{ width: 'auto', maxWidth: 220 }}
              >
                <option value="">All roles</option>
                {(jobs.data ?? []).map((j) => (
                  <option key={j.id} value={j.id}>
                    {str(j.title)}
                  </option>
                ))}
              </select>
            ) : null}
          </>
        }
        bulk={(sel, clear) => (
          <>
            <select
              className="btn-secondary btn-sm"
              aria-label="Set status"
              defaultValue=""
              style={{ width: 'auto' }}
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
            {isAdmin ? (
              <button
                type="button"
                className="btn-secondary btn-sm btn-danger"
                onClick={() => {
                  void runBulk(
                    sel,
                    clear,
                    { action: 'delete' },
                    'Deleted',
                    `Delete ${sel.allMatching ? `all ${String(sel.total)}` : String(sel.ids.length)} ${kind}? This permanently removes them${isLead ? '' : ' and their CVs'}.`,
                  );
                }}
              >
                <Icon name="trash" size={14} /> Delete
              </button>
            ) : null}
          </>
        )}
        card={(r) => (
          <button
            type="button"
            onClick={() => {
              setOpen(r.id);
            }}
            style={{ textAlign: 'left', width: '100%' }}
          >
            <strong>{str(r.name)}</strong>
            <span className="cust-cell__sub muted small" style={{ display: 'block' }}>
              {str(r.email)}
            </span>
            <span className="adm-card__meta">
              <Badge value={str(r.status)} />
              <span>{isLead ? str(r.need) : str(r.jobTitle)}</span>
              <span>{fmtDate(r.createdAt)}</span>
            </span>
          </button>
        )}
        empty={
          <EmptyState
            icon={isLead ? 'inbox' : 'file'}
            title={filtered ? 'No matches' : `No ${kind} yet`}
            text={
              filtered
                ? 'Try a different search or clear the filters.'
                : isLead
                  ? 'When someone submits the contact form it lands here.'
                  : 'Applications from job pages land here.'
            }
            action={
              filtered ? (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    update({ q: '', filters: {} });
                  }}
                >
                  Clear filters
                </button>
              ) : undefined
            }
          />
        }
      />
      {openId ? (
        <RecordDialog
          kind={kind}
          id={openId}
          onClose={() => {
            setOpen(null);
          }}
          onChanged={refresh}
        />
      ) : null}
    </>
  );
}

function Kv({ label: l, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="kv">
      <span>{l}</span>
      <span>{children}</span>
    </div>
  );
}
const safeExternal = (u: string) => (/^https?:\/\//i.test(u) ? u : null);

function RecordDialog({
  kind,
  id,
  onClose,
  onChanged,
}: {
  kind: InboxKind;
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const isLead = kind === 'leads';
  const path = `/admin/${kind}/${id}`;
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const isAdmin = useIsAdmin();
  const rec = useQuery({
    queryKey: qk.item(`/admin/${kind}`, id),
    queryFn: async ({ signal }) => (await get<Row>(path, signal)).data,
    staleTime: 0,
  });
  const [draft, setDraft] = useState<{ status: string; notes: string; employmentEndedAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const r = rec.data;
  const values = draft ?? {
    status: str(r?.status),
    notes: str(r?.notes),
    employmentEndedAt: str(r?.employmentEndedAt).slice(0, 10),
  };
  const statuses: readonly string[] = isLead ? LEAD_STATUSES : APPLICATION_STATUSES;

  const save = async () => {
    setBusy(true);
    try {
      const body: Record<string, string> = { status: values.status, notes: values.notes };
      if (!isLead && values.status === 'hired') body.employmentEndedAt = values.employmentEndedAt;
      const res = await api<Row>(path, { method: 'PATCH', body });
      qc.setQueryData(qk.item(`/admin/${kind}`, id), res.data);
      onChanged();
      toast('Updated');
      onClose();
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Update failed', { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!r || !(await confirm(`Delete this ${isLead ? 'lead' : 'application'} from ${str(r.name)}? This cannot be undone.`)))
      return;
    try {
      await send('DELETE', path);
      onChanged();
      toast('Deleted', { icon: 'trash' });
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Delete failed', { tone: 'error' });
    }
  };
  const openCv = async () => {
    // A blank tab is opened synchronously (popup blockers), then pointed at the 60-second signed URL.
    const w = window.open('', '_blank');
    if (w) w.opener = null;
    try {
      const { data } = await get<{ url: string }>(`/admin/applications/${id}/cv`);
      if (w) w.location.href = data.url;
      else window.location.assign(data.url);
    } catch (e) {
      w?.close();
      toast(e instanceof Error ? e.message : 'Could not open the CV', { tone: 'error' });
    }
  };

  return (
    <Dialog
      title={isLead ? 'Lead' : 'Application'}
      width={620}
      onClose={onClose}
      footer={
        r ? (
          <>
            {isAdmin ? (
              <button
                type="button"
                className="btn-plain btn-danger"
                style={{ marginRight: 'auto' }}
                onClick={() => {
                  void remove();
                }}
              >
                <Icon name="trash" size={14} /> Delete
              </button>
            ) : null}
            <button type="button" className="btn-secondary" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy || !draft}
              onClick={() => {
                void save();
              }}
            >
              {busy ? 'Saving…' : 'Save'}
            </button>
          </>
        ) : undefined
      }
    >
      {rec.isError ? (
        <ErrorState
          message={rec.error.message}
          onRetry={() => {
            void rec.refetch();
          }}
        />
      ) : !r ? (
        <div aria-busy="true" role="status" aria-label="Loading">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} h={16} style={{ marginBottom: 10 }} />
          ))}
        </div>
      ) : (
        <>
          <div className="cust-card">
            <span className="cust-avatar cust-avatar--lg" aria-hidden="true">
              {initials(str(r.name))}
            </span>
            <div>
              <strong>{str(r.name)}</strong>
              <span className="muted" style={{ display: 'block' }}>
                {str(r.email)}
              </span>
            </div>
            <div style={{ marginLeft: 'auto' }}>
              <Badge value={str(r.status)} />
            </div>
          </div>
          {isLead ? (
            <>
              {str(r.company) ? <Kv label="Company">{str(r.company)}</Kv> : null}
              <Kv label="Need">{str(r.need) || '-'}</Kv>
              <Kv label="Preferred call">{[str(r.preferredDate), str(r.preferredTime)].filter(Boolean).join(' at ') || '-'}</Kv>
            </>
          ) : (
            <>
              <Kv label="Role">{str(r.jobTitle)}</Kv>
              {str(r.phone) ? <Kv label="Phone">{str(r.phone)}</Kv> : null}
              {(['linkedin', 'portfolio'] as const).map((k) => {
                const u = safeExternal(str(r[k]));
                return u ? (
                  <Kv key={k} label={k === 'linkedin' ? 'LinkedIn' : 'Portfolio'}>
                    <a className="link" href={u} target="_blank" rel="noopener noreferrer nofollow">
                      {u}
                    </a>
                  </Kv>
                ) : null;
              })}
              {str(r.cvName) ? (
                <Kv label="CV">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      void openCv();
                    }}
                  >
                    <Icon name="download" size={14} /> {str(r.cvName)} ({fmtBytes(r.cvSize)})
                  </button>
                </Kv>
              ) : null}
              {str(r.retainUntil) ? <Kv label="Delete after">{fmtDate(r.retainUntil)}</Kv> : null}
            </>
          )}
          <Kv label="Received">{fmtDate(r.createdAt, true)}</Kv>
          <div className="subhead">{isLead ? 'Project' : 'Message'}</div>
          <div className="adm-msg">{str(isLead ? r.project : r.message) || <span className="muted">-</span>}</div>
          <div className="arow" style={{ marginTop: 16 }}>
            <div className="afield">
              <label htmlFor="rec-status">Status</label>
              <select
                id="rec-status"
                className="btn-secondary btn-sm"
                value={values.status}
                onChange={(e) => {
                  setDraft({ ...values, status: e.target.value });
                }}
              >
                {statuses.map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </div>
            <div className="afield">
              <span aria-hidden="true" style={{ display: 'block', height: 20 }} />
              <a
                className="btn-secondary"
                style={{ width: '100%', height: 32 }}
                href={`mailto:${str(r.email)}?subject=${encodeURIComponent(isLead ? 'Re: your enquiry' : `Re: your application - ${str(r.jobTitle)}`)}`}
              >
                <Icon name="mail" size={15} /> Reply by email
              </a>
            </div>
          </div>
          {!isLead && values.status === 'hired' ? (
            <div className="afield">
              <label htmlFor="rec-ended">Employment ended on (optional - the record is deleted 12 months after this date)</label>
              <input
                id="rec-ended"
                type="date"
                className="btn-secondary btn-sm"
                value={values.employmentEndedAt}
                onChange={(e) => {
                  setDraft({ ...values, employmentEndedAt: e.target.value });
                }}
              />
            </div>
          ) : null}
          <div className="afield">
            <label htmlFor="rec-notes">Internal notes</label>
            <textarea
              id="rec-notes"
              rows={3}
              maxLength={4000}
              value={values.notes}
              onChange={(e) => {
                setDraft({ ...values, notes: e.target.value });
              }}
            />
          </div>
        </>
      )}
    </Dialog>
  );
}
