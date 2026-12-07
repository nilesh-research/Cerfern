import { Router } from 'express';
import {
  changePasswordInput,
  loginInput,
  resetConfirmInput,
  resetRequestInput,
  totpDisableInput,
  totpVerifyInput,
} from '@cerfern/shared';
import { body, noContent, ok, param } from '../../lib/http';
import { asyncHandler, csrfProtection, issueCsrf, noindex } from '../../middleware/security';
import { authIpLimiter, authLimiter } from '../../middleware/rate-limit';
import { requireAuth } from './auth.middleware';
import * as auth from './auth.service';

export function authRouter(): Router {
  const r = Router();
  r.use(noindex);
  r.get('/csrf', (_req, res) => {
    ok(res, { token: issueCsrf(res) });
  });
  r.use(csrfProtection);
  r.post(
    '/login',
    authIpLimiter(),
    authLimiter(),
    asyncHandler(async (req, res) => {
      const user = await auth.login(req, res, body(req, loginInput));
      issueCsrf(res);
      ok(res, user);
    }),
  );
  r.post(
    '/refresh',
    authIpLimiter(),
    asyncHandler(async (req, res) => {
      ok(res, await auth.refresh(req, res));
    }),
  );
  r.post(
    '/logout',
    asyncHandler(async (req, res) => {
      await auth.logout(req, res);
      noContent(res);
    }),
  );
  r.post(
    '/password-reset/request',
    authIpLimiter(),
    authLimiter(),
    asyncHandler(async (req, res) => {
      await auth.requestReset(req, body(req, resetRequestInput).email);
      res.status(202).json({ data: { ok: true }, meta: null });
    }),
  );
  r.post(
    '/password-reset/confirm',
    authIpLimiter(),
    asyncHandler(async (req, res) => {
      const input = body(req, resetConfirmInput);
      await auth.confirmReset(req, input.token, input.newPassword);
      noContent(res);
    }),
  );

  r.use(requireAuth);
  r.get('/me', (req, res) => {
    ok(res, req.user);
  });
  r.post(
    '/logout-all',
    asyncHandler(async (req, res) => {
      await auth.logoutAll(req, res);
      noContent(res);
    }),
  );
  r.post(
    '/password',
    authLimiter(),
    asyncHandler(async (req, res) => {
      const input = body(req, changePasswordInput);
      ok(res, await auth.changePassword(req, res, input.currentPassword, input.newPassword));
    }),
  );
  r.post(
    '/2fa/setup',
    asyncHandler(async (req, res) => {
      ok(res, await auth.beginTotp(req));
    }),
  );
  r.post(
    '/2fa/enable',
    asyncHandler(async (req, res) => {
      ok(res, { recoveryCodes: await auth.enableTotp(req, body(req, totpVerifyInput).code) });
    }),
  );
  r.post(
    '/2fa/disable',
    asyncHandler(async (req, res) => {
      await auth.disableTotp(req, body(req, totpDisableInput).password);
      noContent(res);
    }),
  );
  r.get(
    '/sessions',
    asyncHandler(async (req, res) => {
      ok(res, await auth.listSessions(req));
    }),
  );
  r.delete(
    '/sessions/:id',
    asyncHandler(async (req, res) => {
      await auth.revokeSession(req, param(req, 'id'));
      noContent(res);
    }),
  );
  return r;
}
