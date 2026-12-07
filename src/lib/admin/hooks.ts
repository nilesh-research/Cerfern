'use client';

import type { SessionUser } from '@cerfern/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useConfirm } from '@/components/admin/ui';
import { api, get } from './api';

export const qk = {
  me: ['me'] as const,
  navCounts: ['nav-counts'] as const,
  stats: ['dashboard', 'stats'] as const,
  list: (path: string, params: string) => ['list', path, params] as const,
  item: (path: string, id: string) => ['item', path, id] as const,
  page: (key: string) => ['page', key] as const,
  settings: ['settings'] as const,
  visibility: ['pages', 'visibility'] as const,
};

const noopSubscribe = () => () => undefined;
/** True only in the browser after hydration - without a setState-in-effect round trip. */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

/**
 * The signed-in user. Data is withheld until hydration has finished: the layout's copy of this query can resolve
 * before a streamed page segment hydrates, and role-dependent markup must match the server render.
 */
export function useMe(): { data: SessionUser | undefined } {
  const hydrated = useIsClient();
  const q = useQuery({
    queryKey: qk.me,
    queryFn: async ({ signal }) => (await get<SessionUser>('/auth/me', signal)).data,
    staleTime: 5 * 60_000,
  });
  return { data: hydrated ? q.data : undefined };
}
export function useIsAdmin(): boolean {
  return useMe().data?.role === 'admin';
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => {
      setV(value);
    }, ms);
    return () => {
      clearTimeout(t);
    };
  }, [value, ms]);
  return v;
}

/**
 * Warns before leaving with unsaved edits: browser unload, and in-app link clicks
 * (the App Router has no blocking navigation API, so internal anchors are intercepted).
 */
export function useUnsavedGuard(dirty: boolean): void {
  const confirm = useConfirm();
  const router = useRouter();
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      if (!dirtyRef.current || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = (e.target as Element | null)?.closest('a[href]');
      if (!(a instanceof HTMLAnchorElement) || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (
        url.origin !== window.location.origin ||
        (url.pathname === window.location.pathname && url.search === window.location.search)
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      void confirm('You have unsaved changes. Leave this page and discard them?', 'Discard changes').then((ok) => {
        if (ok) {
          dirtyRef.current = false;
          router.push(url.pathname + url.search + url.hash);
        }
      });
    };
    window.addEventListener('beforeunload', onUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [confirm, router]);
}

/** Collects every id matching the current list filters (used by "select all N"). Capped to keep requests bounded. */
export async function collectIds(path: string, params: URLSearchParams, cap = 5000): Promise<string[]> {
  const ids: string[] = [];
  const p = new URLSearchParams(params);
  p.set('limit', '100');
  for (let page = 1; ids.length < cap; page++) {
    p.set('page', String(page));
    const { data, meta } = await api<{ id: string }[]>(`${path}?${p.toString()}`);
    ids.push(...data.map((d) => d.id));
    if (!meta?.hasNext) break;
  }
  return ids.slice(0, cap);
}

/** Runs a bulk endpoint in chunks that respect the API's per-request id cap. */
export async function bulkInChunks(path: string, ids: string[], payload: Record<string, unknown>, size = 500): Promise<number> {
  let affected = 0;
  for (let i = 0; i < ids.length; i += size) {
    const { data } = await api<{ affected: number }>(path, { method: 'POST', body: { ...payload, ids: ids.slice(i, i + size) } });
    affected += data.affected;
  }
  return affected;
}

export function fmtDate(v: unknown, withTime = false): string {
  if (typeof v !== 'string' && !(v instanceof Date)) return '-';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString(
    undefined,
    withTime
      ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'short', year: 'numeric' },
  );
}
export function fmtBytes(n: unknown): string {
  if (typeof n !== 'number') return '-';
  if (n < 1024) return `${String(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
