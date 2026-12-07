import type { ServerResponse } from 'node:http';
import { Router } from 'express';
import { AppError, notFound } from '../../lib/errors';
import { findFile, openFile, verifyPrivateToken, type BucketName, type StoredFile } from '../../lib/gridfs-storage';
import { asyncHandler } from '../../middleware/security';

const IMMUTABLE = 'public, max-age=31536000, immutable';

/** Minimal response surface, so the same code serves Express and plain Node / Next.js responses. */
type Sink = Pick<ServerResponse, 'setHeader' | 'end' | 'once' | 'destroy'> & {
  statusCode: number;
  headersSent: boolean;
} & NodeJS.WritableStream;

function stream(res: Sink, name: BucketName, file: StoredFile): Promise<void> {
  return new Promise((resolve, reject) => {
    const src = openFile(name, file.id);
    src.on('error', (err: unknown) => {
      const error = err instanceof Error ? err : new Error(String(err));
      if (res.headersSent) res.destroy(error);
      reject(error);
    });
    res.once('finish', resolve);
    res.once('close', resolve);
    src.pipe(res);
  });
}

/** Key from a `/media/<key>` request path (query string ignored). */
export function mediaKeyFromPath(path: string): string {
  const raw = path.split('?')[0] ?? '';
  try {
    return decodeURIComponent(raw.replace(/^\/(api\/v1\/files\/)?media\//, ''));
  } catch {
    return '';
  }
}

/**
 * Stream a public image. Keys are unique per upload, so responses are immutable and the CDN keeps them.
 * Works on any Node response, including the in-process requests Next.js makes when optimising images.
 */
export async function sendMedia(method: string, ifNoneMatch: string | undefined, key: string, res: Sink): Promise<void> {
  const file = await findFile('media', key);
  if (!file) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: { code: 'NOT_FOUND', message: 'File not found' } }));
    return;
  }
  const etag = `"${file.id.toHexString()}"`;
  res.setHeader('Cache-Control', IMMUTABLE);
  res.setHeader('CDN-Cache-Control', IMMUTABLE);
  res.setHeader('ETag', etag);
  res.setHeader('Last-Modified', file.uploadDate.toUTCString());
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (ifNoneMatch === etag) {
    res.statusCode = 304;
    res.end();
    return;
  }
  res.statusCode = 200;
  res.setHeader('Content-Type', file.contentType);
  res.setHeader('Content-Length', String(file.length));
  if (method === 'HEAD') {
    res.end();
    return;
  }
  await stream(res, 'media', file);
}

/**
 * Serves files kept in GridFS (STORAGE_DRIVER=gridfs).
 *  - GET /media/<key>: public images (see sendMedia).
 *  - GET /private/<token>: CVs, only through a signed link that expires after a minute (issued to signed-in admins).
 */
export function filesRouter(): Router {
  const r = Router();
  r.get(
    '/media/*key',
    asyncHandler(async (req, res) => {
      const parts = (req.params as { key?: string[] }).key ?? [];
      await sendMedia(req.method, req.get('if-none-match'), parts.join('/'), res);
    }),
  );
  r.get(
    '/private/:token',
    asyncHandler(async (req, res) => {
      const grant = verifyPrivateToken(String(req.params.token));
      if (!grant) throw new AppError('FORBIDDEN', 'This download link has expired. Open the CV again from the inbox.');
      const file = await findFile('private', grant.key);
      if (!file) throw notFound('File');
      const name = (grant.downloadName || file.downloadName || 'download').replace(/[^\w.\- ]/g, '_');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Type', file.contentType);
      res.setHeader('Content-Length', String(file.length));
      res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      await stream(res, 'private', file);
    }),
  );
  return r;
}
