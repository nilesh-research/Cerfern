import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { backupRouter } from '../../src/server/modules/backup/backup.routes';
import { privacyRouter } from '../../src/server/modules/privacy/privacy.routes';
import { usersRouter } from '../../src/server/modules/users/users.routes';
import { errorHandler } from '../../src/server/middleware/errors';

/**
 * Regression: admin-only guards inside composable routers must be scoped to their own paths,
 * otherwise they leak onto every router mounted after them and lock editors out of content.
 */
function appAs(role: 'admin' | 'editor') {
  const app = express();
  app.use((req, _res, next) => {
    req.user = {
      id: '507f1f77bcf86cd799439011',
      email: 'e@example.test',
      name: 'E',
      role,
      totpEnabled: false,
      mustChangePassword: false,
      sid: 's',
    };
    next();
  });
  app.use(usersRouter());
  app.use(backupRouter());
  app.use(privacyRouter());
  app.get('/services', (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

describe('router-level role guards', () => {
  it('do not block editors from routes mounted later', async () => {
    const r = await request(appAs('editor')).get('/services');
    expect(r.status).toBe(200);
  });
  it.each([['/users'], ['/audit-logs'], ['/backup/export'], ['/privacy/erase-not-a-route']])(
    'still forbid editors on %s',
    async (path) => {
      const r = await request(appAs('editor')).get(path);
      expect(r.status).toBe(403);
    },
  );
});
