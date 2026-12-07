'use client';

import type { PageMeta } from '@cerfern/shared';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
} from '@tanstack/react-table';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { TableState } from '@/lib/admin/table-state';
import { Icon } from '@/lib/icons';
import { ErrorState, Skeleton } from './ui';

export type Row = { id: string } & Record<string, unknown>;
export const PAGE_SIZES = [10, 25, 50, 100] as const;

export interface Selection {
  ids: string[];
  /** True when the user chose "select all N matching" - the caller must resolve ids from the filters. */
  allMatching: boolean;
  total: number;
}

export interface DataTableProps<T extends Row> {
  label: string;
  columns: ColumnDef<T>[];
  rows: T[] | undefined;
  meta: PageMeta | null | undefined;
  state: TableState;
  onState: (patch: Partial<TableState>) => void;
  fetching: boolean;
  error: Error | null;
  onRetry: () => void;
  onRowClick?: (row: T) => void;
  card: (row: T) => ReactNode;
  empty: ReactNode;
  /** localStorage key for column visibility (per-viewer convenience only). */
  storageKey: string;
  selectable?: boolean;
  bulk?: (sel: Selection, clear: () => void) => ReactNode;
  toolbar?: ReactNode;
  searchPlaceholder: string;
}

function readVisibility(key: string): VisibilityState {
  try {
    const raw = window.localStorage.getItem(`cf-cols:${key}`);
    return raw ? (JSON.parse(raw) as VisibilityState) : {};
  } catch {
    return {};
  }
}

export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState(value);
  // Keep the box in sync when the URL changes (back/forward), but debounce typing → URL by 300ms.
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setDraft(value);
  }
  useEffect(() => {
    if (draft === value) return;
    const t = setTimeout(() => {
      onChange(draft);
    }, 300);
    return () => {
      clearTimeout(t);
    };
  }, [draft, value, onChange]);
  return (
    <label className="f-search">
      <Icon name="search" size={16} />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
        }}
      />
      {draft ? (
        <button
          type="button"
          className="iconbtn"
          aria-label="Clear search"
          onClick={() => {
            setDraft('');
            onChange('');
          }}
        >
          <Icon name="x" size={14} />
        </button>
      ) : null}
    </label>
  );
}

