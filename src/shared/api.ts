import { z } from 'zod';

export const ERROR_CODES = [
  'BAD_REQUEST',
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'CSRF_FAILED',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'TOTP_REQUIRED',
  'TOTP_KEY_CHANGED',
  'PASSWORD_CHANGE_REQUIRED',
  'LOCKED',
  'INTERNAL',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiError {
  error: { code: ErrorCode; message: string; fields?: Record<string, string> };
}
export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}
export interface ApiOk<T, M = undefined> {
  data: T;
  meta: M;
}
export type ApiList<T> = ApiOk<T[], PageMeta>;

export const LIST_MAX_LIMIT = 100;
export const LIST_PAGE_SIZES = [10, 25, 50, 100] as const;

/**
 * Build the strict query schema for an admin list endpoint.
 * Sort and filter keys are whitelisted per resource.
 */
export function listQuery<S extends string, F extends z.ZodRawShape>(
  sortable: readonly [S, ...S[]],
  filters: F,
  defaultSort: string,
) {
  const sortValues = sortable.flatMap((s) => [s, `-${s}`]) as [string, ...string[]];
  return z.strictObject({
    page: z.coerce.number().int().min(1).max(100000).catch(1).default(1),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .catch(25)
      .transform((n) => Math.min(n, LIST_MAX_LIMIT))
      .default(25),
    sort: z.enum(sortValues).catch(defaultSort).default(defaultSort),
    q: z.string().trim().max(120).default(''),
    ...filters,
  });
}

export function pageMeta(page: number, limit: number, total: number): PageMeta {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
}

export const reorderInput = z.strictObject({
  ids: z
    .array(z.string().regex(/^[a-f0-9]{24}$/i))
    .min(1)
    .max(1000),
});
export const bulkInput = z.strictObject({
  ids: z
    .array(z.string().regex(/^[a-f0-9]{24}$/i))
    .min(1)
    .max(500),
  action: z.enum(['delete', 'setStatus', 'setActive']),
  status: z.string().max(40).optional(),
  active: z.boolean().optional(),
});
export type BulkInput = z.infer<typeof bulkInput>;
