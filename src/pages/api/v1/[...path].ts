import type { IncomingMessage, ServerResponse } from 'node:http';
import type { NextApiRequest, NextApiResponse } from 'next';
import { waitUntil } from '@vercel/functions';
import { createApp } from '@/server/app';
import { env } from '@/server/config/env';
import { ensureDb } from '@/server/db/connect';
import { mediaKeyFromPath, sendMedia } from '@/server/modules/files/files.routes';
import { maybeRunMaintenance } from '@/server/jobs/maintenance';
import { logger } from '@/server/lib/logger';
import { ensureReady } from '@/server/setup';

/**
 * The whole REST API (Express) runs inside this one Next.js API route, so the site, the admin and the API deploy
 * together as a single Vercel project. Express parses bodies itself, and its own error handler answers.
 */
export const config = {
  api: { bodyParser: false, externalResolver: true, responseLimit: false },
  // Vercel: keep the default region close to the database; uploads and Argon2 hashing need a little headroom.
  maxDuration: 30,
};

let app: ReturnType<typeof createApp> | undefined;

/** Next adds Pages Router helpers as own properties; remove them so Express's own request/response API applies. */
const NEXT_RES_HELPERS = [
  'status',
  'send',
  'json',
  'redirect',
  'setDraftMode',
  'setPreviewData',
  'clearPreviewData',
  'revalidate',
];
const NEXT_REQ_HELPERS = ['query', 'cookies', 'previewData', 'preview', 'draftMode', 'body'];

function unwrap(req: NextApiRequest, res: NextApiResponse): [IncomingMessage, ServerResponse] {
  for (const k of NEXT_RES_HELPERS) Reflect.deleteProperty(res, k);
  for (const k of NEXT_REQ_HELPERS) Reflect.deleteProperty(req, k);
  return [req, res];
}

export default async function handler(req: NextApiRequest, res: NextApiResponse): Promise<void> {
  const [rawReq, rawRes] = unwrap(req, res);
  const url = rawReq.url ?? '/';
  // Public images (`/media/*`, rewritten here by next.config.ts) skip Express: they are streamed straight from
  // GridFS, which also works for the in-process requests Next.js makes when it optimises an image.
  if (/^\/(api\/v1\/files\/)?media\//.test(url) && env().STORAGE_DRIVER === 'gridfs') {
    try {
      await ensureDb();
      await sendMedia(rawReq.method ?? 'GET', rawReq.headers['if-none-match'], mediaKeyFromPath(url), rawRes);
    } catch (err) {
      logger.error({ err }, 'media request failed');
      if (!rawRes.headersSent) {
        rawRes.statusCode = 503;
        rawRes.setHeader('cache-control', 'no-store');
      }
      rawRes.end();
    }
    return;
  }
  const isHealth = /^\/api\/v1\/healthz\b/.test(url);
  if (!isHealth) {
    try {
      await ensureReady();
    } catch (err) {
      logger.error({ err }, 'database unavailable');
      rawRes.statusCode = 503;
      rawRes.setHeader('content-type', 'application/json');
      rawRes.setHeader('cache-control', 'no-store');
      rawRes.setHeader('retry-after', '10');
      rawRes.end(
        JSON.stringify({
          error: {
            code: 'UNAVAILABLE',
            message: 'The site cannot reach its database or is missing settings. Open /api/setup-status for details.',
          },
        }),
      );
      return;
    }
  }
  if (!isHealth)
    waitUntil(
      maybeRunMaintenance().catch((err: unknown) => {
        logger.warn({ err }, 'maintenance check failed');
      }),
    );
  app ??= createApp();
  const express = app;
  await new Promise<void>((resolve) => {
    rawRes.once('finish', resolve);
    rawRes.once('close', resolve);
    express(rawReq as Parameters<typeof express>[0], rawRes as Parameters<typeof express>[1]);
  });
}
