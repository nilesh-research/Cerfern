import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/errors';
import { body, noContent, ok, param } from '../../lib/http';
import { asyncHandler } from '../../middleware/security';
import { requireRole } from '../auth/auth.middleware';
import * as pages from './pages.service';

const visibilityInput = z.strictObject({ hidden: z.boolean() });

export function pagesRouter(): Router {
  const r = Router();
  const editors = requireRole('admin', 'editor');
  const key = (k: string) => {
    if (!pages.isPageKey(k)) throw new AppError('NOT_FOUND', 'Unknown page');
    return k;
  };
  r.get(
    '/settings',
    editors,
    asyncHandler(async (_req, res) => {
      ok(res, await pages.getSettings());
    }),
  );
  r.put(
    '/settings',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      ok(res, await pages.updateSettings(req, req.body));
    }),
  );
  r.get(
    '/pages',
    editors,
    asyncHandler(async (_req, res) => {
      ok(res, await pages.visibilityMap());
    }),
  );
  r.get(
    '/pages/:key',
    editors,
    asyncHandler(async (req, res) => {
      ok(res, await pages.getPage(key(param(req, 'key'))));
    }),
  );
  r.put(
    '/pages/:key',
    editors,
    asyncHandler(async (req, res) => {
      ok(res, await pages.updatePage(req, key(param(req, 'key')), req.body));
    }),
  );
  r.patch(
    '/pages/:key/visibility',
    editors,
    asyncHandler(async (req, res) => {
      await pages.setVisibility(req, key(param(req, 'key')), body(req, visibilityInput).hidden);
      noContent(res);
    }),
  );
  return r;
}
