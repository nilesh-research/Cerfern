'use client';

import type { ErrorCode, PageMeta } from '@cerfern/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK',
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

const CSRF_COOKIES = ['__Host-cf_csrf', 'cf_csrf'];
function readCookie(name: string): string {
  const m = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
}
export function csrfToken(): string {
  for (const n of CSRF_COOKIES) {
    const v = readCookie(n);
    if (v) return v;
  }
  return '';
}
async function ensureCsrf(): Promise<string> {
  const t = csrfToken();
  if (t) return t;
  const r = await fetch('/api/v1/auth/csrf', { credentials: 'same-origin' });
  const j = (await r.json()) as { data: { token: string } };
  return j.data.token;
}

let refreshing: Promise<boolean> | null = null;
/** Single-flight refresh: concurrent 401s share one refresh request. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const r = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'x-csrf-token': await ensureCsrf() },
      });
      return r.ok;
    } catch {
      return false;
    } finally {
      setTimeout(() => {
        refreshing = null;
      }, 0);
    }
  })();
  return refreshing;
}

export type Json = Record<string, unknown> | unknown[] | null;
interface Opts {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  form?: FormData;
  signal?: AbortSignal;
  retry?: boolean;
}

async function raw(path: string, o: Opts = {}): Promise<Response> {
  const method = o.method ?? 'GET';
  const headers: Record<string, string> = { accept: 'application/json' };
  if (method !== 'GET') headers['x-csrf-token'] = await ensureCsrf();
  if (o.body !== undefined) headers['content-type'] = 'application/json';
  return fetch(`/api/v1${path}`, {
    method,
    headers,
    credentials: 'same-origin',
    body: o.form ?? (o.body !== undefined ? JSON.stringify(o.body) : undefined),
    signal: o.signal,
  });
}

/**
 * Full document navigation. Used deliberately at auth boundaries (sign-in, sign-out, forced password change)
 * so every piece of client state - including the query cache - is discarded.
 */
export function hardNavigate(path: string): void {
  window.location.assign(path);
}

function onUnauthenticated(): void {
  if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/admin/login')) {
    hardNavigate(`/admin/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }
}

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- T names the expected payload of the API envelope for callers
export async function api<T>(path: string, o: Opts = {}): Promise<{ data: T; meta: PageMeta | null }> {
  let res: Response;
  try {
    res = await raw(path, o);
    if (res.status === 401 && o.retry !== false && !path.startsWith('/auth/login')) {
      if (await refreshSession()) res = await raw(path, o);
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, 'NETWORK', 'Network error - check your connection');
  }
  if (res.status === 204) return { data: undefined as T, meta: null };
  const json = (await res.json().catch(() => null)) as {
    data?: T;
    meta?: PageMeta | null;
    error?: { code: ErrorCode; message: string; fields?: Record<string, string> };
  } | null;
  if (!res.ok) {
    const e = new ApiError(
      res.status,
      json?.error?.code ?? 'INTERNAL',
      json?.error?.message ?? 'Request failed',
      json?.error?.fields ?? {},
    );
    if (res.status === 401 && !path.startsWith('/auth/')) onUnauthenticated();
    if (
      e.code === 'PASSWORD_CHANGE_REQUIRED' &&
      typeof window !== 'undefined' &&
      !window.location.pathname.startsWith('/admin/account')
    ) {
      hardNavigate('/admin/account?forced=1');
    }
    throw e;
  }
  return { data: json?.data as T, meta: json?.meta ?? null };
}

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- see api()
export const get = <T>(path: string, signal?: AbortSignal) => api<T>(path, { signal });
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- see api()
export const send = <T>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown) =>
  api<T>(path, { method, body });

export function qs(params: Record<string, string | number | undefined | null>): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : '';
}
