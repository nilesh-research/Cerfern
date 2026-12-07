import { bulkInput, isResourceKey, reorderInput, type ResourceKey } from '@cerfern/shared';
import { Router, type Request } from 'express';
import { AppError } from '../../lib/errors';
import { body, noContent, ok, okList, param } from '../../lib/http';
import { asyncHandler } from '../../middleware/security';
import { requireRole } from '../auth/auth.middleware';
import { contentService } from './content.service';

function resource(req: Request): ResourceKey {
  const k = param(req, 'resource');
  if (!isResourceKey(k)) throw new AppError('NOT_FOUND', 'Unknown resource');
  return k;
}
/** Redirect rules can hijack traffic, so only admins manage them. */
const guardRedirects = (req: Request) => {
  if (resource(req) === 'redirects' && req.user?.role !== 'admin')
    throw new AppError('FORBIDDEN', 'Only admins can manage redirects');
};

export function contentRouter(): Router {
  const r = Router();
  const editors = requireRole('admin', 'editor');
  r.get(
    '/:resource',
    editors,
    asyncHandler(async (req, res) => {
      const { data, meta } = await contentService.list(resource(req), req.query);
      okList(res, data, meta);
    }),
  );
  r.get(
    '/:resource/all',
    editors,
    asyncHandler(async (req, res) => {
      ok(res, await contentService.all(resource(req)));
    }),
  );
  r.patch(
    '/:resource/reorder',
    editors,
    asyncHandler(async (req, res) => {
      guardRedirects(req);
      await contentService.reorder(req, resource(req), body(req, reorderInput).ids);
      noContent(res);
    }),
  );
  r.post(
    '/:resource/bulk',
    editors,
    asyncHandler(async (req, res) => {
      guardRedirects(req);
      const b = body(req, bulkInput);
      if (b.action === 'delete' && req.user?.role !== 'admin') throw new AppError('FORBIDDEN', 'Only admins can bulk delete');
      ok(res, await contentService.bulk(req, resource(req), b));
    }),
  );
  r.get(
    '/:resource/:id',
    editors,
    asyncHandler(async (req, res) => {
      ok(res, await contentService.get(resource(req), param(req, 'id')));
    }),
  );
  r.post(
    '/:resource',
    editors,
    asyncHandler(async (req, res) => {
      guardRedirects(req);
      ok(res, await contentService.create(req, resource(req), req.body), 201);
    }),
  );
  r.put(
    '/:resource/:id',
    editors,
    asyncHandler(async (req, res) => {
      guardRedirects(req);
      ok(res, await contentService.update(req, resource(req), param(req, 'id'), req.body));
    }),
  );
  r.delete(
    '/:resource/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      await contentService.remove(req, resource(req), param(req, 'id'));
      noContent(res);
    }),
  );
  return r;
}
