import type { PageMeta } from '@cerfern/shared';
import type { Request, Response } from 'express';
import type { output, ZodType } from 'zod';
import { validationError } from './errors';

export function ok(res: Response, data: unknown, status = 200): void {
  res.status(status).json({ data, meta: null });
}
export function okList(res: Response, data: unknown[], meta: PageMeta): void {
  res.status(200).json({ data, meta });
}
export function noContent(res: Response): void {
  res.status(204).end();
}
export function parse<S extends ZodType>(schema: S, input: unknown): output<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw validationError(r.error);
  return r.data;
}
export const body = <S extends ZodType>(req: Request, schema: S): output<S> => parse(schema, req.body);
export const query = <S extends ZodType>(req: Request, schema: S): output<S> => parse(schema, req.query);
export function param(req: Request, name: string): string {
  const v = req.params[name];
  return typeof v === 'string' ? v : '';
}
