'use client';

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { RESOURCES, type ResourceKey } from '@cerfern/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { get, send } from '@/lib/admin/api';
import { asText } from '@/lib/admin/form';
import { Icon } from '@/lib/icons';
import type { Row } from './DataTable';
import { EmptyState, ErrorState, Skeleton, useToast } from './ui';

function SortableItem({
  row,
  index,
  count,
  title,
  onMove,
}: {
  row: Row;
  index: number;
  count: number;
  title: string;
  onMove: (from: number, to: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: row.id });
  return (
    <li
      ref={setNodeRef}
      className={`adm-sortable-row ${isDragging ? 'is-dragging' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        type="button"
        className="iconbtn adm-drag"
        aria-label={`Drag ${title}. Press space to pick up, arrow keys to move, space to drop.`}
        {...attributes}
        {...listeners}
      >
        <Icon name="drag" size={16} />
      </button>
      <span className="badge">{index + 1}</span>
      <span style={{ flex: 1, minWidth: 0, maxWidth: 'none' }} className="adm-clip">
        <strong>{title}</strong>
        {row.active === false ? (
          <span className="badge badge-neutral" style={{ marginLeft: 8 }}>
            Hidden
          </span>
        ) : null}
      </span>
      <span className="adm-actions">
        <button
          type="button"
          className="iconbtn"
          aria-label={`Move ${title} up`}
          disabled={index === 0}
          onClick={() => {
            onMove(index, index - 1);
          }}
        >
          <Icon name="up" size={16} />
        </button>
        <button
          type="button"
          className="iconbtn"
          aria-label={`Move ${title} down`}
          disabled={index === count - 1}
          onClick={() => {
            onMove(index, index + 1);
          }}
        >
          <Icon name="down" size={16} />
        </button>
      </span>
    </li>
  );
}

/** Drag-and-drop (pointer + keyboard) ordering with explicit up/down buttons; saves the full order in one request. */
export function ReorderList({ rk }: { rk: ResourceKey }) {
  const def = RESOURCES[rk];
  const qc = useQueryClient();
  const toast = useToast();
  const all = useQuery({
    queryKey: ['all', rk],
    queryFn: async ({ signal }) => (await get<Row[]>(`/admin/${rk}/all`, signal)).data,
    staleTime: 0,
  });
  // Local edits only; until the user moves something, the server order is shown as-is.
  const [edited, setRows] = useState<Row[] | null>(null);
  const rows = edited ?? all.data ?? null;
  const [saving, setSaving] = useState(false);
  const [announce, setAnnounce] = useState('');
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const titleOf = (r: Row) => asText(r[def.titleField]) || def.single;
  const move = (from: number, to: number) => {
    if (!rows || to < 0 || to >= rows.length) return;
    const next = arrayMove(rows, from, to);
    setRows(next);
    const moved = next[to];
    if (moved) setAnnounce(`${titleOf(moved)} moved to position ${String(to + 1)} of ${String(next.length)}`);
  };
  const onDragEnd = (e: DragEndEvent) => {
    if (!rows || !e.over || e.active.id === e.over.id) return;
    const from = rows.findIndex((r) => r.id === e.active.id);
    const to = rows.findIndex((r) => r.id === e.over?.id);
    if (from >= 0 && to >= 0) move(from, to);
  };
  const dirty = Boolean(rows && all.data && rows.some((r, i) => r.id !== all.data[i]?.id));
  const save = async () => {
    if (!rows) return;
    setSaving(true);
    try {
      await send('PATCH', `/admin/${rk}/reorder`, { ids: rows.map((r) => r.id) });
      qc.setQueryData(['all', rk], rows);
      setRows(null);
      void qc.invalidateQueries({ queryKey: ['list', `/admin/${rk}`] });
      toast('Order saved');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save the order', { tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (all.isError)
    return (
      <ErrorState
        message={all.error.message}
        onRetry={() => {
          void all.refetch();
        }}
      />
    );
  if (!rows)
    return (
      <div className="panel" aria-busy="true">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} h={44} r={12} style={{ marginBottom: 6 }} />
        ))}
      </div>
    );
  if (!rows.length) return <EmptyState icon={def.icon} title="Nothing to reorder" text={`Add a ${def.single} first.`} />;
  return (
    <div className="panel">
      <p className="muted small" style={{ marginBottom: 10 }}>
        Drag items, or use the arrow buttons. The order here is the order on the website.
      </p>
      <span className="adm-sr" aria-live="assertive">
        {announce}
      </span>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={rows.map((r) => r.id)} strategy={verticalListSortingStrategy}>
          <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {rows.map((r, i) => (
              <SortableItem key={r.id} row={r} index={i} count={rows.length} title={titleOf(r)} onMove={move} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="button-row" style={{ justifyContent: 'flex-end', marginBottom: 0 }}>
        <button
          type="button"
          className="btn-secondary"
          disabled={!dirty || saving}
          onClick={() => {
            setRows(null);
          }}
        >
          Undo changes
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={!dirty || saving}
          onClick={() => {
            void save();
          }}
        >
          {saving ? 'Saving…' : 'Save order'}
        </button>
      </div>
    </div>
  );
}
