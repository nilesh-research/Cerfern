'use client';

import type { ImageRef } from '@cerfern/shared';
import { Fragment, useId, useState, type ReactNode } from 'react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { Markdown } from '@/components/Markdown';
import { fieldError, type AdminField } from '@/lib/admin/form';
import { Icon } from '@/lib/icons';
import { MediaPicker } from './MediaLibrary';

const idFor = (key: string) => `f_${key.replace(/\W/g, '_')}`;

/** Renders a list of fields, pairing consecutive `half` fields into two-column rows. */
export function FieldsGrid({ fields, disabled = false }: { fields: readonly AdminField[]; disabled?: boolean }) {
  const out: ReactNode[] = [];
  let half: AdminField[] = [];
  const flush = () => {
    if (!half.length) return;
    const pair = half;
    out.push(
      <div className="arow" key={`row-${pair.map((f) => f.key).join('-')}`}>
        {pair.map((f) => (
          <FieldControl key={f.key} f={f} disabled={disabled} />
        ))}
      </div>,
    );
    half = [];
  };
  for (const f of fields) {
    if (f.half) {
      half.push(f);
      if (half.length === 2) flush();
    } else {
      flush();
      out.push(<FieldControl key={f.key} f={f} disabled={disabled} />);
    }
  }
  flush();
  return <>{out}</>;
}

