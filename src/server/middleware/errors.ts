import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppError, validationError } from '../lib/errors';
import { logger } from '../lib/logger';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } });
};

interface MaybeHttpError {
  status?: number;
  type?: string;
  code?: number | string;
}

/** Central error handler: never leaks stack traces or internal messages. */
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  let e: AppError;
  if (err instanceof AppError) e = err;
  else if (err instanceof ZodError) e = validationError(err);
  else if (err instanceof multer.MulterError) {
    e =
      err.code === 'LIMIT_FILE_SIZE'
        ? new AppError('PAYLOAD_TOO_LARGE', 'That file is too large')
        : new AppError('BAD_REQUEST', 'Upload rejected');
  } else {
    const m = err as MaybeHttpError;
    if (m.type === 'entity.too.large') e = new AppError('PAYLOAD_TOO_LARGE', 'Request body is too large');
    else if (m.type === 'entity.parse.failed') e = new AppError('BAD_REQUEST', 'Malformed JSON');
    else if (m.code === 11000) e = new AppError('CONFLICT', 'That value is already in use');
    else {
      logger.error({ err, reqId: req.id, path: req.path }, 'unhandled error');
      e = new AppError('INTERNAL', 'Something went wrong. Please try again.');
    }
  }
  if (e.status >= 500) res.setHeader('Cache-Control', 'no-store');
  res.status(e.status).json({ error: { code: e.code, message: e.message, ...(e.fields ? { fields: e.fields } : {}) } });
};