export function DataTable<T extends Row>(p: DataTableProps<T>) {
  const [selection, setSelection] = useState<RowSelectionState>({});
  const [allMatching, setAllMatching] = useState(false);
  const [visibility, setVisibility] = useState<VisibilityState>(() =>
    typeof window === 'undefined' ? {} : readVisibility(p.storageKey),
  );
  const [colsOpen, setColsOpen] = useState(false);
  useEffect(() => {
    try {
      window.localStorage.setItem(`cf-cols:${p.storageKey}`, JSON.stringify(visibility));
    } catch {
      /* storage unavailable (private mode) - visibility simply isn't remembered */
    }
  }, [visibility, p.storageKey]);
  // Selection is per result set: clear it when the query changes.
  const stateKey = JSON.stringify([p.state.q, p.state.filters, p.state.sort, p.state.page, p.state.limit]);
  const [selKey, setSelKey] = useState(stateKey);
  if (selKey !== stateKey) {
    setSelKey(stateKey);
    setSelection({});
    setAllMatching(false);
  }

  const sorting = useMemo<SortingState>(
    () => (p.state.sort ? [{ id: p.state.sort.replace(/^-/, ''), desc: p.state.sort.startsWith('-') }] : []),
    [p.state.sort],
  );
  const columns = useMemo<ColumnDef<T>[]>(() => {
    if (!p.selectable) return p.columns;
    const check: ColumnDef<T> = {
      id: '_select',
      enableSorting: false,
      enableHiding: false,
      header: ({ table }) => (
        <input
          type="checkbox"
          className="cbx"
          aria-label="Select all rows on this page"
          checked={table.getIsAllPageRowsSelected()}
          ref={(el) => {
            if (el) el.indeterminate = table.getIsSomePageRowsSelected();
          }}
          onChange={table.getToggleAllPageRowsSelectedHandler()}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          className="cbx"
          aria-label={`Select row ${String(row.index + 1)}`}
          checked={row.getIsSelected()}
          onClick={(e) => {
            e.stopPropagation();
          }}
          onChange={row.getToggleSelectedHandler()}
        />
      ),
    };
    return [check, ...p.columns];
  }, [p.columns, p.selectable]);

  // TanStack Table returns non-memoisable functions, so the React Compiler skips this component (expected).
  // eslint-disable-next-line react-hooks/incompatible-library -- documented TanStack Table limitation
  const table = useReactTable<T>({
    data: p.rows ?? [],
    columns,
    getRowId: (r) => r.id,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    pageCount: p.meta?.totalPages ?? -1,
    enableRowSelection: Boolean(p.selectable),
    state: { sorting, rowSelection: selection, columnVisibility: visibility },
    onRowSelectionChange: (u) => {
      setAllMatching(false);
      setSelection(u);
    },
    onColumnVisibilityChange: setVisibility,
    onSortingChange: (u) => {
      const next = typeof u === 'function' ? u(sorting) : u;
      const s = next[0];
      p.onState({ sort: s ? `${s.desc ? '-' : ''}${s.id}` : '' });
    },
  });

  const selectedIds = Object.keys(selection).filter((k) => selection[k]);
  const total = p.meta?.total ?? 0;
  const pageAllSelected = Boolean(p.rows?.length) && selectedIds.length === p.rows?.length;
  const clear = () => {
    setSelection({});
    setAllMatching(false);
  };
  const sel: Selection = { ids: selectedIds, allMatching, total };
  const initialLoading = !p.rows && !p.error;

  return (
    <>
      <div className="filters">
        {p.toolbar}
        <SearchBox
          value={p.state.q}
          placeholder={p.searchPlaceholder}
          onChange={(q) => {
            p.onState({ q });
          }}
        />
        <div className="menu-wrap">
          <button
            type="button"
            className="btn-secondary btn-sm"
            aria-haspopup="true"
            aria-expanded={colsOpen}
            onClick={() => {
              setColsOpen((o) => !o);
            }}
          >
            <Icon name="columns" size={14} /> Columns
          </button>
          {colsOpen ? (
            <fieldset className="menu" style={{ left: 'auto', right: 0, border: 0 }}>
              <legend className="adm-sr">Visible columns</legend>
              {table
                .getAllLeafColumns()
                .filter((c) => c.getCanHide())
                .map((c) => (
                  <label key={c.id} className="menu__item">
                    <input type="checkbox" className="cbx" checked={c.getIsVisible()} onChange={c.getToggleVisibilityHandler()} />{' '}
                    {typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id}
                  </label>
                ))}
            </fieldset>
          ) : null}
        </div>
      </div>

      <div className="panel flush adm-has-cards">
        {p.selectable && selectedIds.length && p.bulk ? (
          <div className="bulkbar" role="region" aria-label="Bulk actions">
            <span className="bulkbar__count">
              {allMatching ? `All ${String(total)} selected` : `${String(selectedIds.length)} selected`}
            </span>
            {pageAllSelected && !allMatching && total > selectedIds.length ? (
              <button
                type="button"
                className="btn-plain"
                onClick={() => {
                  setAllMatching(true);
                }}
              >
                Select all {total} matching
              </button>
            ) : null}
            <div className="bulkbar__actions">{p.bulk(sel, clear)}</div>
            <button type="button" className="btn-plain bulkbar__clear" onClick={clear}>
              Clear
            </button>
          </div>
        ) : null}

        {p.error && !p.rows ? (
          <ErrorState message={p.error.message} onRetry={p.onRetry} />
        ) : initialLoading ? (
          <TableSkeleton cols={Math.max(3, columns.length)} rows={Math.min(p.state.limit, 8)} label={`Loading ${p.label}`} />
        ) : !p.rows?.length ? (
          p.empty
        ) : (
          <div className={p.fetching ? 'adm-fading' : undefined} aria-busy={p.fetching}>
            <div className="table-scroll">
              <table className="dtable">
                <caption className="adm-sr">
                  {p.label}
                  {p.state.q ? ` matching “${p.state.q}”` : ''}
                </caption>
                <thead>
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((h) => {
                        const canSort = h.column.getCanSort();
                        const dir = h.column.getIsSorted();
                        const cls = [
                          h.column.id === '_select' ? 'dtable__check' : '',
                          h.column.columnDef.meta?.className ?? '',
                          canSort ? 'is-sortable' : '',
                        ]
                          .join(' ')
                          .trim();
                        return (
                          <th
                            key={h.id}
                            className={cls || undefined}
                            scope="col"
                            aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}
                          >
                            {h.isPlaceholder ? null : canSort ? (
                              <button type="button" className="th-sort" onClick={h.column.getToggleSortingHandler()}>
                                {flexRender(h.column.columnDef.header, h.getContext())}
                                <Icon name={dir === 'desc' ? 'down' : dir === 'asc' ? 'up' : 'filter'} size={12} />
                              </button>
                            ) : (
                              flexRender(h.column.columnDef.header, h.getContext())
                            )}
                          </th>
                        );
                      })}
                    </tr>
                  ))}
                </thead>
                <tbody>
                  {table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      className={row.getIsSelected() ? 'is-selected' : undefined}
                      onClick={
                        p.onRowClick
                          ? () => {
                              p.onRowClick?.(row.original);
                            }
                          : undefined
                      }
                      onKeyDown={
                        p.onRowClick
                          ? (e) => {
                              if (e.key === 'Enter' && e.target === e.currentTarget) p.onRowClick?.(row.original);
                            }
                          : undefined
                      }
                      tabIndex={p.onRowClick ? 0 : undefined}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td
                          key={cell.id}
                          className={
                            [cell.column.id === '_select' ? 'dtable__check' : '', cell.column.columnDef.meta?.className ?? '']
                              .join(' ')
                              .trim() || undefined
                          }
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="adm-card-list" aria-label={p.label}>
              {table.getRowModel().rows.map((row) => (
                <li key={row.id} className="adm-card">
                  {p.selectable ? (
                    <input
                      type="checkbox"
                      className="cbx"
                      aria-label={`Select item ${String(row.index + 1)}`}
                      checked={row.getIsSelected()}
                      onChange={row.getToggleSelectedHandler()}
                      style={{ marginTop: 3 }}
                    />
                  ) : null}
                  <div className="adm-card__main">{p.card(row.original)}</div>
                </li>
              ))}
            </ul>
          </div>
        )}
        {p.meta && p.meta.total > 0 ? <Pager meta={p.meta} onState={p.onState} /> : null}
      </div>
    </>
  );
}

