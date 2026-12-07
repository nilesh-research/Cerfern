import type { Role } from '@cerfern/shared';
import '../../types';
import type { RequestHandler } from 'express';
import { AppError, forbidden, unauthenticated } from '../../lib/errors';
import { UserModel } from '../../models/system';
import { cookieNames } from '../../middleware/security';
import { verifyAccessToken } from './tokens';

/** Resolves the signed-in user from the access cookie. Token version + disabled flag are checked on every request. */
export const authenticate: RequestHandler = (req, _res, next) => {
  const token = (req.cookies as Record<string, string | undefined>)[cookieNames().access];
  if (!token) {
    next();
    return;
  }
  void (async () => {
    const claims = await verifyAccessToken(token);
    if (!claims) return;
    const u = await UserModel.findById(claims.sub)
      .select('email name role tokenVersion disabled totpEnabled mustChangePassword')
      .lean();
    if (!u || u.disabled || u.tokenVersion !== claims.tv) return;
    req.user = {
      id: String(u._id),
      email: u.email,
      name: u.name,
      role: u.role,
      totpEnabled: u.totpEnabled,
      mustChangePassword: u.mustChangePassword,
      sid: claims.sid,
    };
  })()
    .then(() => {
      next();
    })
    .catch(next);
};

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.user) {
    next(unauthenticated());
    return;
  }
  next();
};

/** Blocks everything except account endpoints until a forced password change is done. */
export const requirePasswordFresh: RequestHandler = (req, _res, next) => {
  if (req.user?.mustChangePassword) {
    next(new AppError('PASSWORD_CHANGE_REQUIRED', 'Please set a new password before continuing'));
    return;
  }
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) {
      next(unauthenticated());
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(forbidden());
      return;
    }
    next();
  };
