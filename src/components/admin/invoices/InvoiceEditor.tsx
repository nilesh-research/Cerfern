'use client';

import {
  addDays,
  invoiceDoc,
  newInvoiceDoc,
  profileFromDoc,
  statusesFor,
  type BoundFields,
  type DocBind,
  type DocStatus,
  type InvoiceDoc,
  type InvoiceKind,
  type InvoiceProfile,
  type InvoiceRecord,
  type SiteSettings,
} from '@cerfern/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from '@/lib/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ApiError, get, send } from '@/lib/admin/api';
import { useUnsavedGuard } from '@/lib/admin/hooks';
import { urlToInvoiceImage } from '@/lib/invoices/images';
import { InvoiceStudio } from '@/lib/invoices/studio';
import { Icon } from '@/lib/icons';
import { ErrorState, PageHead, Skeleton, useConfirm, useToast } from '../ui';
import { StatusBadge } from './InvoicesView';

const PATH = '/admin/invoices';
interface Init {
  key: string;
  id: string | null;
  kind: InvoiceKind;
  doc: InvoiceDoc;
  fields: Fields;
  profile: InvoiceProfile;
  nextNumber: string;
  convertedFrom: string | null;
  convertedTo: string | null;
}
interface Fields {
  number: string;
  status: DocStatus;
  clientName: string;
  issueDate: string;
  dueDate: string;
}

/** Today in the browser's time zone (the API would otherwise use UTC). */
export function localToday(): string {
  const d = new Date();
  return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '').trim() || 'Document';
function saveBlob(name: string, blob: Blob): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 2000);
}
const fieldsOf = (r: InvoiceRecord): Fields => ({
  number: r.number,
  status: r.status,
  clientName: r.clientName,
  issueDate: r.issueDate,
  dueDate: r.dueDate,
});
const recordInit = (r: InvoiceRecord, profile: InvoiceProfile): Init => ({
  key: `${r.id}:${r.updatedAt}`,
  id: r.id,
  kind: r.kind,
  doc: r.doc,
  fields: fieldsOf(r),
  profile,
  nextNumber: r.number,
  convertedFrom: r.convertedFrom,
  convertedTo: r.convertedTo,
});

async function loadInit(id: string, kind: InvoiceKind, signal: AbortSignal): Promise<Init> {
  const { profile, saved } = (await get<{ profile: InvoiceProfile; saved: boolean }>(`${PATH}/profile`, signal)).data;
  if (id !== 'new') return recordInit((await get<InvoiceRecord>(`${PATH}/${id}`, signal)).data, profile);
  const { number } = (await get<{ number: string }>(`${PATH}/next-number?kind=${kind}`, signal)).data;
  const doc = newInvoiceDoc(kind, profile);
  // First document ever: use the site's logo (Settings → Logo for light backgrounds) if it is hosted here.
  if (!saved) {
    const settings = await get<SiteSettings>('/admin/settings', signal).catch(() => null);
    const url = settings?.data.logoDark?.url;
    const img = url ? await urlToInvoiceImage(url) : null;
    const h = doc.sections[0];
    if (img && h?.type === 'header') {
      h.logo = { ...h.logo, mode: 'image', image: img, size: 40 };
      h.show.brand = false;
    }
  }
  const today = localToday();
  return {
    key: `new:${kind}`,
    id: null,
    kind,
    doc,
    fields: {
      number: '',
      status: 'draft',
      clientName: '',
      issueDate: today,
      dueDate: addDays(today, kind === 'invoice' ? profile.dueDays : profile.validDays),
    },
    profile,
    nextNumber: number,
    convertedFrom: null,
    convertedTo: null,
  };
}

export function InvoiceEditor({ id }: { id: string }) {
  const params = useSearchParams();
  // Read once: the address changes to the saved record's URL after the first save.
  const [kind] = useState<InvoiceKind>(() => (params.get('kind') === 'quotation' ? 'quotation' : 'invoice'));
  const init = useQuery({
    queryKey: ['invoice-init', id, id === 'new' ? kind : ''],
    queryFn: ({ signal }) => loadInit(id, kind, signal),
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
  });
  if (init.error)
    return (
      <>
        <PageHead title="Invoice" icon="receipt" crumbs={<Crumbs />} />
        <div className="panel">
          <ErrorState
            message={init.error.message}
            onRetry={() => {
              void init.refetch();
            }}
          />
        </div>
      </>
    );
  if (!init.data)
    return (
      <div aria-busy="true">
        <PageHead title="Loading…" icon="receipt" crumbs={<Crumbs />} />
        <Skeleton h={64} r={16} />
        <div style={{ height: 16 }} />
        <Skeleton h={520} r={16} />
      </div>
    );
  return <Editor key={init.data.key} init={init.data} />;
}