export function Pager({ meta, onState }: { meta: PageMeta; onState: (patch: Partial<TableState>) => void }) {
  const from = (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.total, meta.page * meta.limit);
  const [jump, setJump] = useState(String(meta.page));
  const [shownPage, setShownPage] = useState(meta.page);
  if (shownPage !== meta.page) {
    setShownPage(meta.page);
    setJump(String(meta.page));
  }
  const go = (n: number) => {
    onState({ page: Math.min(Math.max(1, n), meta.totalPages) });
  };
  return (
    <nav className="pager" aria-label="Pagination">
      <span className="pager__page" aria-live="polite">
        Showing {from}–{to} of {meta.total}
      </span>
      <div className="pager__buttons">
        <label className="muted small" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          Rows
          <select
            className="btn-secondary btn-sm"
            value={meta.limit}
            onChange={(e) => {
              onState({ limit: Number(e.target.value) });
            }}
            style={{ height: 28, width: 'auto' }}
            aria-label="Rows per page"
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn-secondary btn-sm btn-icon"
          aria-label="First page"
          disabled={!meta.hasPrev}
          onClick={() => {
            go(1);
          }}
        >
          <Icon name="first" size={14} />
        </button>
        <button
          type="button"
          className="btn-secondary btn-sm btn-icon"
          aria-label="Previous page"
          disabled={!meta.hasPrev}
          onClick={() => {
            go(meta.page - 1);
          }}
        >
          <Icon name="chevL" size={14} />
        </button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go(Number(jump) || 1);
          }}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <input
            className="adm-pager-jump"
            inputMode="numeric"
            aria-label="Page number"
            value={jump}
            onChange={(e) => {
              setJump(e.target.value.replace(/\D/g, ''));
            }}
          />
          <span className="muted small">/ {meta.totalPages}</span>
        </form>
        <button
          type="button"
          className="btn-secondary btn-sm btn-icon"
          aria-label="Next page"
          disabled={!meta.hasNext}
          onClick={() => {
            go(meta.page + 1);
          }}
        >
          <Icon name="chevR" size={14} />
        </button>
        <button
          type="button"
          className="btn-secondary btn-sm btn-icon"
          aria-label="Last page"
          disabled={!meta.hasNext}
          onClick={() => {
            go(meta.totalPages);
          }}
        >
          <Icon name="last" size={14} />
        </button>
      </div>
    </nav>
  );
}

export function TableSkeleton({ cols, rows, label }: { cols: number; rows: number; label: string }) {
  return (
    <div className="table-scroll" aria-busy="true" role="status" aria-label={label}>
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
                  <Skeleton w={c === 0 ? '70%' : '50%'} h={12} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
