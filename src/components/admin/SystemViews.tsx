'use client';

import { AUDIT_ACTIONS, PASSWORD_MIN, ROLES, userCreateInput, type PageMeta } from '@cerfern/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo, useRef, useState } from 'react';
import { ApiError, api, get, hardNavigate, send } from '@/lib/admin/api';
import { fmtBytes, fmtDate, useDebounced, useMe } from '@/lib/admin/hooks';
import { useTableState } from '@/lib/admin/table-state';
import { initials } from '@/lib/format';
import { Icon } from '@/lib/icons';
import { DataTable, type Row } from './DataTable';
import { MediaGrid, UploadPanel, type MediaItem } from './MediaLibrary';
import { Badge, Dialog, EmptyState, PageHead, useConfirm, useToast } from './ui';

interface ListData {
  data: Row[];
  meta: PageMeta | null;
}
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function useList(path: string, state: ReturnType<typeof useTableState>[0]) {
  const queryString = useMemo(() => {
    const p = new URLSearchParams({ page: String(state.page), limit: String(state.limit), sort: state.sort });
    if (state.q) p.set('q', state.q);
    for (const [k, v] of Object.entries(state.filters)) p.set(k, v);
    return p.toString();
  }, [state]);
  return useQuery({
    queryKey: ['list', path, queryString],
    queryFn: async ({ signal }): Promise<ListData> => api<Row[]>(`${path}?${queryString}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

/* ---------------- Users ---------------- */
const USER_FILTERS = ['role'] as const;
export function UsersView() {
  const [state, update] = useTableState('email', USER_FILTERS);
  const list = useList('/admin/users', state);
  const [edit, setEdit] = useState<Row | 'new' | null>(null);
  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      {
        id: 'email',
        accessorKey: 'email',
        header: 'User',
        meta: { className: 'dtable__title' },
        cell: ({ row: { original: u } }) => (
          <div className="cust-cell">
            <span className="cust-avatar" aria-hidden="true">
              {initials(str(u.name))}
            </span>
            <div>
              <strong>{str(u.name)}</strong>
              <span className="cust-cell__sub muted small">{str(u.email)}</span>
            </div>
          </div>
        ),
      },
      { id: 'role', accessorKey: 'role', header: 'Role', cell: ({ row }) => <Badge value={str(row.original.role)} /> },
      {
        id: '2fa',
        header: '2FA',
        enableSorting: false,
        meta: { className: 'hide-sm' },
        cell: ({ row }) =>
          row.original.totpEnabled ? (
            <span className="badge badge-success">On</span>
          ) : (
            <span className="badge badge-caution">Off</span>
          ),
      },
      {
        id: 'state',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.disabled ? (
            <span className="badge badge-critical">Disabled</span>
          ) : row.original.mustChangePassword ? (
            <span className="badge badge-caution">Must change password</span>
          ) : (
            <span className="badge badge-success">Active</span>
          ),
      },
      {
        id: 'lastLoginAt',
        accessorKey: 'lastLoginAt',
        header: 'Last sign-in',
        meta: { className: 'dtable__num hide-sm' },
        cell: ({ row }) => (
          <span className="muted">{row.original.lastLoginAt ? fmtDate(row.original.lastLoginAt, true) : 'Never'}</span>
        ),
      },
    ],
    [],
  );
  return (
    <>
      <PageHead
        title="Users"
        icon="users"
        desc="Admins can change everything. Editors manage content and the inbox but can’t delete, change settings, manage redirects or users."
        actions={
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setEdit('new');
            }}
          >
            <Icon name="plus" size={15} /> Add user
          </button>
        }
      />
      <DataTable<Row>
        label="Users"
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
        onRowClick={(u) => {
          setEdit(u);
        }}
        storageKey="users"
        searchPlaceholder="Search by email"
        toolbar={
          <select
            className="btn-secondary btn-sm"
            aria-label="Filter by role"
            value={state.filters.role ?? ''}
            onChange={(e) => {
              update({ filters: { role: e.target.value } });
            }}
            style={{ width: 'auto' }}
          >
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        }
        card={(u) => (
          <button
            type="button"
            style={{ textAlign: 'left', width: '100%' }}
            onClick={() => {
              setEdit(u);
            }}
          >
            <strong>{str(u.name)}</strong>
            <span className="muted small" style={{ display: 'block' }}>
              {str(u.email)}
            </span>
            <span className="adm-card__meta">
              <Badge value={str(u.role)} />
              {u.disabled ? <span className="badge badge-critical">Disabled</span> : null}
            </span>
          </button>
        )}
        empty={<EmptyState icon="users" title="No users found" text="Try a different search." />}
      />
      {edit ? (
        <UserDialog
          user={edit === 'new' ? null : edit}
          onClose={() => {
            setEdit(null);
          }}
        />
      ) : null}
    </>
  );
}

function UserDialog({ user, onClose }: { user: Row | null; onClose: () => void }) {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [v, setV] = useState({
    email: str(user?.email),
    name: str(user?.name),
    role: str(user?.role) || 'editor',
    password: '',
    disabled: Boolean(user?.disabled),
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const self = user?.id === me.data?.id;
  const done = (msg: string) => {
    void qc.invalidateQueries({ queryKey: ['list', '/admin/users'] });
    toast(msg);
    onClose();
  };
  const fail = (e: unknown) => {
    if (e instanceof ApiError) setErrors({ ...e.fields, form: e.message });
    else setErrors({ form: 'Something went wrong' });
  };
  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      if (!user) {
        const p = userCreateInput.safeParse({ email: v.email, name: v.name, role: v.role, password: v.password });
        if (!p.success) {
          const errs: Record<string, string> = {};
          for (const i of p.error.issues) errs[String(i.path[0])] ??= i.message;
          setErrors(errs);
          return;
        }
        await api('/admin/users', { method: 'POST', body: p.data });
        done('User created - share the temporary password with them securely');
      } else {
        await api(`/admin/users/${user.id}`, { method: 'PATCH', body: { name: v.name, role: v.role, disabled: v.disabled } });
        done('User updated');
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };
  const signOut = async () => {
    if (!user) return;
    try {
      await send('POST', `/admin/users/${user.id}/logout-all`);
      toast('All their sessions were signed out');
    } catch (e) {
      fail(e);
    }
  };
  const remove = async () => {
    if (!user || !(await confirm(`Delete ${str(user.email)}? Their content stays; their account and sessions are removed.`)))
      return;
    try {
      await send('DELETE', `/admin/users/${user.id}`);
      done('User deleted');
    } catch (e) {
      fail(e);
    }
  };
  const input = (k: 'email' | 'name' | 'password', label: string, type: string, extra: Record<string, unknown> = {}) => (
    <div className="afield">
      <label htmlFor={`u-${k}`}>{label}</label>
      <input
        id={`u-${k}`}
        type={type}
        value={v[k]}
        onChange={(e) => {
          setV({ ...v, [k]: e.target.value });
        }}
        aria-invalid={errors[k] ? true : undefined}
        {...extra}
      />
      {errors[k] ? (
        <p className="afield__error" role="alert">
          {errors[k]}
        </p>
      ) : null}
    </div>
  );
  return (
    <Dialog
      title={user ? 'Edit user' : 'Add user'}
      width={520}
      onClose={onClose}
      footer={
        <>
          {user && !self ? (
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
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={busy}
            onClick={() => {
              void save();
            }}
          >
            {user ? 'Save' : 'Create user'}
          </button>
        </>
      }
    >
      {errors.form ? (
        <div className="notice notice--critical" role="alert" style={{ marginBottom: 10 }}>
          <span>{errors.form}</span>
        </div>
      ) : null}
      {user ? (
        <div className="kv">
          <span>Email</span>
          <span>{str(user.email)}</span>
        </div>
      ) : (
        input('email', 'Email', 'email', { autoComplete: 'off' })
      )}
      {input('name', 'Name', 'text')}
      <div className="afield">
        <label htmlFor="u-role">Role</label>
        <select
          id="u-role"
          className="btn-secondary btn-sm"
          value={v.role}
          disabled={self}
          onChange={(e) => {
            setV({ ...v, role: e.target.value });
          }}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r === 'admin' ? 'Admin' : 'Editor'}
            </option>
          ))}
        </select>
      </div>
      {!user
        ? input('password', 'Temporary password', 'password', { autoComplete: 'new-password', 'aria-describedby': 'u-pw-hint' })
        : null}
      {!user ? (
        <p className="afield__hint" id="u-pw-hint">
          At least {PASSWORD_MIN} characters. They must change it at first sign-in.
        </p>
      ) : null}
      {user && !self ? (
        <>
          <label className="atoggle">
            <input
              type="checkbox"
              className="cbx"
              checked={v.disabled}
              onChange={(e) => {
                setV({ ...v, disabled: e.target.checked });
              }}
            />{' '}
            Disable this account (signs them out immediately)
          </label>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => {
              void signOut();
            }}
          >
            <Icon name="logout" size={14} /> Sign out all their sessions
          </button>
        </>
      ) : null}
    </Dialog>
  );
}

/* ---------------- Audit log ---------------- */
const AUDIT_FILTERS = ['action'] as const;
export function AuditView() {
  const [state, update] = useTableState('-createdAt', AUDIT_FILTERS);
  const list = useList('/admin/audit-logs', state);
  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: 'When',
        cell: ({ row }) => <span className="muted">{fmtDate(row.original.createdAt, true)}</span>,
      },
      { id: 'action', header: 'Action', enableSorting: false, cell: ({ row }) => <code>{str(row.original.action)}</code> },
      {
        id: 'actor',
        header: 'Who',
        enableSorting: false,
        cell: ({ row }) => str(row.original.actorEmail) || <span className="muted">system</span>,
      },
      {
        id: 'target',
        header: 'Target',
        enableSorting: false,
        meta: { className: 'hide-sm' },
        cell: ({ row }) => (
          <span className="muted">
            {[str(row.original.target), str(row.original.targetId)].filter(Boolean).join(' · ') || '-'}
          </span>
        ),
      },
      {
        id: 'meta',
        header: 'Details',
        enableSorting: false,
        meta: { className: 'hide-sm' },
        cell: ({ row }) => <span className="adm-clip muted">{row.original.meta ? JSON.stringify(row.original.meta) : ''}</span>,
      },
    ],
    [],
  );
  return (
    <>
      <PageHead
        title="Audit log"
        icon="shield"
        desc="Security-relevant events: sign-ins, permission changes, content edits, exports and deletions. Kept for 12 months."
      />
      <DataTable<Row>
        label="Audit log"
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
        storageKey="audit"
        searchPlaceholder="Search by user email"
        toolbar={
          <select
            className="btn-secondary btn-sm"
            aria-label="Filter by action"
            value={state.filters.action ?? ''}
            onChange={(e) => {
              update({ filters: { action: e.target.value } });
            }}
            style={{ width: 'auto', maxWidth: 240 }}
          >
            <option value="">All actions</option>
            {AUDIT_ACTIONS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        }
        card={(a) => (
          <div>
            <code>{str(a.action)}</code>
            <span className="adm-card__meta">
              <span>{str(a.actorEmail) || 'system'}</span>
              <span>{fmtDate(a.createdAt, true)}</span>
            </span>
          </div>
        )}
        empty={<EmptyState icon="shield" title="No events" text="Nothing matches these filters." />}
      />
    </>
  );
}

/* ---------------- Media library ---------------- */
export function MediaView() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const [open, setOpen] = useState<MediaItem | null>(null);
  return (
    <>
      <PageHead
        title="Media library"
        icon="image"
        desc="Uploads are re-encoded to WebP, stripped of metadata (including location) and resized into responsive variants. Every image needs alt text unless it’s decorative."
      />
      <UploadPanel
        onUploaded={() => {
          setPage(1);
        }}
      />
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
      <div className="panel">
        <MediaGrid q={dq} page={page} onPick={setOpen} onPage={setPage} />
      </div>
      {open ? (
        <MediaDialog
          item={open}
          onClose={() => {
            setOpen(null);
          }}
        />
      ) : null}
    </>
  );
}

function MediaDialog({ item, onClose }: { item: MediaItem; onClose: () => void }) {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const [alt, setAlt] = useState(item.alt);
  const [err, setErr] = useState('');
  const save = async () => {
    try {
      await api(`/admin/media/${item.id}`, { method: 'PUT', body: { alt } });
      void qc.invalidateQueries({ queryKey: ['list', '/admin/media'] });
      toast('Alt text saved - pages using this image keep their own copy until re-picked');
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Save failed');
    }
  };
  const remove = async () => {
    if (!(await confirm('Delete this image? Pages that still use it will show a broken image until you replace it.'))) return;
    try {
      await send('DELETE', `/admin/media/${item.id}`);
      void qc.invalidateQueries({ queryKey: ['list', '/admin/media'] });
      toast('Image deleted', { icon: 'trash' });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Delete failed');
    }
  };
  return (
    <Dialog
      title="Image details"
      width={620}
      onClose={onClose}
      footer={
        <>
          {me.data?.role === 'admin' ? (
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
            onClick={() => {
              void save();
            }}
          >
            Save
          </button>
        </>
      }
    >
      <img src={item.url} alt={item.alt} className="adm-preview-img" />
      <div className="kv">
        <span>Size</span>
        <span>
          {item.width}×{item.height} · {fmtBytes(item.bytes)}
        </span>
      </div>
      <div className="kv">
        <span>File</span>
        <span>{item.originalName}</span>
      </div>
      <div className="kv">
        <span>Uploaded</span>
        <span>{fmtDate(item.createdAt, true)}</span>
      </div>
      <div className="kv">
        <span>URL</span>
        <span>
          <button
            type="button"
            className="btn-plain"
            onClick={() => {
              void navigator.clipboard.writeText(item.url).then(() => {
                toast('URL copied');
              });
            }}
          >
            <Icon name="file" size={14} /> Copy
          </button>
        </span>
      </div>
      <div className="afield" style={{ marginTop: 10 }}>
        <label htmlFor="m-alt">Alt text (blank = decorative)</label>
        <input
          id="m-alt"
          value={alt}
          maxLength={250}
          onChange={(e) => {
            setAlt(e.target.value);
          }}
        />
      </div>
      {err ? (
        <p className="afield__error" role="alert">
          {err}
        </p>
      ) : null}
    </Dialog>
  );
}

/* ---------------- Backup & data-subject requests ---------------- */
function downloadJson(name: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function ToolsView() {
  const toast = useToast();
  const confirm = useConfirm();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState('');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);

  const exportBackup = async () => {
    try {
      await get('/auth/me');
      hardNavigate('/api/v1/admin/backup/export');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Export failed', { tone: 'error' });
    }
  };
  const importBackup = async (file: File) => {
    if (
      !(await confirm(
        'Importing replaces all website content (pages, lists and settings). Leads, applications, users and media are not touched. Continue?',
        'Replace content',
      ))
    )
      return;
    setBusy(true);
    try {
      const json = JSON.parse(await file.text()) as unknown;
      await api('/admin/backup/import', { method: 'POST', body: json });
      await qc.invalidateQueries();
      toast('Backup imported');
    } catch (e) {
      toast(e instanceof SyntaxError ? 'That file isn’t valid JSON' : e instanceof Error ? e.message : 'Import failed', {
        tone: 'error',
      });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const exportPerson = async () => {
    setBusy(true);
    try {
      const { data } = await api<{ leads: unknown[]; applications: unknown[] }>('/admin/privacy/export', {
        method: 'POST',
        body: { email: email.trim() },
      });
      downloadJson(`data-export-${new Date().toISOString().slice(0, 10)}.json`, data);
      setResult(`Exported ${String(data.leads.length)} lead(s) and ${String(data.applications.length)} application(s).`);
    } catch (e) {
      setResult(e instanceof Error ? e.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  };
  const erasePerson = async () => {
    if (
      !(await confirm(
        `Permanently erase every lead, application and CV for ${email.trim()}? This cannot be undone.`,
        'Erase permanently',
      ))
    )
      return;
    setBusy(true);
    try {
      const { data } = await api<{ leadsDeleted: number; applicationsDeleted: number; cvsDeleted: number }>(
        '/admin/privacy/erase',
        { method: 'POST', body: { email: email.trim() } },
      );
      setResult(
        `Erased ${String(data.leadsDeleted)} lead(s), ${String(data.applicationsDeleted)} application(s) and ${String(data.cvsDeleted)} CV file(s).`,
      );
      void qc.invalidateQueries({ queryKey: ['list'] });
    } catch (e) {
      setResult(e instanceof Error ? e.message : 'Erase failed');
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHead
        title="Backup & data requests"
        icon="download"
        desc="Content backups, and tools for answering access and deletion requests about personal data."
      />
      <div className="grid-2">
        <section className="panel" aria-labelledby="bk">
          <h2 className="adm-sec-title" id="bk">
            <Icon name="download" size={16} /> Content backup
          </h2>
          <p className="muted small" style={{ marginBottom: 10 }}>
            Exports pages, lists and settings as JSON. Personal data (leads, applications) and user accounts are never included.
            Database backups are handled separately - see the operations guide.
          </p>
          <div className="button-row" style={{ margin: 0 }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void exportBackup();
              }}
            >
              <Icon name="download" size={15} /> Export JSON
            </button>
            <label className="btn-secondary" style={{ cursor: 'pointer' }}>
              <Icon name="upload" size={15} /> Import…
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                hidden
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importBackup(f);
                }}
              />
            </label>
          </div>
        </section>
        <section className="panel" aria-labelledby="dsr">
          <h2 className="adm-sec-title" id="dsr">
            <Icon name="shield" size={16} /> Data-subject requests
          </h2>
          <p className="muted small" style={{ marginBottom: 10 }}>
            Find everything held about a person by their email address - export it for an access request, or erase it for a
            deletion request. Both actions are recorded in the audit log.
          </p>
          <div className="afield">
            <label htmlFor="dsr-email">Email address</label>
            <input
              id="dsr-email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setResult('');
              }}
            />
          </div>
          <div className="button-row" style={{ margin: 0 }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={!validEmail || busy}
              onClick={() => {
                void exportPerson();
              }}
            >
              <Icon name="download" size={15} /> Export their data
            </button>
            <button
              type="button"
              className="btn-secondary btn-danger"
              disabled={!validEmail || busy}
              onClick={() => {
                void erasePerson();
              }}
            >
              <Icon name="trash" size={15} /> Erase their data
            </button>
          </div>
          {result ? (
            <p className="notice" role="status" style={{ marginTop: 10 }}>
              {result}
            </p>
          ) : null}
        </section>
      </div>
    </>
  );
}