function Crumbs({ label }: { label?: string }) {
  return (
    <nav className="ph-crumbs" aria-label="Breadcrumb">
      <Link className="crumb" href="/admin/invoices">
        Invoices & quotations
      </Link>
      {label ? (
        <>
          <span className="sep" aria-hidden="true">
            /
          </span>
          <span>{label}</span>
        </>
      ) : null}
    </nav>
  );
}

function Editor({ init }: { init: Init }) {
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const uid = useId();
  const [fields, setFields] = useState<Fields>(init.fields);
  const [recordId, setRecordId] = useState(init.id);
  const [links, setLinks] = useState({ from: init.convertedFrom, to: init.convertedTo });
  const [dirty, setDirty] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [menu, setMenu] = useState(false);
  const [view, setView] = useState<'edit' | 'preview'>('edit');
  const [profile, setProfile] = useState(init.profile);
  const panel = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const studio = useRef<InvoiceStudio | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const isInvoice = init.kind === 'invoice';
  const word = isInvoice ? 'Invoice' : 'Quotation';
  useUnsavedGuard(dirty);

  const bound = useMemo<BoundFields>(
    () => ({ ...fields, number: fields.number || (recordId ? '' : init.nextNumber) }),
    [fields, recordId, init.nextNumber],
  );
  const focusField = useCallback(
    (b: DocBind) => {
      const el = document.getElementById(`${uid}-${b}`);
      el?.focus();
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },
    [uid],
  );

  useEffect(() => {
    if (!panel.current || !preview.current || !stage.current || !sheet.current) return;
    const s = new InvoiceStudio({
      panel: panel.current,
      preview: preview.current,
      stage: stage.current,
      sheet: sheet.current,
      doc: init.doc,
      fields: { ...init.fields, number: init.fields.number || init.nextNumber },
      onChange: () => {
        setDirty(true);
      },
      onHistory: setCanUndo,
      onBoundClick: focusField,
      toast: (m, tone) => {
        toast(m, { tone: tone ?? 'ok' });
      },
    });
    studio.current = s;
    return () => {
      s.destroy();
      studio.current = null;
    };
  }, [init, focusField, toast]);
  useEffect(() => {
    studio.current?.setFields(bound);
  }, [bound]);

  const setField = <K extends keyof Fields>(k: K, v: Fields[K]) => {
    setFields((f) => ({ ...f, [k]: v }));
    setDirty(true);
    setErrors((e) => {
      const { [k]: _gone, ...rest } = e;
      return rest;
    });
  };

  const save = useCallback(async (): Promise<InvoiceRecord | null> => {
    const s = studio.current;
    if (!s) return null;
    const parsed = invoiceDoc.safeParse(s.getDoc());
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      toast(issue ? `The document has a problem (${issue.path.join('.')}): ${issue.message}` : 'The document is not valid', {
        tone: 'error',
      });
      return null;
    }
    setBusy('Saving…');
    try {
      const body = { ...fields, doc: parsed.data };
      const { data } = recordId
        ? await send<InvoiceRecord>('PUT', `${PATH}/${recordId}`, body)
        : await send<InvoiceRecord>('POST', PATH, { ...body, kind: init.kind });
      setDirty(false);
      setErrors({});
      setFields(fieldsOf(data));
      setLinks({ from: data.convertedFrom, to: data.convertedTo });
      void qc.invalidateQueries({ queryKey: ['list', PATH] });
      toast(`${word} ${data.number} saved`);
      if (!recordId) {
        setRecordId(data.id);
        // Move to the record's permanent address; the editor reopens from the saved copy without a round trip.
        qc.setQueryData(['invoice-init', data.id, ''], recordInit(data, profile));
        router.replace(`/admin/invoices/${data.id}`);
      }
      return data;
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast(e instanceof Error ? e.message : 'Saving failed', { tone: 'error' });
      return null;
    } finally {
      setBusy('');
    }
  }, [fields, recordId, init.kind, qc, toast, word, profile, router]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('.menu-wrap')) setMenu(false);
    };
    document.addEventListener('mousedown', close);
    return () => {
      document.removeEventListener('mousedown', close);
    };
  }, [menu]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [save]);

  /** Downloads always reflect a saved document, so numbers and totals match what is stored. */
  const download = async (type: 'pdf' | 'docx') => {
    setMenu(false);
    if (dirty || !recordId) {
      const r = await save();
      if (!r) return;
    }
    const s = studio.current;
    if (!s) return;
    const doc = s.getDoc();
    setBusy(type === 'pdf' ? 'Building PDF…' : 'Building Word file…');
    try {
      const blob =
        type === 'pdf'
          ? await (await import('@/lib/invoices/pdf')).buildPdf(doc, bound)
          : await (await import('@/lib/invoices/docx')).buildDocx(doc, bound);
      saveBlob(`${safeName(`${doc.fileName || word}_${bound.number}`)}.${type}`, blob);
    } catch (e) {
      toast(e instanceof Error ? `The file could not be built: ${e.message}` : 'The file could not be built', { tone: 'error' });
    } finally {
      setBusy('');
    }
  };
  const copyAs = async (action: 'duplicate' | 'convert') => {
    setMenu(false);
    if (!recordId) return;
    if (dirty && !(await save())) return;
    try {
      const { data } = await send<InvoiceRecord>('POST', `${PATH}/${recordId}/${action}`, { issueDate: localToday() });
      void qc.invalidateQueries({ queryKey: ['list', PATH] });
      toast(action === 'convert' ? `Invoice ${data.number} created from this quotation` : `Copied as ${data.number}`);
      router.push(`/admin/invoices/${data.id}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'That did not work', { tone: 'error' });
    }
  };
  const remove = async () => {
    setMenu(false);
    if (!recordId) return;
    if (!(await confirm(`Delete ${word.toLowerCase()} ${fields.number}? This cannot be undone.`))) return;
    try {
      await send('DELETE', `${PATH}/${recordId}`);
      setDirty(false);
      void qc.invalidateQueries({ queryKey: ['list', PATH] });
      toast(`${word} deleted`);
      router.push('/admin/invoices');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Delete failed', { tone: 'error' });
    }
  };
  const saveDefaults = async () => {
    setMenu(false);
    const s = studio.current;
    if (!s) return;
    try {
      const { data } = await send<{ profile: InvoiceProfile }>('PUT', `${PATH}/profile`, profileFromDoc(s.getDoc(), profile));
      setProfile(data.profile);
      toast('Saved. New invoices and quotations will start with this logo, these details and this style.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save the defaults', { tone: 'error' });
    }
  };
  const exportJson = () => {
    setMenu(false);
    const doc = studio.current?.getDoc();
    if (doc)
      saveBlob(
        `${safeName(`${doc.fileName || word}_${bound.number}`)}.json`,
        new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }),
      );
  };
  const importJson = async (f: File | undefined) => {
    if (!f) return;
    try {
      const parsed = invoiceDoc.safeParse(JSON.parse(await f.text()));
      if (!parsed.success) throw new Error('That file is not an invoice document saved from here or from Invoice Studio.');
      studio.current?.setDoc(parsed.data, true);
      toast('Document imported. Undo restores the previous version.');
    } catch (e) {
      toast(e instanceof Error && !(e instanceof SyntaxError) ? e.message : 'That file could not be read.', { tone: 'error' });
    }
  };

  const err = (k: string) =>
    errors[k] ? (
      <p className="afield__error" id={`${uid}-${k}-err`}>
        {errors[k]}
      </p>
    ) : null;
  const title = recordId ? `${word} ${fields.number}` : `New ${word.toLowerCase()}`;
  return (
    <>
      <PageHead
        title={title}
        icon="receipt"
        crumbs={<Crumbs label={recordId ? fields.number : `New ${word.toLowerCase()}`} />}
        actions={
          <>
            {dirty ? (
              <span className="inv-dirty">Unsaved changes</span>
            ) : recordId ? (
              <StatusBadge r={{ status: fields.status, overdue: false }} />
            ) : null}
            <button
              type="button"
              className="btn-secondary"
              disabled={!canUndo}
              onClick={() => {
                studio.current?.undo();
              }}
            >
              <Icon name="undo" size={15} /> Undo
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void download('pdf');
              }}
            >
              <Icon name="download" size={15} /> PDF
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                void download('docx');
              }}
            >
              <Icon name="download" size={15} /> Word
            </button>
            <div className="menu-wrap">
              <button
                type="button"
                className="btn-secondary btn-icon"
                style={{ width: 30 }}
                aria-label="More actions"
                aria-haspopup="menu"
                aria-expanded={menu}
                onClick={() => {
                  setMenu((m) => !m);
                }}
              >
                <Icon name="more" size={16} />
              </button>
              {menu ? (
                <div
                  className="menu"
                  role="menu"
                  tabIndex={-1}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setMenu(false);
                  }}
                >
                  {!isInvoice && recordId && !links.to ? (
                    <button type="button" role="menuitem" className="menu__item" onClick={() => void copyAs('convert')}>
                      <Icon name="receipt" size={15} /> Convert to invoice
                    </button>
                  ) : null}
                  {recordId ? (
                    <button type="button" role="menuitem" className="menu__item" onClick={() => void copyAs('duplicate')}>
                      <Icon name="copy" size={15} /> Duplicate
                    </button>
                  ) : null}
                  <button type="button" role="menuitem" className="menu__item" onClick={() => void saveDefaults()}>
                    <Icon name="star" size={15} /> Save as defaults
                  </button>
                  <button type="button" role="menuitem" className="menu__item" onClick={exportJson}>
                    <Icon name="download" size={15} /> Download JSON
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="menu__item"
                    onClick={() => {
                      setMenu(false);
                      importRef.current?.click();
                    }}
                  >
                    <Icon name="upload" size={15} /> Import JSON
                  </button>
                  {recordId ? (
                    <button type="button" role="menuitem" className="menu__item critical" onClick={() => void remove()}>
                      <Icon name="trash" size={15} /> Delete
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
            <button type="button" className="btn-primary" disabled={Boolean(busy)} onClick={() => void save()}>
              <Icon name="check" size={15} /> Save
            </button>
          </>
        }
      />
      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          void importJson(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <div className="panel">
        <div className="inv-details">
          <div className="afield">
            <label htmlFor={`${uid}-number`}>{word} number</label>
            <input
              id={`${uid}-number`}
              value={fields.number}
              placeholder={recordId ? '' : `${init.nextNumber} (automatic)`}
              aria-invalid={Boolean(errors.number)}
              aria-describedby={errors.number ? `${uid}-number-err` : undefined}
              onChange={(e) => {
                setField('number', e.target.value);
              }}
            />
            {err('number')}
          </div>
          <div className="afield">
            <label htmlFor={`${uid}-status`}>Status</label>
            <select
              id={`${uid}-status`}
              value={fields.status}
              onChange={(e) => {
                setField('status', e.target.value as DocStatus);
              }}
            >
              {statusesFor(init.kind).map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
            {err('status')}
          </div>
          <div className="afield">
            <label htmlFor={`${uid}-client`}>Client</label>
            <input
              id={`${uid}-client`}
              value={fields.clientName}
              placeholder="Client or company name"
              onChange={(e) => {
                setField('clientName', e.target.value);
              }}
            />
            {err('clientName')}
          </div>
          <div className="afield">
            <label htmlFor={`${uid}-issueDate`}>{word} date</label>
            <input
              id={`${uid}-issueDate`}
              type="date"
              required
              value={fields.issueDate}
              onChange={(e) => {
                setField('issueDate', e.target.value);
              }}
            />
            {err('issueDate')}
          </div>
          <div className="afield">
            <label htmlFor={`${uid}-dueDate`}>{isInvoice ? 'Due date' : 'Valid until'}</label>
            <input
              id={`${uid}-dueDate`}
              type="date"
              value={fields.dueDate}
              min={fields.issueDate}
              aria-invalid={Boolean(errors.dueDate)}
              onChange={(e) => {
                setField('dueDate', e.target.value);
              }}
            />
            {err('dueDate')}
          </div>
        </div>
        {links.from || links.to ? (
          <p className="inv-details__links">
            {links.from ? (
              <Link className="inv-link" href={`/admin/invoices/${links.from}`}>
                Created from a quotation - open it
              </Link>
            ) : null}
            {links.to ? (
              <Link className="inv-link" href={`/admin/invoices/${links.to}`}>
                Converted to an invoice - open it
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="segment inv-mswitch" role="group" aria-label="Show">
        {(['edit', 'preview'] as const).map((v) => (
          <button
            key={v}
            type="button"
            className={`chip ${view === v ? 'on' : ''}`}
            aria-pressed={view === v}
            onClick={() => {
              setView(v);
              if (v === 'preview') requestAnimationFrame(() => studio.current?.layout());
            }}
          >
            {v === 'edit' ? 'Edit' : 'Preview'}
          </button>
        ))}
      </div>
      <div className="inv-studio" data-view={view}>
        <div className="inv-panel" ref={panel}>
          <div className="inv-panel__tabs">
            <div className="segment" role="tablist" aria-label="Editor">
              <button type="button" role="tab" className="chip on" data-tab="content" aria-selected="true">
                Content
              </button>
              <button type="button" role="tab" className="chip" data-tab="style" aria-selected="false">
                Style
              </button>
            </div>
          </div>
          <div className="inv-panes" />
        </div>
        <section className="inv-preview" ref={preview} aria-label="Document preview">
          <p className="inv-tip">
            <b>Click any text on the page to edit it.</b> Click the logo or a signature box to add an image. Blue values come from
            the details above.
          </p>
          <div className="inv-stage" ref={stage}>
            <div className="inv-sheet" ref={sheet} />
          </div>
        </section>
      </div>
      {busy ? (
        <div className="inv-busy" role="status" aria-live="polite">
          <span>{busy}</span>
        </div>
      ) : null}
    </>
  );
}
