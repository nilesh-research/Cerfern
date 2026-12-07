import type { PageMeta } from '@cerfern/shared';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ColumnDef } from '@tanstack/react-table';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type Row } from '@/components/admin/DataTable';
import type { TableState } from '@/lib/admin/table-state';

const columns: ColumnDef<Row>[] = [
  { id: 'name', accessorKey: 'name', header: 'Name', cell: ({ row }) => String(row.original.name) },
  { id: 'status', accessorKey: 'status', header: 'Status', enableSorting: false, cell: ({ row }) => String(row.original.status) },
];
const rows: Row[] = Array.from({ length: 10 }, (_, i) => ({ id: String(i), name: `Person ${String(i)}`, status: 'new' }));
const meta: PageMeta = { page: 1, limit: 10, total: 30, totalPages: 3, hasNext: true, hasPrev: false };
const state: TableState = { page: 1, limit: 10, sort: 'name', q: '', filters: {} };

function setup(over: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) {
  const onState = vi.fn();
  const bulk = vi.fn(() => <button type="button">Do bulk</button>);
  render(
    <DataTable<Row>
      label="People"
      columns={columns}
      rows={rows}
      meta={meta}
      state={state}
      onState={onState}
      fetching={false}
      error={null}
      onRetry={vi.fn()}
      card={(r) => <span>{String(r.name)}</span>}
      empty={<p>Nothing</p>}
      storageKey="test"
      searchPlaceholder="Search people"
      selectable
      bulk={bulk}
      {...over}
    />,
  );
  return { onState, bulk };
}

describe('DataTable', () => {
  it('shows an accessible skeleton while the first page loads', () => {
    setup({ rows: undefined, meta: undefined });
    expect(screen.getByRole('status', { name: 'Loading People' }).getAttribute('aria-busy')).toBe('true');
  });

  it('renders rows with a range summary', () => {
    setup();
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(11);
    expect(screen.getByText('Showing 1–10 of 30')).toBeTruthy();
  });

  it('sorts server-side via URL state', async () => {
    const { onState } = setup();
    await userEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(onState).toHaveBeenCalledWith({ sort: '-name' });
  });

  it('paginates', async () => {
    const { onState } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onState).toHaveBeenCalledWith({ page: 2 });
    await userEvent.click(screen.getByRole('button', { name: 'Last page' }));
    expect(onState).toHaveBeenCalledWith({ page: 3 });
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Previous page' }).disabled).toBe(true);
  });

  it('offers "select all N matching" once the whole page is selected', async () => {
    const { bulk } = setup();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }));
    expect(screen.getByText('10 selected')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Select all 30 matching' }));
    expect(screen.getByText('All 30 selected')).toBeTruthy();
    expect(bulk).toHaveBeenLastCalledWith(expect.objectContaining({ allMatching: true, total: 30 }), expect.any(Function));
  });

  it('debounces search into URL state', async () => {
    const { onState } = setup();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search people' }), 'ava');
    await new Promise((r) => setTimeout(r, 350));
    expect(onState).toHaveBeenCalledWith({ q: 'ava' });
    expect(onState).toHaveBeenCalledTimes(1);
  });

  it('renders the empty state and error state', () => {
    setup({ rows: [], meta: { ...meta, total: 0, totalPages: 1, hasNext: false } });
    expect(screen.getByText('Nothing')).toBeTruthy();
    cleanupAndRenderError();
  });
});

function cleanupAndRenderError() {
  document.body.innerHTML = '';
  setup({ rows: undefined, meta: undefined, error: new Error('Boom') });
  expect(screen.getByRole('alert').textContent).toContain('Boom');
}
