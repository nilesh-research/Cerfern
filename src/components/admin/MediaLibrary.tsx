'use client';

import { IMAGE_MAX_BYTES, type ImageRef, type PageMeta } from '@cerfern/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { ApiError, api, csrfToken, qs } from '@/lib/admin/api';
import { useDebounced } from '@/lib/admin/hooks';
import { Icon } from '@/lib/icons';
import { Dialog, EmptyState, ErrorState, Skeleton, useToast } from './ui';

export interface MediaItem {
  id: string;
  url: string;
  alt: string;
  width: number;
  height: number;
  bytes: number;
  originalName: string;
  createdAt: string;
  variants: { width: number; url: string }[];
}

export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif';

/** Uploads one image (server re-encodes, strips metadata and makes responsive variants). */
export async function uploadImage(
  file: File,
  alt: string,
  decorative: boolean,
  onProgress?: (pct: number) => void,
): Promise<MediaItem> {
  const form = new FormData();
  form.set('alt', alt);
  form.set('decorative', String(decorative));
  form.set('file', file);
  if (!onProgress) return (await api<MediaItem>('/admin/uploads/image', { method: 'POST', form })).data;
  // XHR gives upload progress; it follows the same envelope/CSRF contract as fetch.
  return new Promise<MediaItem>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', '/api/v1/admin/uploads/image');
    x.withCredentials = true;
    x.setRequestHeader('x-csrf-token', csrfToken());
    x.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    x.onload = () => {
      const json = (() => {
        try {
          return JSON.parse(x.responseText) as {
            data?: MediaItem;
            error?: { code: 'BAD_REQUEST'; message: string; fields?: Record<string, string> };
          };
        } catch {
          return null;
        }
      })();
      if (x.status >= 200 && x.status < 300 && json?.data) resolve(json.data);
      else
        reject(
          new ApiError(
            x.status,
            json?.error?.code ?? 'INTERNAL',
            json?.error?.message ?? 'Upload failed',
            json?.error?.fields ?? {},
          ),
        );
    };
    x.onerror = () => {
      reject(new ApiError(0, 'NETWORK', 'Network error - check your connection'));
    };
    x.send(form);
  });
}

