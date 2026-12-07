'use client';

import type { FieldDef, FieldType } from '@cerfern/shared';
import type { FieldErrors, Resolver } from 'react-hook-form';
import type { ZodType } from 'zod';

export type FormValues = Record<string, unknown>;

/** Field types available to admin forms: the shared set plus a few page-only editors. */
export type AdminFieldType = FieldType | 'tags' | 'gallery' | 'email';
export interface AdminField extends Omit<FieldDef, 'type'> {
  type: AdminFieldType;
  /** Soft limit shown as a live counter (e.g. SEO titles). */
  softLimit?: number;
  adminOnly?: boolean;
}

type ErrorTree = Record<string, unknown>;

/**
 * Minimal zod → react-hook-form resolver. The same shared zod schema the API enforces runs in the browser,
 * so client and server validation can never drift. Errors are nested by path, which is what RHF expects.
 */
export function zodResolver(schema: ZodType): Resolver<FormValues> {
  return (values) => {
    const r = schema.safeParse(values);
    if (r.success) return { values: r.data as FormValues, errors: {} };
    const errors: ErrorTree = {};
    for (const issue of r.error.issues) {
      const path = issue.path.length ? issue.path.map(String) : ['root'];
      let cur: ErrorTree = errors;
      path.forEach((seg, i) => {
        if (i === path.length - 1) {
          cur[seg] ??= { type: issue.code, message: issue.message };
          return;
        }
        const next = (cur[seg] ??= {}) as ErrorTree;
        cur = next;
      });
    }
    return { values: {}, errors: errors as FieldErrors<FormValues> };
  };
}

/** Default value for a field when creating a new item. */
export function emptyValue(f: AdminField): unknown {
  switch (f.type) {
    case 'bool':
      return f.key === 'active';
    case 'number':
      return f.key === 'order' ? 0 : undefined;
    case 'image':
      return null;
    case 'multiselect':
    case 'tech':
    case 'tags':
    case 'gallery':
      return [];
    case 'select':
      return f.options?.[0]?.[0] ?? '';
    case 'color':
      return f.swatches?.[0] ?? '#ffea00';
    case 'date':
      return f.key === 'postedAt' ? new Date().toISOString().slice(0, 10) : '';
    default:
      return '';
  }
}

/** Builds form values from an API record, keeping only keys the form edits (schemas are strict). */
export function toFormValues(fields: readonly AdminField[], item: FormValues | null, extra: FormValues = {}): FormValues {
  const out: FormValues = {};
  for (const f of fields) {
    const v = item?.[f.key];
    if (v === undefined || v === null) out[f.key] = f.type === 'image' ? null : emptyValue(f);
    else if (f.type === 'date' && typeof v === 'string') out[f.key] = v.slice(0, 10);
    else out[f.key] = v;
  }
  return { ...out, ...extra };
}

/** Display text for an unknown record value (only strings and numbers are shown). */
export function asText(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

export function fieldError(errors: FieldErrors, path: string): string | undefined {
  let cur: unknown = errors;
  for (const seg of path.split('.')) {
    if (!cur || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  if (cur && typeof cur === 'object' && 'message' in cur) {
    const m = (cur as { message?: unknown }).message;
    return typeof m === 'string' ? m : undefined;
  }
  return undefined;
}
