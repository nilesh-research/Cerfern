import cookieParser from 'cookie-parser';
import express, { Router } from 'express';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { dbReady } from './db/connect';
import { logger } from './lib/logger';
import { errorHandler, notFoundHandler } from './middleware/errors';
import { globalLimiter } from './middleware/rate-limit';
import {
  cors,
  csrfProtection,
  mongoSanitize,
  noindex,
  noParamPollution,
  permissionsPolicy,
  requestId,
  securityHeaders,
} from './middleware/security';
import { authenticate, requireAuth, requirePasswordFresh } from './modules/auth/auth.middleware';
import { authRouter } from './modules/auth/auth.routes';
import { backupRouter } from './modules/backup/backup.routes';
import { contentRouter } from './modules/content/content.routes';
import { dashboardRouter } from './modules/dashboard/dashboard.routes';
import { filesRouter } from './modules/files/files.routes';
import { inboxRouter } from './modules/inbox/inbox.routes';
import { INVOICES_PATH, invoicesRouter } from './modules/invoices/invoices.routes';
import { mediaRouter } from './modules/media/media.routes';
import { pagesRouter } from './modules/pages/pages.routes';
import { privacyRouter } from './modules/privacy/privacy.routes';
import { publicRouter } from './modules/public/public.routes';
import { usersRouter } from './modules/users/users.routes';
import { buildOpenApi } from './openapi';
import './types';

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env().TRUST_PROXY);
  app.set('query parser', 'simple');
  app.set('json escape', true);

  app.use(requestId);
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => (req as express.Request).id,
      autoLogging: { ignore: (req) => /^(\/api\/v1)?\/(healthz|readyz)$/.test(req.url) },
    }),
  );
  app.use(securityHeaders);
  app.use(permissionsPolicy);
  app.use(cors);

  app.get(['/healthz', '/api/v1/healthz'], (_req, res) => {
    res.json({ status: 'ok' });
  });
  app.get(['/readyz', '/api/v1/readyz'], (_req, res) => {
    void dbReady().then((ready) => {
      res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not-ready' });
    });
  });

  // Uploaded files kept in GridFS. Mounted before the rate limiter: public images are cached by the CDN and browsers.
  app.use('/api/v1/files', filesRouter());

  app.use(globalLimiter());
  // Invoice documents embed images: their routes parse JSON with a larger limit, after authentication.
  const json = express.json({ limit: '100kb', strict: true });
  app.use((req, res, next) => {
    if (req.path === INVOICES_PATH || req.path.startsWith(`${INVOICES_PATH}/`)) {
      next();
      return;
    }
    json(req, res, next);
  });
  app.use(express.urlencoded({ extended: false, limit: '20kb', parameterLimit: 50 }));
  app.use(cookieParser());
  app.use(mongoSanitize);
  app.use(noParamPollution());

  const v1 = Router();
  v1.use('/public', publicRouter());
  v1.use('/auth', authenticate, authRouter());

  const admin = Router();
  admin.use(noindex, authenticate, requireAuth, requirePasswordFresh, csrfProtection);
  admin.use(dashboardRouter());
  admin.use(pagesRouter());
  admin.use(inboxRouter());
  admin.use(mediaRouter());
  admin.use(usersRouter());
  admin.use(backupRouter());
  admin.use(privacyRouter());
  admin.use(invoicesRouter());
  admin.use(contentRouter());
  v1.use('/admin', admin);

  if (env().NODE_ENV !== 'production') {
    v1.get('/openapi.json', (_req, res) => {
      res.json(buildOpenApi());
    });
  }
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