export function useMediaList(q: string, page: number, limit = 24) {
  return useQuery({
    queryKey: ['list', '/admin/media', `${q}|${String(page)}|${String(limit)}`],
    queryFn: async ({ signal }) => api<MediaItem[]>(`/admin/media${qs({ q, page, limit })}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

export function UploadPanel({ onUploaded }: { onUploaded: (m: MediaItem) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState('');
  const [decorative, setDecorative] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const qc = useQueryClient();
  const submit = async () => {
    if (!file) return;
    if (file.size > IMAGE_MAX_BYTES) {
      setErr('Choose an image of 4 MB or less.');
      return;
    }
    if (!decorative && !alt.trim()) {
      setErr('Describe the image for people using screen readers, or mark it decorative.');
      return;
    }
    setErr('');
    setPct(0);
    try {
      const m = await uploadImage(file, alt.trim(), decorative, setPct);
      await qc.invalidateQueries({ queryKey: ['list', '/admin/media'] });
      toast('Image uploaded');
      setFile(null);
      setAlt('');
      setDecorative(false);
      onUploaded(m);
    } catch (e) {
      setErr(e instanceof ApiError ? (e.fields.alt ?? e.message) : 'Upload failed');
    } finally {
      setPct(null);
    }
  };
  return (
    <div className="panel" style={{ marginBottom: 12 }}>
      <div className="adm-sec-title">
        <Icon name="upload" size={16} /> Upload a new image
      </div>
      <div className="arow">
        <div className="afield">
          <label htmlFor="up-file">Image (JPG, PNG, WebP, AVIF or GIF - max 4 MB)</label>
          <input
            ref={input}
            id="up-file"
            type="file"
            accept={IMAGE_ACCEPT}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
            }}
          />
        </div>
        <div className="afield">
          <label htmlFor="up-alt">Alt text</label>
          <input
            id="up-alt"
            value={alt}
            disabled={decorative}
            maxLength={250}
            onChange={(e) => {
              setAlt(e.target.value);
            }}
            placeholder="What does the image show?"
          />
        </div>
      </div>
      <label className="atoggle">
        <input
          type="checkbox"
          className="cbx"
          checked={decorative}
          onChange={(e) => {
            setDecorative(e.target.checked);
          }}
        />{' '}
        Decorative only (screen readers skip it)
      </label>
      {err ? (
        <p className="afield__error" role="alert">
          {err}
        </p>
      ) : null}
      {pct !== null ? (
        <div
          className="adm-progress"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Upload progress"
        >
          <i style={{ width: `${String(pct)}%` }} />
        </div>
      ) : null}
      <div className="button-row" style={{ margin: '10px 0 0' }}>
        <button
          type="button"
          className="btn-primary"
          disabled={!file || pct !== null}
          onClick={() => {
            void submit();
          }}
        >
          {pct !== null ? `Uploading… ${String(pct)}%` : 'Upload'}
        </button>
      </div>
    </div>
  );
}

export function MediaGrid({
  q,
  page,
  selected,
  onPick,
  onPage,
}: {
  q: string;
  page: number;
  selected?: string;
  onPick: (m: MediaItem) => void;
  onPage: (p: number) => void;
}) {
  const list = useMediaList(q, page);
  if (list.isError)
    return (
      <ErrorState
        message={list.error.message}
        onRetry={() => {
          void list.refetch();
        }}
      />
    );
  if (!list.data) {
    return (
      <div className="adm-media-grid" aria-busy="true">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} h={160} r={12} />
        ))}
      </div>
    );
  }
  const { data, meta } = list.data;
  if (!data.length)
    return (
      <EmptyState
        icon="image"
        title={q ? 'No matches' : 'No images yet'}
        text={q ? 'Try a different search.' : 'Upload an image to start your library.'}
      />
    );
  return (
    <>
      <div className={`adm-media-grid ${list.isFetching ? 'adm-fading' : ''}`}>
        {data.map((m) => (
          <button
            type="button"
            key={m.id}
            className={`adm-media-tile ${selected === m.url ? 'is-on' : ''}`}
            onClick={() => {
              onPick(m);
            }}
            aria-pressed={selected === m.url}
          >
            <img src={m.variants[0]?.url ?? m.url} alt="" loading="lazy" />
            <span title={m.alt || m.originalName}>{m.alt || <em>Decorative</em>}</span>
          </button>
        ))}
      </div>
      {meta && meta.totalPages > 1 ? <MiniPager meta={meta} onPage={onPage} /> : null}
    </>
  );
}

function MiniPager({ meta, onPage }: { meta: PageMeta; onPage: (p: number) => void }) {
  return (
    <div className="pager" style={{ borderTop: 0, padding: '12px 0 0' }}>
      <span className="pager__page">
        Page {meta.page} of {meta.totalPages}
      </span>
      <div className="pager__buttons">
        <button
          type="button"
          className="btn-secondary btn-sm"
          disabled={!meta.hasPrev}
          onClick={() => {
            onPage(meta.page - 1);
          }}
        >
          <Icon name="chevL" size={14} /> Prev
        </button>
        <button
          type="button"
          className="btn-secondary btn-sm"
          disabled={!meta.hasNext}
          onClick={() => {
            onPage(meta.page + 1);
          }}
        >
          Next <Icon name="chevR" size={14} />
        </button>
      </div>
    </div>
  );
}

/** Picker dialog: choose an existing image or upload one. Returns an ImageRef ready for content. */
export function MediaPicker({
  current,
  onClose,
  onSelect,
}: {
  current?: string;
  onClose: () => void;
  onSelect: (img: ImageRef) => void;
}) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const pick = (m: MediaItem) => {
    onSelect({ url: m.url, alt: m.alt, decorative: !m.alt });
    onClose();
  };
  return (
    <Dialog title="Media library" onClose={onClose} width={860}>
      <UploadPanel onUploaded={pick} />
      <div className="filters">
        <label className="f-search">
          <Icon name="search" size={16} />
          <input
            type="search"
            aria-label="Search images"
            placeholder="Search by alt text or file name"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </label>
      </div>
      <MediaGrid q={dq} page={page} selected={current} onPick={pick} onPage={setPage} />
    </Dialog>
  );
}
