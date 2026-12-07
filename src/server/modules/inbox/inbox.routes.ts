import { Router } from 'express';
import { z } from 'zod';
import { body, noContent, ok, okList, param } from '../../lib/http';
import { asyncHandler } from '../../middleware/security';
import { requireRole } from '../auth/auth.middleware';
import { inboxService } from './inbox.service';

const bulk = z.strictObject({
  ids: z
    .array(z.string().regex(/^[a-f0-9]{24}$/))
    .min(1)
    .max(500),
  action: z.enum(['delete', 'setStatus']),
  status: z.string().max(40).optional(),
});

export function inboxRouter(): Router {
  const r = Router();
  const editors = requireRole('admin', 'editor');
  for (const k of ['leads', 'applications'] as const) {
    r.get(
      `/${k}`,
      editors,
      asyncHandler(async (req, res) => {
        const { data, meta } = await inboxService.list(k, req.query);
        okList(res, data, meta);
      }),
    );
    r.get(
      `/${k}/counts`,
      editors,
      asyncHandler(async (_req, res) => {
        ok(res, await inboxService.counts(k));
      }),
    );
    r.get(
      `/${k}/export.csv`,
      editors,
      asyncHandler(async (req, res) => {
        await inboxService.exportCsv(k, req.query, res);
      }),
    );
    r.post(
      `/${k}/bulk`,
      editors,
      asyncHandler(async (req, res) => {
        const b = body(req, bulk);
        ok(res, await inboxService.bulk(req, k, b.ids, b.action, b.status));
      }),
    );
    r.get(
      `/${k}/:id`,
      editors,
      asyncHandler(async (req, res) => {
        ok(res, await inboxService.get(k, param(req, 'id')));
      }),
    );
    r.patch(
      `/${k}/:id`,
      editors,
      asyncHandler(async (req, res) => {
        ok(res, await inboxService.update(req, k, param(req, 'id'), req.body));
      }),
    );
    r.delete(
      `/${k}/:id`,
      requireRole('admin'),
      asyncHandler(async (req, res) => {
        await inboxService.remove(req, k, param(req, 'id'));
        noContent(res);
      }),
    );
  }
  r.get(
    '/applications/:id/cv',
    editors,
    asyncHandler(async (req, res) => {
      ok(res, await inboxService.cvLink(req, param(req, 'id')));
    }),
  );
  return r;
}
