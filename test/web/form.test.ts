import { RESOURCE_KEYS, RESOURCES } from '@cerfern/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { asText, emptyValue, fieldError, toFormValues, zodResolver, type AdminField } from '@/lib/admin/form';

describe('zodResolver', () => {
  const schema = z.strictObject({
    title: z.string().min(1, { error: 'Title is required' }),
    image: z.strictObject({ alt: z.string().min(1, { error: 'Alt needed' }) }),
  });
  it('returns parsed values on success', async () => {
    const r = await zodResolver(schema)({ title: 'Hi', image: { alt: 'x' } }, undefined, {
      fields: {},
      shouldUseNativeValidation: false,
    });
    expect(r.errors).toEqual({});
    expect(r.values).toEqual({ title: 'Hi', image: { alt: 'x' } });
  });
  it('nests errors by path so react-hook-form can attach them to fields', async () => {
    const r = await zodResolver(schema)({ title: '', image: { alt: '' } }, undefined, {
      fields: {},
      shouldUseNativeValidation: false,
    });
    expect(fieldError(r.errors, 'title')).toBe('Title is required');
    expect(fieldError(r.errors, 'image.alt')).toBe('Alt needed');
    expect(fieldError(r.errors, 'missing.path')).toBeUndefined();
  });
});

describe('form values', () => {
  const fields: AdminField[] = [
    { key: 'title', label: 'T', type: 'text' },
    { key: 'postedAt', label: 'P', type: 'date' },
    { key: 'image', label: 'I', type: 'image' },
    { key: 'active', label: 'A', type: 'bool' },
  ];
  it('keeps only edited keys (schemas are strict) and normalises dates', () => {
    const v = toFormValues(fields, {
      id: 'x',
      createdAt: '2026',
      title: 'Hello',
      postedAt: '2026-11-09T00:00:00.000Z',
      image: null,
      active: false,
    });
    expect(v).toEqual({ title: 'Hello', postedAt: '2026-11-09', image: null, active: false });
  });
  it('defaults new items to visible', () => {
    expect(emptyValue({ key: 'active', label: 'A', type: 'bool' })).toBe(true);
    expect(emptyValue({ key: 'featured', label: 'F', type: 'bool' })).toBe(false);
  });
  it('asText only renders strings and numbers', () => {
    expect(asText('a')).toBe('a');
    expect(asText(3)).toBe('3');
    expect(asText({ toString: () => 'x' })).toBe('');
  });
});

/**
 * Contract: a brand-new item filled in through the admin form must be able to satisfy each resource's schema.
 * Catches a schema field that was added without a matching form field (it would be impossible to save).
 */
describe.each(RESOURCE_KEYS)('resource %s form ↔ schema contract', (key) => {
  it('every required schema key is editable in the form', () => {
    const def = RESOURCES[key];
    const shape =
      (def.schema as unknown as { shape?: Record<string, z.ZodType> }).shape ??
      (def.schema as unknown as { def: { in: { shape: Record<string, z.ZodType> } } }).def.in.shape;
    const editable = new Set(def.fields.map((f) => f.key));
    const missing = Object.entries(shape)
      .filter(([k, s]) => !editable.has(k) && !s.safeParse(undefined).success)
      .map(([k]) => k);
    expect(missing).toEqual([]);
  });
});
