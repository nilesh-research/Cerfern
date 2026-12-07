import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import helmet from 'helmet';
import { env } from '../config/env';
import { AppError } from '../lib/errors';
import { safeEqual, randomToken } from '../lib/crypto';

export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get('x-request-id');
  const id = incoming && /^[A-Za-z0-9._-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  req.id = id;
  res.setHeader('x-request-id', id);
  next();
};

/** The API serves JSON only, so the CSP is maximally strict. */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin' },
  crossOriginResourcePolicy: { policy: 'same-site' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  strictTransportSecurity: { maxAge: 63072000, includeSubDomains: true, preload: true },
  xFrameOptions: { action: 'deny' },
});
export const permissionsPolicy: RequestHandler = (_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  next();
};

/** Explicit CORS allowlist. In production the web app proxies same-origin, so this is normally empty. */
export const cors: RequestHandler = (req, res, next) => {
  const origin = req.get('origin');
  const allowed = new Set([env().WEB_ORIGIN, ...env().CORS_ORIGINS]);
  if (origin && allowed.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE');
      res.setHeader('Access-Control-Allow-Headers', 'content-type,x-csrf-token,x-request-id');
      res.setHeader('Access-Control-Max-Age', '600');
      res.status(204).end();
      return;
    }
  } else if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
};

export const noindex: RequestHandler = (_req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Cache-Control', 'no-store');
  next();
};

/* ---------- cookies ---------- */
export const cookieNames = () =>
  env().COOKIE_SECURE
    ? { access: '__Host-cf_at', refresh: '__Host-cf_rt', csrf: '__Host-cf_csrf' }
    : { access: 'cf_at', refresh: 'cf_rt', csrf: 'cf_csrf' };
export const baseCookie = () => ({ secure: env().COOKIE_SECURE, sameSite: 'strict' as const, path: '/' });

export function issueCsrf(res: Response): string {
  const token = randomToken(24);
  res.cookie(cookieNames().csrf, token, { ...baseCookie(), httpOnly: false, maxAge: 1000 * 60 * 60 * 12 });
  return token;
}

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Strict Origin / Fetch-Metadata check for any state-changing request. */
export function originCheck(req: Request): boolean {
  const allowed = new Set([env().WEB_ORIGIN, ...env().CORS_ORIGINS]);
  const origin = req.get('origin');
  // Same-origin by construction: the browser's Origin equals the scheme + host this request was sent to. This covers
  // every domain a Vercel deployment answers on (custom domain, *.vercel.app, preview URLs) without listing them.
  if (origin) return allowed.has(origin) || origin === `${req.protocol}://${req.get('host') ?? ''}`;
  const site = req.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  // Non-browser clients (no Origin, no Fetch-Metadata) are only allowed outside production (curl, tests).
  return env().NODE_ENV !== 'production' && env().NODE_ENV !== 'test' ? true : false;
}

export const requireSameOrigin: RequestHandler = (req, _res, next) => {
  if (SAFE.has(req.method)) {
    next();
    return;
  }
  if (!originCheck(req)) {
    next(new AppError('CSRF_FAILED', 'Request blocked: unexpected origin'));
    return;
  }
  next();
};

/** Double-submit CSRF token (cookie + header) on top of the Origin check. */
export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (SAFE.has(req.method)) {
    next();
    return;
  }
  if (!originCheck(req)) {
    next(new AppError('CSRF_FAILED', 'Request blocked: unexpected origin'));
    return;
  }
  const cookies = req.cookies as Record<string, string | undefined>;
  const cookie = cookies[cookieNames().csrf];
  const header = req.get('x-csrf-token');
  if (!cookie || !header || !safeEqual(cookie, header)) {
    next(new AppError('CSRF_FAILED', 'Your session form token expired. Refresh and try again.'));
    return;
  }
  next();
};

/** Reject Mongo operator keys ($...) and dotted keys anywhere in the JSON body or params (defence in depth on top of zod). */
function hasOperatorKey(v: unknown, depth = 0): boolean {
  if (depth > 20) return true;
  if (Array.isArray(v)) return v.some((x) => hasOperatorKey(x, depth + 1));
  if (v && typeof v === 'object') {
    for (const [k, val] of Object.entries(v)) {
      if (k.startsWith('$') || k.includes('.') || k === '__proto__' || k === 'constructor' || k === 'prototype') return true;
      if (hasOperatorKey(val, depth + 1)) return true;
    }
  }
  return false;
}
export const mongoSanitize: RequestHandler = (req, _res, next) => {
  if (hasOperatorKey(req.body) || hasOperatorKey(req.params) || hasOperatorKey(req.query)) {
    next(new AppError('BAD_REQUEST', 'Request contains forbidden keys'));
    return;
  }
  next();
};

/** HTTP parameter pollution guard: repeated scalar query params are rejected (arrays are only accepted where a schema asks for them). */
export const noParamPollution =
  (allowArrays: readonly string[] = []): RequestHandler =>
  (req, _res, next) => {
    for (const [k, v] of Object.entries(req.query)) {
      if (Array.isArray(v) && !allowArrays.includes(k)) {
        next(new AppError('BAD_REQUEST', `Parameter "${k}" was sent more than once`));
        return;
      }
    }
    next();
  };

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };
