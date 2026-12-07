import { INVOICE_BODY_LIMIT, invoiceBulkInput } from '@cerfern/shared';
import express, { Router } from 'express';
import { body, noContent, ok, okList, param } from '../../lib/http';
import { asyncHandler, mongoSanitize } from '../../middleware/security';
import { requireRole } from '../auth/auth.middleware';
import { invoicesService } from './invoices.service';

export const INVOICES_PATH = '/api/v1/admin/invoices';

/**
 * Invoices & quotations - admins only (prices, client and bank details).
 * Documents embed images, so these routes parse JSON themselves with a larger limit, and only after the
 * caller has been authenticated (the app-wide 100 KB parser skips this path).
 */
export function invoicesRouter(): Router {
  const r = Router();
  r.use('/invoices', requireRole('admin'), express.json({ limit: INVOICE_BODY_LIMIT, strict: true }), mongoSanitize);

  r.get(
    '/invoices',
    asyncHandler(async (req, res) => {
      const { data, meta } = await invoicesService.list(req.query);
      okList(res, data, meta);
    }),
  );
  r.get(
    '/invoices/stats',
    asyncHandler(async (req, res) => {
      ok(res, await invoicesService.stats(req.query));
    }),
  );
  r.get(
    '/invoices/next-number',
    asyncHandler(async (req, res) => {
      ok(res, await invoicesService.peekNumber(req.query));
    }),
  );
  r.get(
    '/invoices/profile',
    asyncHandler(async (_req, res) => {
      ok(res, await invoicesService.getProfile());
    }),
  );
  r.put(
    '/invoices/profile',
    asyncHandler(async (req, res) => {
      ok(res, { profile: await invoicesService.updateProfile(req, req.body), saved: true });
    }),
  );
  r.post(
    '/invoices',
    asyncHandler(async (req, res) => {
      ok(res, await invoicesService.create(req, req.body), 201);
    }),
  );
  r.post(
    '/invoices/bulk',
    asyncHandler(async (req, res) => {
      const b = body(req, invoiceBulkInput);
      ok(res, await invoicesService.bulk(req, b.ids, b.action, b.status));
    }),
  );
  r.get(
    '/invoices/:id',
    asyncHandler(async (req, res) => {
      ok(res, await invoicesService.get(param(req, 'id')));
    }),
  );
  r.put(
    '/invoices/:id',
    asyncHandler(async (req, res) => {
      ok(res, await invoicesService.update(req, param(req, 'id'), req.body));
    }),
  );
  r.post(
    '/invoices/:id/duplicate',
    asyncHandler(async (req, res) => {
      ok(res, await invoicesService.duplicate(req, param(req, 'id'), req.body), 201);
    }),
  );
  r.post(
    '/invoices/:id/convert',
    asyncHandler(async (req, res) => {
      ok(res, await invoicesService.convert(req, param(req, 'id'), req.body), 201);
    }),
  );
  r.delete(
    '/invoices/:id',
    asyncHandler(async (req, res) => {
      await invoicesService.remove(req, param(req, 'id'));
      noContent(res);
    }),
  );
  return r;
}