function Wrap({ f, children, error, counter }: { f: AdminField; children: ReactNode; error?: string; counter?: ReactNode }) {
  const id = idFor(f.key);
  return (
    <div className="afield">
      <label htmlFor={id}>
        {f.label}
        {counter}
      </label>
      {children}
      {f.hint ? (
        <p className="afield__hint" id={`${id}-hint`}>
          {f.hint}
        </p>
      ) : null}
      {error ? (
        <p className="afield__error" id={`${id}-err`} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Counter({ name, limit }: { name: string; limit: number }) {
  const v: unknown = useWatch({ name });
  const n = typeof v === 'string' ? v.length : 0;
  return (
    <span className={`adm-counter ${n > limit ? 'is-over' : ''}`} aria-live="polite">
      {n}/{limit}
      {n > limit ? ' - may be cut off in search results' : ''}
    </span>
  );
}

export function FieldControl({ f, disabled }: { f: AdminField; disabled: boolean }) {
  const { register, formState, control } = useFormContext();
  const error = fieldError(formState.errors, f.key);
  const id = idFor(f.key);
  const aria = {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-err` : f.hint ? `${id}-hint` : undefined,
  } as const;
  const counter = f.softLimit ? <Counter name={f.key} limit={f.softLimit} /> : null;

  switch (f.type) {
    case 'bool':
      return (
        <label className="atoggle">
          <input type="checkbox" className="cbx" disabled={disabled} {...register(f.key)} /> {f.label}
        </label>
      );
    case 'textarea':
      return (
        <Wrap f={f} error={error} counter={counter}>
          <textarea id={id} rows={f.rows ?? 4} disabled={disabled} {...aria} {...register(f.key)} />
        </Wrap>
      );
    case 'markdown':
      return <MarkdownField f={f} error={error} disabled={disabled} />;
    case 'number':
      return (
        <Wrap f={f} error={error}>
          <input
            id={id}
            type="number"
            step="any"
            inputMode="decimal"
            disabled={disabled}
            {...aria}
            {...register(f.key, {
              setValueAs: (v: unknown) => (v === '' || v === null || v === undefined ? undefined : Number(v)),
            })}
          />
        </Wrap>
      );
    case 'select':
      return (
        <Wrap f={f} error={error}>
          <select id={id} className="btn-secondary btn-sm" disabled={disabled} {...aria} {...register(f.key)}>
            {(f.options ?? []).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Wrap>
      );
    case 'date':
      return (
        <Wrap f={f} error={error}>
          <input id={id} className="btn-secondary btn-sm" type="date" disabled={disabled} {...aria} {...register(f.key)} />
        </Wrap>
      );
    case 'url':
    case 'email':
    case 'text':
      return (
        <Wrap f={f} error={error} counter={counter}>
          <input
            id={id}
            type={f.type === 'url' ? 'url' : f.type === 'email' ? 'email' : 'text'}
            inputMode={f.type === 'url' ? 'url' : f.type === 'email' ? 'email' : undefined}
            disabled={disabled}
            {...aria}
            {...register(f.key)}
          />
        </Wrap>
      );
    case 'color':
      return (
        <Controller
          control={control}
          name={f.key}
          render={({ field }) => {
            const v = typeof field.value === 'string' ? field.value : '';
            return (
              <Wrap f={f} error={error}>
                <div className="color-field">
                  <input
                    type="color"
                    aria-label={`${f.label} picker`}
                    value={/^#[0-9a-f]{6}$/i.test(v) ? v : '#cccccc'}
                    disabled={disabled}
                    onChange={(e) => {
                      field.onChange(e.target.value);
                    }}
                  />
                  <input
                    id={id}
                    value={v}
                    disabled={disabled}
                    {...aria}
                    onChange={(e) => {
                      field.onChange(e.target.value);
                    }}
                    onBlur={field.onBlur}
                  />
                </div>
                {f.swatches ? (
                  <div style={{ display: 'flex', gap: 6, marginTop: 6 }} role="group" aria-label={`${f.label} presets`}>
                    {f.swatches.map((c) => (
                      <button
                        key={c}
                        type="button"
                        disabled={disabled}
                        title={c}
                        aria-label={`Use ${c}`}
                        aria-pressed={v.toLowerCase() === c.toLowerCase()}
                        onClick={() => {
                          field.onChange(c);
                        }}
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 6,
                          background: c,
                          boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.15)',
                        }}
                      />
                    ))}
                  </div>
                ) : null}
              </Wrap>
            );
          }}
        />
      );
    case 'multiselect':
      return (
        <Controller
          control={control}
          name={f.key}
          render={({ field }) => {
            const arr = Array.isArray(field.value) ? (field.value as string[]) : [];
            return (
              <fieldset className="afield" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend style={{ fontWeight: 550, marginBottom: 4 }}>{f.label}</legend>
                <div className="toggle-row">
                  {(f.options ?? []).map(([v, l]) => (
                    <label key={v} className="atoggle">
                      <input
                        type="checkbox"
                        className="cbx"
                        disabled={disabled}
                        checked={arr.includes(v)}
                        onChange={(e) => {
                          field.onChange(e.target.checked ? [...arr, v] : arr.filter((x) => x !== v));
                        }}
                      />{' '}
                      {l}
                    </label>
                  ))}
                </div>
                {error ? (
                  <p className="afield__error" role="alert">
                    {error}
                  </p>
                ) : null}
              </fieldset>
            );
          }}
        />
      );
    case 'tech':
      return <TechField f={f} disabled={disabled} />;
    case 'tags':
      return <TagsField f={f} disabled={disabled} />;
    case 'image':
      return <ImageField f={f} disabled={disabled} />;
    case 'gallery':
      return <GalleryField f={f} disabled={disabled} />;
  }
}

function MarkdownField({ f, error, disabled }: { f: AdminField; error?: string; disabled: boolean }) {
  const { register } = useFormContext();
  const [preview, setPreview] = useState(false);
  const v: unknown = useWatch({ name: f.key });
  const id = idFor(f.key);
  return (
    <div className="afield">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <label htmlFor={id}>{f.label}</label>
        <div className="segment" role="tablist" aria-label="Editor mode">
          <button
            type="button"
            role="tab"
            aria-selected={!preview}
            className={`chip ${preview ? '' : 'on'}`}
            onClick={() => {
              setPreview(false);
            }}
          >
            Write
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={preview}
            className={`chip ${preview ? 'on' : ''}`}
            onClick={() => {
              setPreview(true);
            }}
          >
            Preview
          </button>
        </div>
      </div>
      <textarea
        id={id}
        rows={f.rows ?? 6}
        disabled={disabled}
        hidden={preview}
        aria-invalid={error ? true : undefined}
        {...register(f.key)}
      />
      {preview ? (
        <div className="adm-md-preview">
          {typeof v === 'string' && v.trim() ? <Markdown>{v}</Markdown> : <span className="muted">Nothing to preview yet.</span>}
        </div>
      ) : null}
      <p className="afield__hint">
        Supports **bold**, *italic*, [links](https://example.com), “- ” bullet lists and “### ” sub-headings. Raw HTML is removed.
      </p>
      {error ? (
        <p className="afield__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface TechItem {
  name: string;
  logo: string;
}
function TechField({ f, disabled }: { f: AdminField; disabled: boolean }) {
  const { control, formState } = useFormContext();
  return (
    <Controller
      control={control}
      name={f.key}
      render={({ field }) => {
        const rows = Array.isArray(field.value) ? (field.value as TechItem[]) : [];
        const set = (i: number, patch: Partial<TechItem>) => {
          field.onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
        };
        return (
          <fieldset className="afield" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 550, marginBottom: 6 }}>{f.label}</legend>
            {rows.map((r, i) => (
              <div className="spec-row" key={i}>
                <input
                  aria-label={`Tool ${String(i + 1)} name`}
                  placeholder="Name"
                  value={r.name}
                  disabled={disabled}
                  onChange={(e) => {
                    set(i, { name: e.target.value });
                  }}
                />
                <input
                  aria-label={`Tool ${String(i + 1)} logo URL`}
                  placeholder="Logo URL (optional)"
                  value={r.logo}
                  disabled={disabled}
                  onChange={(e) => {
                    set(i, { logo: e.target.value });
                  }}
                />
                <button
                  type="button"
                  className="iconbtn"
                  disabled={disabled}
                  aria-label={`Remove tool ${String(i + 1)}`}
                  onClick={() => {
                    field.onChange(rows.filter((_, j) => j !== i));
                  }}
                >
                  <Icon name="x" size={15} />
                </button>
                {fieldError(formState.errors, `${f.key}.${String(i)}.name`) ||
                fieldError(formState.errors, `${f.key}.${String(i)}.logo`) ? (
                  <p className="afield__error" role="alert" style={{ gridColumn: '1 / -1' }}>
                    {fieldError(formState.errors, `${f.key}.${String(i)}.name`) ??
                      fieldError(formState.errors, `${f.key}.${String(i)}.logo`)}
                  </p>
                ) : null}
              </div>
            ))}
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={disabled}
              onClick={() => {
                field.onChange([...rows, { name: '', logo: '' }]);
              }}
            >
              <Icon name="plus" size={14} /> Add tool
            </button>
          </fieldset>
        );
      }}
    />
  );
}

function TagsField({ f, disabled }: { f: AdminField; disabled: boolean }) {
  const { control, formState } = useFormContext();
  const [draft, setDraft] = useState('');
  const id = idFor(f.key);
  const error = fieldError(formState.errors, f.key);
  return (
    <Controller
      control={control}
      name={f.key}
      render={({ field }) => {
        const tags = Array.isArray(field.value) ? (field.value as string[]) : [];
        const add = () => {
          const t = draft.trim();
          if (t && !tags.includes(t)) field.onChange([...tags, t]);
          setDraft('');
        };
        return (
          <Wrap f={f} error={error}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
              {tags.map((t) => (
                <span key={t} className="tag">
                  {t}{' '}
                  <button
                    type="button"
                    className="iconbtn"
                    disabled={disabled}
                    aria-label={`Remove ${t}`}
                    onClick={() => {
                      field.onChange(tags.filter((x) => x !== t));
                    }}
                  >
                    <Icon name="x" size={12} />
                  </button>
                </span>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                id={id}
                value={draft}
                disabled={disabled}
                placeholder="Type and press Enter"
                onChange={(e) => {
                  setDraft(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    add();
                  }
                }}
              />
              <button type="button" className="btn-secondary" disabled={disabled || !draft.trim()} onClick={add}>
                Add
              </button>
            </div>
          </Wrap>
        );
      }}
    />
  );
}

function ImageEditor({
  value,
  onChange,
  disabled,
  label,
  error,
  altError,
}: {
  value: ImageRef | null;
  onChange: (v: ImageRef | null) => void;
  disabled: boolean;
  label: string;
  error?: string;
  altError?: string;
}) {
  const [open, setOpen] = useState(false);
  const altId = useId();
  return (
    <>
      <div className="image-field">
        {value?.url ? (
          <img src={value.url} alt="" />
        ) : (
          <span className="image-field__empty" aria-hidden="true">
            <Icon name="image" size={22} />
          </span>
        )}
        <button
          type="button"
          className="btn-secondary"
          disabled={disabled}
          onClick={() => {
            setOpen(true);
          }}
          aria-label={`${value ? 'Change' : 'Choose'} image for ${label}`}
        >
          <Icon name="image" size={15} /> {value ? 'Change' : 'Choose image'}
        </button>
        {value ? (
          <button
            type="button"
            className="btn-plain btn-danger"
            disabled={disabled}
            onClick={() => {
              onChange(null);
            }}
          >
            <Icon name="trash" size={14} /> Remove
          </button>
        ) : null}
      </div>
      {value ? (
        <div className="arow" style={{ marginTop: 8 }}>
          <div className="afield" style={{ flex: 2 }}>
            <label htmlFor={altId}>Alt text</label>
            <input
              id={altId}
              value={value.alt}
              disabled={disabled || value.decorative}
              maxLength={250}
              aria-invalid={altError ? true : undefined}
              onChange={(e) => {
                onChange({ ...value, alt: e.target.value });
              }}
            />
            {altError ? (
              <p className="afield__error" role="alert">
                {altError}
              </p>
            ) : null}
          </div>
          <label className="atoggle" style={{ alignSelf: 'end' }}>
            <input
              type="checkbox"
              className="cbx"
              disabled={disabled}
              checked={value.decorative}
              onChange={(e) => {
                onChange({ ...value, decorative: e.target.checked, alt: e.target.checked ? '' : value.alt });
              }}
            />{' '}
            Decorative
          </label>
        </div>
      ) : null}
      {error ? (
        <p className="afield__error" role="alert">
          {error}
        </p>
      ) : null}
      {open ? (
        <MediaPicker
          current={value?.url}
          onClose={() => {
            setOpen(false);
          }}
          onSelect={onChange}
        />
      ) : null}
    </>
  );
}

function ImageField({ f, disabled }: { f: AdminField; disabled: boolean }) {
  const { control, formState } = useFormContext();
  return (
    <Controller
      control={control}
      name={f.key}
      render={({ field }) => (
        <div className="afield">
          <span style={{ fontWeight: 550, display: 'block', marginBottom: 4 }}>{f.label}</span>
          <ImageEditor
            value={(field.value as ImageRef | null | undefined) ?? null}
            onChange={field.onChange}
            disabled={disabled}
            label={f.label}
            error={fieldError(formState.errors, `${f.key}.url`) ?? fieldError(formState.errors, f.key)}
            altError={fieldError(formState.errors, `${f.key}.alt`)}
          />
        </div>
      )}
    />
  );
}

function GalleryField({ f, disabled }: { f: AdminField; disabled: boolean }) {
  const { control, formState } = useFormContext();
  const [adding, setAdding] = useState(false);
  return (
    <Controller
      control={control}
      name={f.key}
      render={({ field }) => {
        const items = Array.isArray(field.value) ? (field.value as ImageRef[]) : [];
        const move = (i: number, d: -1 | 1) => {
          const j = i + d;
          if (j < 0 || j >= items.length) return;
          const next = items.slice();
          const a = next[i];
          const b = next[j];
          if (!a || !b) return;
          next[i] = b;
          next[j] = a;
          field.onChange(next);
        };
        return (
          <fieldset className="afield" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 550, marginBottom: 6 }}>
              {f.label} ({items.length})
            </legend>
            {items.map((img, i) => (
              <Fragment key={`${img.url}-${String(i)}`}>
                <div className="repeat-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span className="badge">{i + 1}</span>
                    <span className="adm-actions">
                      <button
                        type="button"
                        className="iconbtn"
                        disabled={disabled || i === 0}
                        aria-label={`Move image ${String(i + 1)} up`}
                        onClick={() => {
                          move(i, -1);
                        }}
                      >
                        <Icon name="up" size={15} />
                      </button>
                      <button
                        type="button"
                        className="iconbtn"
                        disabled={disabled || i === items.length - 1}
                        aria-label={`Move image ${String(i + 1)} down`}
                        onClick={() => {
                          move(i, 1);
                        }}
                      >
                        <Icon name="down" size={15} />
                      </button>
                    </span>
                  </div>
                  <ImageEditor
                    value={img}
                    disabled={disabled}
                    label={`gallery image ${String(i + 1)}`}
                    onChange={(v) => {
                      field.onChange(v ? items.map((x, j) => (j === i ? v : x)) : items.filter((_, j) => j !== i));
                    }}
                    altError={fieldError(formState.errors, `${f.key}.${String(i)}.alt`)}
                  />
                </div>
              </Fragment>
            ))}
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={disabled}
              onClick={() => {
                setAdding(true);
              }}
            >
              <Icon name="plus" size={14} /> Add image
            </button>
            {adding ? (
              <MediaPicker
                onClose={() => {
                  setAdding(false);
                }}
                onSelect={(v) => {
                  field.onChange([...items, v]);
                }}
              />
            ) : null}
          </fieldset>
        );
      }}
    />
  );
}
