'use client';

import { JOB_STATUSES, RESOURCES, type ColumnDef as ResColumn, type PageMeta, type ResourceKey } from '@cerfern/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { usePathname, useRouter, useSearchParams } from '@/lib/navigation';
import { useCallback, useMemo, useState } from 'react';
import { api, send } from '@/lib/admin/api';
import { bulkInChunks, collectIds, fmtDate, useIsAdmin } from '@/lib/admin/hooks';
import { useTableState } from '@/lib/admin/table-state';
import { asText } from '@/lib/admin/form';
import { initials } from '@/lib/format';
import { Icon } from '@/lib/icons';
import { DataTable, type Row, type Selection } from './DataTable';
import { ReorderList } from './ReorderList';
import { ResourceForm } from './ResourceForm';
import { Badge, EmptyState, PageHead, useConfirm, useToast } from './ui';

interface ListData {
  data: Row[];
  meta: PageMeta | null;
}

function cellValue(c: ResColumn, r: Row) {
  const v = r[c.key];
  switch (c.kind) {
    case 'badge':
      return Array.isArray(v) ? (
        <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
          {(v as string[]).map((x) => (
            <Badge key={x} value={x} />
          ))}
        </span>
      ) : typeof v === 'string' && v ? (
        <Badge value={v} />
      ) : (
        <span className="muted">-</span>
      );
    case 'bool':
      return v ? <span className="badge badge-success">Yes</span> : <span className="badge badge-neutral">No</span>;
    case 'date':
      return <span className="muted">{fmtDate(v)}</span>;
    case 'count':
      return <span className="dtable__num">{Array.isArray(v) ? v.length : typeof v === 'number' ? v : 0}</span>;
    case 'clip':
      return <span className="adm-clip muted">{typeof v === 'string' ? v : ''}</span>;
    default:
      return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  }
}

