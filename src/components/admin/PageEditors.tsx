'use client';

import { HIDEABLE_PAGES, PAGE_SCHEMAS, siteSettingsInput, type PageKey } from '@cerfern/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter, useSearchParams } from '@/lib/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  FormProvider,
  useFieldArray,
  useForm,
  useFormContext,
  useWatch,
  type Control,
  type UseFormReturn,
} from 'react-hook-form';
import type { ZodType } from 'zod';
import { ApiError, api, get, send } from '@/lib/admin/api';
import { fieldError, zodResolver, type FormValues } from '@/lib/admin/form';
import { qk, useIsAdmin, useUnsavedGuard } from '@/lib/admin/hooks';
import { PAGE_FIELDS, PAGE_PATHS, PAGE_TABS, SEO_FIELDS, SETTINGS_FIELDS, type FieldGroup } from '@/lib/admin/page-fields';
import { Icon } from '@/lib/icons';
import { Markdown } from '@/components/Markdown';
import { FieldsGrid } from './Fields';
import { ErrorState, PageHead, Skeleton, useConfirm, useToast } from './ui';

export function FormSkeleton({ panels = 3, label }: { panels?: number; label: string }) {
  return (
    <div className="stack" aria-busy="true" role="status" aria-label={label}>
      {Array.from({ length: panels }, (_, i) => (
        <div className="panel" key={i}>
          <Skeleton w={140} h={12} />
          {Array.from({ length: 3 }, (__, j) => (
            <div key={j} style={{ marginTop: 14 }}>
              <Skeleton w={110} h={10} />
              <Skeleton h={32} style={{ marginTop: 6 }} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Loads a document, edits it with the shared schema, saves it with PUT; guards unsaved changes. */
function useDocForm(path: string, queryKey: readonly unknown[], schema: ZodType) {
  const q = useQuery({
    queryKey,
    queryFn: async ({ signal }) => (await get<FormValues>(path, signal)).data,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const form = useForm<FormValues>({ resolver: zodResolver(schema), mode: 'onTouched' });
  const { reset } = form;
  useEffect(() => {
    if (q.data) reset(q.data);
  }, [q.data, reset]);
  useUnsavedGuard(form.formState.isDirty);
  return { q, form };
}

function SaveBar({ form, saving, label = 'Save' }: { form: UseFormReturn<FormValues>; saving: boolean; label?: string }) {
  const dirty = form.formState.isDirty;
  return (
    <div
      className="button-row"
      style={{
        justifyContent: 'flex-end',
        position: 'sticky',
        bottom: 0,
        background: 'var(--p-bg)',
        padding: '10px 0',
        zIndex: 3,
      }}
    >
      {dirty ? (
        <span className="muted small" style={{ marginRight: 'auto' }} aria-live="polite">
          Unsaved changes
        </span>
      ) : null}
      <button
        type="button"
        className="btn-secondary"
        disabled={!dirty || saving}
        onClick={() => {
          form.reset();
        }}
      >
        Discard
      </button>
      <button type="submit" className="btn-primary" disabled={saving || !dirty}>
        {saving ? 'Saving…' : label}
      </button>
    </div>
  );
}

function useSave(form: UseFormReturn<FormValues>, path: string, queryKey: readonly unknown[], done: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submit = form.handleSubmit(
    async (values) => {
      setSaving(true);
      setError('');
      try {
        const res = await api<FormValues>(path, { method: 'PUT', body: values });
        qc.setQueryData(queryKey, res.data);
        form.reset(res.data);
        toast(done);
      } catch (e) {
        if (e instanceof ApiError) {
          for (const [k, m] of Object.entries(e.fields)) form.setError(k, { type: 'server', message: m });
          setError(e.message);
        } else setError('Something went wrong. Please try again.');
      } finally {
        setSaving(false);
      }
    },
    () => {
      setError('Please fix the highlighted fields.');
    },
  );
  return { submit, saving, error };
}

function Groups({ groups, disabled }: { groups: readonly FieldGroup[]; disabled?: boolean }) {
  return (
    <div className="stack">
      {groups.map(([title, fields]) => (
        <section className="panel" key={title} aria-labelledby={`grp-${title}`}>
          <h2 className="adm-sec-title" id={`grp-${title}`}>
            {title}
          </h2>
          <FieldsGrid fields={fields} disabled={disabled} />
        </section>
      ))}
    </div>
  );
}

function ErrorNotice({ message }: { message: string }) {
  return message ? (
    <div className="notice notice--critical" role="alert" style={{ marginBottom: 12 }}>
      <Icon name="help" size={16} />
      <span>{message}</span>
    </div>
  ) : null;
}

function SeoPreview({ prefix, path }: { prefix: string; path: string }) {
  const { watch } = useFormContext<FormValues>();
  const seo = (watch(prefix) ?? {}) as { title?: string; description?: string };
  const heading = watch('heroTitle');
  return (
    <div className="adm-md-preview" aria-label="Search result preview" style={{ marginTop: 6 }}>
      <div className="muted small">cerfern.com{path === '/' ? '' : path}</div>
      <div style={{ color: 'var(--p-text-link)', fontSize: 15 }}>
        {seo.title || (typeof heading === 'string' ? heading : '') || 'Page title'}
      </div>
      <div className="muted">{seo.description || 'Add a meta description so search engines show a helpful summary.'}</div>
    </div>
  );
}

function VisibilityPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const vis = useQuery({
    queryKey: qk.visibility,
    queryFn: async ({ signal }) => (await get<Record<PageKey, boolean>>('/admin/pages', signal)).data,
  });
  const LABELS: Record<string, string> = {
    services: 'Services',
    portfolio: 'Portfolio',
    culture: 'Culture',
    careers: 'Careers',
    contact: 'Contact',
    privacy: 'Privacy policy',
  };
  const toggle = async (k: PageKey, hidden: boolean) => {
    const prev = vis.data;
    qc.setQueryData(qk.visibility, prev ? { ...prev, [k]: hidden } : prev);
    try {
      await send('PATCH', `/admin/pages/${k}/visibility`, { hidden });
      toast(hidden ? `${LABELS[k] ?? k} hidden` : `${LABELS[k] ?? k} is live`);
    } catch (e) {
      qc.setQueryData(qk.visibility, prev);
      toast(e instanceof Error ? e.message : 'Update failed', { tone: 'error' });
    }
  };
  return (
    <section className="panel" style={{ marginBottom: 16 }} aria-labelledby="vis-title">
      <h2 className="adm-sec-title" id="vis-title">
        <Icon name="eye" size={16} /> Page visibility
      </h2>
      <p className="muted small" style={{ margin: '-4px 0 10px' }}>
        Hidden pages disappear from the menu, footer and sitemap, and visiting them shows “Page not found”. Their content is kept.
      </p>
      {vis.data ? (
        <div className="toggle-row">
          {HIDEABLE_PAGES.map((k) => (
            <label key={k} className="atoggle">
              <input
                type="checkbox"
                className="cbx"
                checked={!vis.data[k]}
                onChange={(e) => {
                  void toggle(k, !e.target.checked);
                }}
              />{' '}
              {LABELS[k]}{' '}
              {vis.data[k] ? (
                <span className="badge badge-neutral">Hidden</span>
              ) : (
                <span className="badge badge-success">Live</span>
              )}
            </label>
          ))}
        </div>
      ) : (
        <Skeleton h={24} />
      )}
    </section>
  );
}

export function PageEditor({ pageKey }: { pageKey: Exclude<PageKey, 'privacy'> }) {
  const queryKey = qk.page(pageKey);
  const path = `/admin/pages/${pageKey}`;
  const { q, form } = useDocForm(path, queryKey, PAGE_SCHEMAS[pageKey]);
  const { submit, saving, error } = useSave(form, path, queryKey, 'Page saved');
  const groups = PAGE_FIELDS[pageKey];
  return (
    <>
      <PageHead
        title="Pages"
        icon="layers"
        desc="Edit the headings, text and images on each page. Lists like services, FAQs and case studies have their own sections in the sidebar."
        actions={
          <a className="btn-secondary" href={PAGE_PATHS[pageKey]} target="_blank" rel="noopener noreferrer">
            <Icon name="ext" size={15} /> Preview
          </a>
        }
      />
      <VisibilityPanel />
      <nav className="filters" aria-label="Pages">
        <div className="filter-tabs segment">
          {PAGE_TABS.map(([k, l]) => (
            <Link
              key={k}
              href={`/admin/pages/${k}`}
              className={`chip ${k === pageKey ? 'on' : ''}`}
              aria-current={k === pageKey ? 'page' : undefined}
            >
              {l}
            </Link>
          ))}
        </div>
      </nav>
      {q.isError ? (
        <ErrorState
          message={q.error.message}
          onRetry={() => {
            void q.refetch();
          }}
        />
      ) : !q.data ? (
        <FormSkeleton label="Loading page" />
      ) : (
        <FormProvider {...form}>
          <form
            noValidate
            onSubmit={(e) => {
              void submit(e);
            }}
          >
            <ErrorNotice message={error} />
            <Groups groups={groups} disabled={saving} />
            <section className="panel" style={{ marginTop: 16 }} aria-labelledby="seo-title">
              <h2 className="adm-sec-title" id="seo-title">
                <Icon name="search" size={16} /> Search &amp; social
              </h2>
              <SeoPreview prefix="seo" path={PAGE_PATHS[pageKey]} />
              <FieldsGrid fields={SEO_FIELDS('seo')} disabled={saving} />
            </section>
            <SaveBar form={form} saving={saving} label="Save page" />
          </form>
        </FormProvider>
      )}
    </>
  );
}

function SectionPreview({ name }: { name: string }) {
  const body: unknown = useWatch({ name });
  return (
    <div className="adm-md-preview">
      {typeof body === 'string' && body ? <Markdown>{body}</Markdown> : <span className="muted">Empty</span>}
    </div>
  );
}

interface PolicyForm {
  website: { title: string; body: string }[];
  recruitment: { title: string; body: string }[];
}

function PolicySections({ name, disabled }: { name: 'website' | 'recruitment'; disabled: boolean }) {
  const { control, register, formState } = useFormContext<FormValues>();
  // The page form is loosely typed (Record<string, unknown>); give the field array its precise shape.
  const { fields, append, remove, move } = useFieldArray({ control: control as unknown as Control<PolicyForm>, name });
  const [preview, setPreview] = useState<number | null>(null);
  const confirm = useConfirm();
  return (
    <section className="panel" aria-label="Policy sections">
      {fields.map((f, i) => {
        const base = `${name}.${String(i)}`;
        const tErr = fieldError(formState.errors, `${base}.title`);
        const bErr = fieldError(formState.errors, `${base}.body`);
        return (
          <div className="repeat-row" key={f.id}>
            <div className="adm-list-row">
              <span className="badge">{i + 1}</span>
              <input
                aria-label={`Section ${String(i + 1)} title`}
                placeholder="Section title"
                disabled={disabled}
                aria-invalid={tErr ? true : undefined}
                {...register(`${base}.title`)}
              />
              <button
                type="button"
                className="iconbtn"
                disabled={disabled || i === 0}
                aria-label={`Move section ${String(i + 1)} up`}
                onClick={() => {
                  move(i, i - 1);
                }}
              >
                <Icon name="up" size={15} />
              </button>
              <button
                type="button"
                className="iconbtn"
                disabled={disabled || i === fields.length - 1}
                aria-label={`Move section ${String(i + 1)} down`}
                onClick={() => {
                  move(i, i + 1);
                }}
              >
                <Icon name="down" size={15} />
              </button>
              <button
                type="button"
                className="iconbtn"
                aria-pressed={preview === i}
                aria-label={`Preview section ${String(i + 1)}`}
                onClick={() => {
                  setPreview(preview === i ? null : i);
                }}
              >
                <Icon name="eye" size={15} />
              </button>
              <button
                type="button"
                className="iconbtn"
                disabled={disabled}
                aria-label={`Remove section ${String(i + 1)}`}
                onClick={() => {
                  void confirm('Remove this section?', 'Remove').then((ok) => {
                    if (ok) remove(i);
                  });
                }}
              >
                <Icon name="trash" size={15} />
              </button>
            </div>
            {tErr ? (
              <p className="afield__error" role="alert">
                {tErr}
              </p>
            ) : null}
            {preview === i ? (
              <SectionPreview name={`${base}.body`} />
            ) : (
              <div className="afield" style={{ margin: 0 }}>
                <textarea
                  rows={5}
                  aria-label={`Section ${String(i + 1)} text (Markdown)`}
                  disabled={disabled}
                  aria-invalid={bErr ? true : undefined}
                  {...register(`${base}.body`)}
                />
              </div>
            )}
            {bErr ? (
              <p className="afield__error" role="alert">
                {bErr}
              </p>
            ) : null}
          </div>
        );
      })}
      <button
        type="button"
        className="btn-secondary"
        disabled={disabled}
        onClick={() => {
          append({ title: '', body: '' });
        }}
      >
        <Icon name="plus" size={15} /> Add section
      </button>
    </section>
  );
}

export function PrivacyEditor() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get('t') === 'recruitment' ? 'recruitment' : 'website';
  const queryKey = qk.page('privacy');
  const path = '/admin/pages/privacy';
  const { q, form } = useDocForm(path, queryKey, PAGE_SCHEMAS.privacy);
  const { submit, saving, error } = useSave(form, path, queryKey, 'Privacy policy saved');
  const tabs: [string, string][] = [
    ['website', 'Website policy'],
    ['recruitment', 'Recruitment notice'],
  ];
  return (
    <>
      <PageHead
        title="Privacy policy"
        icon="lock"
        desc={
          <>
            Write each section in Markdown (“- ” for bullet points). <code>{'{privacyEmail}'}</code> is replaced with the privacy
            email from Settings. Have changes reviewed before publishing.
          </>
        }
        actions={
          <a
            className="btn-secondary"
            href={tab === 'recruitment' ? '/privacy/recruitment' : '/privacy'}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Icon name="ext" size={15} /> Preview
          </a>
        }
      />
      <div className="filters">
        <div className="filter-tabs segment" role="tablist" aria-label="Policy">
          {tabs.map(([k, l]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              className={`chip ${tab === k ? 'on' : ''}`}
              onClick={() => {
                router.replace(k === 'website' ? '/admin/privacy' : '/admin/privacy?t=recruitment', { scroll: false });
              }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      {q.isError ? (
        <ErrorState
          message={q.error.message}
          onRetry={() => {
            void q.refetch();
          }}
        />
      ) : !q.data ? (
        <FormSkeleton panels={2} label="Loading policy" />
      ) : (
        <FormProvider {...form}>
          <form
            noValidate
            onSubmit={(e) => {
              void submit(e);
            }}
          >
            <ErrorNotice message={error} />
            {tab === 'website' ? (
              <section className="panel">
                <FieldsGrid fields={[{ key: 'effective', label: 'Effective date', type: 'date' }]} disabled={saving} />
              </section>
            ) : null}
            <PolicySections key={tab} name={tab} disabled={saving} />
            <section className="panel" style={{ marginTop: 16 }} aria-labelledby="pseo">
              <h2 className="adm-sec-title" id="pseo">
                <Icon name="search" size={16} /> Search &amp; social -{' '}
                {tab === 'website' ? 'website policy' : 'recruitment notice'}
              </h2>
              <FieldsGrid key={tab} fields={SEO_FIELDS(tab === 'website' ? 'seo' : 'recruitmentSeo')} disabled={saving} />
            </section>
            <SaveBar form={form} saving={saving} />
          </form>
        </FormProvider>
      )}
    </>
  );
}

export function SettingsView() {
  const isAdmin = useIsAdmin();
  const { q, form } = useDocForm('/admin/settings', qk.settings, siteSettingsInput);
  const { submit, saving, error } = useSave(form, '/admin/settings', qk.settings, 'Settings saved');
  const readOnly = !isAdmin;
  let body: ReactNode;
  if (q.isError)
    body = (
      <ErrorState
        message={q.error.message}
        onRetry={() => {
          void q.refetch();
        }}
      />
    );
  else if (!q.data) body = <FormSkeleton panels={4} label="Loading settings" />;
  else {
    body = (
      <FormProvider {...form}>
        <form
          noValidate
          onSubmit={(e) => {
            void submit(e);
          }}
        >
          <ErrorNotice message={error} />
          <Groups groups={SETTINGS_FIELDS} disabled={readOnly || saving} />
          {readOnly ? null : <SaveBar form={form} saving={saving} label="Save settings" />}
        </form>
      </FormProvider>
    );
  }
  return (
    <>
      <PageHead
        title="Settings"
        icon="settings"
        desc={
          readOnly
            ? 'Only administrators can change site settings. You can view them here.'
            : 'Company details, branding, links and footer text used across the website.'
        }
      />
      {readOnly ? (
        <div className="notice" role="note" style={{ marginBottom: 12 }}>
          <Icon name="lock" size={16} />
          <span>Read-only - ask an administrator to make changes.</span>
        </div>
      ) : null}
      {body}
    </>
  );
}
