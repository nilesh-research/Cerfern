import {
  applicationSubmission,
  CV_MAX_BYTES_DEFAULT,
  leadSubmission,
  objectId,
  PAGE_KEYS,
  reviewVoteInput,
  type PageKey,
} from '@cerfern/shared';
import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';
import { ok, parse, param } from '../../lib/http';
import { formIpLimiter, formLimiter, uploadLimiter, voteIpLimiter, voteLimiter } from '../../middleware/rate-limit';
import { asyncHandler, requireSameOrigin } from '../../middleware/security';
import { submitApplication, submitLead } from './forms.service';
import { jobBySlug, pageBundle, siteInfo, sitemapData, voteOnReview } from './public.service';

const cacheable: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400');
  next();
};
/** Bots that fill the hidden "website" field get a fake success and nothing is stored. */
const honeypot: RequestHandler = (req, res, next) => {
  const b = req.body as { website?: unknown } | undefined;
  if (typeof b?.website === 'string' && b.website.length > 0) {
    res.status(202).json({ data: { ok: true }, meta: null });
    return;
  }
  next();
};
const slugParam = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(120);

export function publicRouter(): Router {
  const r = Router();
  const cv = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: env().CV_MAX_BYTES || CV_MAX_BYTES_DEFAULT, files: 1, fields: 12, fieldSize: 8 * 1024 },
  });

  r.get(
    '/site',
    cacheable,
    asyncHandler(async (_req, res) => {
      ok(res, await siteInfo());
    }),
  );
  r.get(
    '/pages/:key',
    cacheable,
    asyncHandler(async (req, res) => {
      const k = param(req, 'key');
      if (!(PAGE_KEYS as readonly string[]).includes(k)) throw new AppError('NOT_FOUND', 'Page not found');
      ok(res, await pageBundle(k as PageKey));
    }),
  );
  r.get(
    '/jobs/:slug',
    cacheable,
    asyncHandler(async (req, res) => {
      ok(res, await jobBySlug(parse(slugParam, param(req, 'slug'))));
    }),
  );
  r.get(
    '/sitemap',
    cacheable,
    asyncHandler(async (_req, res) => {
      ok(res, await sitemapData());
    }),
  );

  r.post(
    '/leads',
    requireSameOrigin,
    formIpLimiter(),
    formLimiter(),
    honeypot,
    asyncHandler(async (req, res) => {
      const input = parse(leadSubmission, req.body);
      ok(res, await submitLead(req, input), 201);
    }),
  );
  r.post(
    '/applications',
    requireSameOrigin,
    formIpLimiter(),
    uploadLimiter(),
    cv.single('cv'),
    honeypot,
    formLimiter(),
    asyncHandler(async (req, res) => {
      const input = parse(applicationSubmission, req.body);
      ok(res, await submitApplication(req, input, req.file), 201);
    }),
  );
  r.post(
    '/reviews/:id/helpful',
    requireSameOrigin,
    voteIpLimiter(),
    voteLimiter(),
    asyncHandler(async (req, res) => {
      const id = parse(objectId, param(req, 'id'));
      await voteOnReview(id, parse(reviewVoteInput, req.body).helpful);
      res.status(202).json({ data: { ok: true }, meta: null });
    }),
  );
  return r;
}