export function ResourceView({ rk }: { rk: ResourceKey }) {
  const def = RESOURCES[rk];
  const filterKeys = useMemo(() => [...def.filters.map((f) => f.param), ...(def.hasActive ? ['active'] : [])], [def]);
  const [state, update] = useTableState(def.defaultSort, filterKeys);
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const isAdmin = useIsAdmin();
  const [reorder, setReorder] = useState(false);

  const listPath = `/admin/${rk}`;
  const queryString = useMemo(() => {
    const p = new URLSearchParams({ page: String(state.page), limit: String(state.limit), sort: state.sort });
    if (state.q) p.set('q', state.q);
    for (const [k, v] of Object.entries(state.filters)) p.set(k, v);
    return p.toString();
  }, [state]);
  const listKey = useMemo(() => ['list', listPath, queryString] as const, [listPath, queryString]);
  const list = useQuery({
    queryKey: listKey,
    queryFn: async ({ signal }): Promise<ListData> => api<Row[]>(`${listPath}?${queryString}`, { signal }),
    placeholderData: keepPreviousData,
  });

  // Dialog state lives in the URL (?open=<id> / ?new=1) so search results and links can deep-link to an item.
  const openId = params.get('open');
  const isNew = params.get('new') === '1';
  const setDialog = useCallback(
    (open: string | null, creating = false) => {
      const next = new URLSearchParams(params.toString());
      next.delete('open');
      next.delete('new');
      if (open) next.set('open', open);
      if (creating) next.set('new', '1');
      const s = next.toString();
      router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    },
    [params, router, pathname],
  );

  /** Optimistic visibility toggle: flip in cache first, roll back on failure. */
  const toggleActive = useCallback(
    async (row: Row) => {
      const prev = qc.getQueryData<ListData>(listKey);
      qc.setQueryData<ListData>(listKey, (old) =>
        old ? { ...old, data: old.data.map((r) => (r.id === row.id ? { ...r, active: !r.active } : r)) } : old,
      );
      try {
        await send('POST', `${listPath}/bulk`, { ids: [row.id], action: 'setActive', active: !row.active });
        toast(row.active ? 'Hidden from the site' : 'Visible on the site');
      } catch (e) {
        qc.setQueryData(listKey, prev);
        toast(e instanceof Error ? e.message : 'Update failed', { tone: 'error' });
      } finally {
        void qc.invalidateQueries({ queryKey: ['list', listPath] });
      }
    },
    [qc, listKey, listPath, toast],
  );

  const columns = useMemo<ColumnDef<Row>[]>(() => {
    const cols: ColumnDef<Row>[] = [];
    if (def.thumbField) {
      const tf = def.thumbField;
      cols.push({
        id: '_thumb',
        header: 'Image',
        enableSorting: false,
        cell: ({ row }) => {
          const raw = row.original[tf];
          // Gallery fields (arrays) use their first image as the thumbnail.
          const img = (Array.isArray(raw) ? raw[0] : raw) as { url?: string } | null | undefined;
          const title = row.original[def.titleField];
          return img?.url ? (
            <img className={`adm-thumb ${rk === 'clients' ? 'adm-thumb--contain' : ''}`} src={img.url} alt="" loading="lazy" />
          ) : (
            <span className="cust-avatar" aria-hidden="true">
              {initials(typeof title === 'string' ? title : '')}
            </span>
          );
        },
      });
    }
    for (const c of def.columns) {
      if (c.key === 'active') continue;
      const title = c.key === def.titleField;
      cols.push({
        id: c.key,
        accessorKey: c.key,
        header: c.label,
        enableSorting: Boolean(c.sortable),
        meta: {
          className: [c.hideOnMobile ? 'hide-sm' : '', title ? 'dtable__title' : '', c.kind === 'count' ? 'dtable__num' : '']
            .join(' ')
            .trim(),
        },
        cell: ({ row }) => (title ? <strong>{asText(row.original[c.key])}</strong> : cellValue(c, row.original)),
      });
    }
    if (def.hasActive) {
      cols.push({
        id: 'active',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <button
            type="button"
            className={`badge ${row.original.active ? 'badge-success' : 'badge-neutral'}`}
            aria-label={`${row.original.active ? 'Live' : 'Hidden'} - click to ${row.original.active ? 'hide' : 'show'}`}
            onClick={(e) => {
              e.stopPropagation();
              void toggleActive(row.original);
            }}
          >
            {row.original.active ? 'Live' : 'Hidden'}
          </button>
        ),
      });
    }
    cols.push({
      id: '_actions',
      header: () => <span className="adm-sr">Actions</span>,
      enableSorting: false,
      enableHiding: false,
      meta: { className: 'dtable__num' },
      cell: ({ row }) => (
        <span className="adm-actions">
          <button
            type="button"
            className="iconbtn"
            aria-label={`Edit ${asText(row.original[def.titleField]) || def.single}`}
            onClick={(e) => {
              e.stopPropagation();
              setDialog(row.original.id);
            }}
          >
            <Icon name="edit" size={16} />
          </button>
        </span>
      ),
    });
    return cols;
  }, [def, rk, toggleActive, setDialog]);

  const resolveIds = async (sel: Selection) =>
    sel.allMatching ? collectIds(listPath, new URLSearchParams(queryString)) : sel.ids;
  const runBulk = async (sel: Selection, clear: () => void, payload: Record<string, unknown>, msg: string, danger?: string) => {
    if (danger && !(await confirm(danger))) return;
    try {
      const ids = await resolveIds(sel);
      const n = await bulkInChunks(`${listPath}/bulk`, ids, payload);
      toast(`${msg} (${String(n)})`);
      clear();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Bulk action failed', { tone: 'error' });
    } finally {
      void qc.invalidateQueries({ queryKey: ['list', listPath] });
    }
  };

  const total = list.data?.meta?.total ?? 0;
  const filtered = Boolean(state.q) || Object.keys(state.filters).length > 0;

  return (
    <>
      <PageHead
        title={def.label}
        icon={def.icon}
        desc={`${String(total)} ${total === 1 ? 'item' : 'items'}${def.hasActive ? ' · hide items without deleting them' : ''}${def.orderable ? ' · use Reorder to change the order on the site' : ''}.`}
        actions={
          <>
            {def.orderable ? (
              <button
                type="button"
                className={reorder ? 'btn-primary' : 'btn-secondary'}
                aria-pressed={reorder}
                onClick={() => {
                  setReorder((r) => !r);
                }}
              >
                <Icon name="drag" size={15} /> {reorder ? 'Done reordering' : 'Reorder'}
              </button>
            ) : null}
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setDialog(null, true);
              }}
            >
              <Icon name="plus" size={15} /> Add {def.single}
            </button>
          </>
        }
      />
      {reorder ? (
        <ReorderList rk={rk} />
      ) : (
        <DataTable<Row>
          label={def.label}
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
            setDialog(r.id);
          }}
          storageKey={rk}
          searchPlaceholder={`Search ${def.label.toLowerCase()}`}
          selectable
          toolbar={
            def.filters.length || def.hasActive ? (
              <>
                {def.filters.map((f) => (
                  <select
                    key={f.param}
                    className="btn-secondary btn-sm"
                    aria-label={`Filter by ${f.label.toLowerCase()}`}
                    value={state.filters[f.param] ?? ''}
                    onChange={(e) => {
                      update({ filters: { ...state.filters, [f.param]: e.target.value } });
                    }}
                    style={{ width: 'auto' }}
                  >
                    <option value="">All {f.label.toLowerCase()}s</option>
                    {f.options.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                ))}
                {def.hasActive ? (
                  <div className="filter-tabs segment" role="group" aria-label="Visibility">
                    {(
                      [
                        ['', 'All'],
                        ['true', 'Live'],
                        ['false', 'Hidden'],
                      ] as const
                    ).map(([v, l]) => (
                      <button
                        key={l}
                        type="button"
                        className={`chip ${(state.filters.active ?? '') === v ? 'on' : ''}`}
                        aria-pressed={(state.filters.active ?? '') === v}
                        onClick={() => {
                          update({ filters: { ...state.filters, active: v } });
                        }}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                ) : null}
              </>
            ) : null
          }
          bulk={(sel, clear) => (
            <>
              {def.hasActive ? (
                <>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      void runBulk(sel, clear, { action: 'setActive', active: true }, 'Shown on site');
                    }}
                  >
                    <Icon name="eye" size={14} /> Show
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      void runBulk(sel, clear, { action: 'setActive', active: false }, 'Hidden from site');
                    }}
                  >
                    <Icon name="eyeOff" size={14} /> Hide
                  </button>
                </>
              ) : null}
              {rk === 'jobs' ? (
                <select
                  aria-label="Set job status"
                  className="btn-secondary btn-sm"
                  defaultValue=""
                  style={{ width: 'auto' }}
                  onChange={(e) => {
                    const v = e.target.value;
                    e.target.value = '';
                    if (v) void runBulk(sel, clear, { action: 'setStatus', status: v }, `Status set to ${v}`);
                  }}
                >
                  <option value="" disabled>
                    Set status…
                  </option>
                  {JOB_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              ) : null}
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
                      `Delete ${sel.allMatching ? `all ${String(sel.total)}` : String(sel.ids.length)} ${def.label.toLowerCase()}? This cannot be undone.`,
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
              className="adm-card__btn"
              onClick={() => {
                setDialog(r.id);
              }}
              style={{ textAlign: 'left', width: '100%' }}
            >
              <strong>{asText(r[def.titleField])}</strong>
              <span className="adm-card__meta">
                {def.columns
                  .filter((c) => c.key !== def.titleField && c.key !== 'active')
                  .slice(0, 2)
                  .map((c) => (
                    <span key={c.key}>{cellValue(c, r)}</span>
                  ))}
                {def.hasActive ? (
                  <span className={`badge ${r.active ? 'badge-success' : 'badge-neutral'}`}>{r.active ? 'Live' : 'Hidden'}</span>
                ) : null}
              </span>
            </button>
          )}
          empty={
            <EmptyState
              icon={def.icon}
              title={filtered ? 'No matches' : 'Nothing here yet'}
              text={
                filtered
                  ? 'Try a different search or clear the filters.'
                  : `Add your first ${def.single} to show it on the website.`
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
                ) : (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => {
                      setDialog(null, true);
                    }}
                  >
                    <Icon name="plus" size={15} /> Add {def.single}
                  </button>
                )
              }
            />
          }
        />
      )}
      {openId || isNew ? (
        <ResourceForm
          key={openId ?? 'new'}
          rk={rk}
          id={openId}
          nextOrder={total + 1}
          onClose={() => {
            setDialog(null);
          }}
        />
      ) : null}
    </>
  );
}
