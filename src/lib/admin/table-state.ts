'use client';

import { usePathname, useRouter, useSearchParams } from '@/lib/navigation';
import { useCallback, useMemo } from 'react';

export interface TableState {
  page: number;
  limit: number;
  sort: string;
  q: string;
  filters: Record<string, string>;
}

/** All table state lives in the URL so views are shareable and survive refresh/back/forward. */
export function useTableState(
  defaultSort: string,
  filterKeys: readonly string[],
): [TableState, (patch: Partial<TableState> & { filters?: Record<string, string> }) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const state = useMemo<TableState>(() => {
    const page = Math.max(1, Number(params.get('page')) || 1);
    const lim = Number(params.get('limit')) || 25;
    const limit = [10, 25, 50, 100].includes(lim) ? lim : 25;
    const filters: Record<string, string> = {};
    for (const k of filterKeys) {
      const v = params.get(k);
      if (v) filters[k] = v;
    }
    return { page, limit, sort: params.get('sort') ?? defaultSort, q: params.get('q') ?? '', filters };
  }, [params, defaultSort, filterKeys]);

  const update = useCallback(
    (patch: Partial<TableState> & { filters?: Record<string, string> }) => {
      const next = new URLSearchParams(params.toString());
      const resetsPage =
        patch.q !== undefined || patch.filters !== undefined || patch.limit !== undefined || patch.sort !== undefined;
      if (patch.page !== undefined) next.set('page', String(patch.page));
      else if (resetsPage) next.delete('page');
      if (patch.limit !== undefined) next.set('limit', String(patch.limit));
      if (patch.sort !== undefined) next.set('sort', patch.sort);
      if (patch.q !== undefined) {
        if (patch.q) next.set('q', patch.q);
        else next.delete('q');
      }
      if (patch.filters) {
        for (const k of filterKeys) next.delete(k);
        for (const [k, v] of Object.entries(patch.filters)) if (v) next.set(k, v);
      }
      const s = next.toString();
      router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    },
    [params, router, pathname, filterKeys],
  );
  return [state, update];
}
