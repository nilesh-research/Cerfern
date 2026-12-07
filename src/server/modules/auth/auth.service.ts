import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import type { SessionUser } from '@cerfern/shared';
import { env } from '../../config/env';
import {
  decryptField,
  decryptFieldWithStatus,
  encryptField,
  FieldKeyMismatchError,
  hashIp,
  randomToken,
  sha256,
} from '../../lib/crypto';
import { AppError, unauthenticated } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { PasswordResetModel, SessionModel, UserModel, type UserDoc } from '../../models/system';
import { baseCookie, cookieNames } from '../../middleware/security';
import { audit } from '../audit/audit.service';
import { enqueueMail } from '../mail/mail.service';
import { passwordResetMail } from '../mail/templates';
import { assertPasswordPolicy, hashPassword, verifyPassword } from './passwords';
import { signAccessToken } from './tokens';
import { op } from '../../db/trusted';

const MAX_FAILS = 5;
const BASE_LOCK_MS = 15 * 60_000;
const GENERIC = 'Email or password is incorrect';

export function toSessionUser(u: UserDoc): SessionUser {
  return {
    id: String(u._id),
    email: u.email,
    name: u.name,
    role: u.role,
    totpEnabled: u.totpEnabled,
    mustChangePassword: u.mustChangePassword,
  };
}

function setAuthCookies(res: Response, access: string, refresh: string): void {
  const names = cookieNames();
  res.cookie(names.access, access, { ...baseCookie(), httpOnly: true, maxAge: env().ACCESS_TOKEN_TTL_SECONDS * 1000 });
  res.cookie(names.refresh, refresh, { ...baseCookie(), httpOnly: true, maxAge: env().REFRESH_TOKEN_TTL_DAYS * 86400_000 });
}
export function clearAuthCookies(res: Response): void {
  const names = cookieNames();
  res.clearCookie(names.access, { ...baseCookie(), httpOnly: true });
  res.clearCookie(names.refresh, { ...baseCookie(), httpOnly: true });
}

async function startSession(req: Request, res: Response, u: UserDoc, familyId = randomToken(16)): Promise<void> {
  const refresh = randomToken(48);
  const session = await SessionModel.create({
    userId: u._id,
    familyId,
    tokenHash: sha256(refresh),
    expiresAt: new Date(Date.now() + env().REFRESH_TOKEN_TTL_DAYS * 86400_000),
    userAgent: (req.get('user-agent') ?? '').slice(0, 300),
    ipHash: hashIp(req.ip),
  });
  const access = await signAccessToken({ sub: String(u._id), role: u.role, tv: u.tokenVersion, sid: String(session._id) });
  setAuthCookies(res, access, refresh);
}

async function registerFailure(req: Request, u: UserDoc): Promise<void> {
  u.failedLogins += 1;
  if (u.failedLogins >= MAX_FAILS) {
    // Progressive lockout: 15 min, 30 min, 60 min ... capped at 24 h.
    const ms = Math.min(BASE_LOCK_MS * 2 ** u.lockouts, 24 * 3600_000);
    u.lockedUntil = new Date(Date.now() + ms);
    u.lockouts += 1;
    u.failedLogins = 0;
    await audit(req, {
      action: 'auth.locked',
      actorId: String(u._id),
      actorEmail: u.email,
      meta: { minutes: Math.round(ms / 60000) },
    });
  }
  await u.save();
}

export async function login(
  req: Request,
  res: Response,
  input: { email: string; password: string; totp?: string | undefined },
): Promise<SessionUser> {
  const u = await UserModel.findOne({ email: input.email }).select('+passwordHash +totpSecret +recoveryCodes');
  const valid = await verifyPassword(u?.passwordHash, input.password);
  if (!u || u.disabled) {
    await audit(req, { action: 'auth.login_failed', actorEmail: input.email, meta: { reason: 'unknown_or_disabled' } });
    throw new AppError('UNAUTHENTICATED', GENERIC);
  }
  if (u.lockedUntil && u.lockedUntil > new Date()) {
    await audit(req, { action: 'auth.login_failed', actorId: String(u._id), actorEmail: u.email, meta: { reason: 'locked' } });
    throw new AppError('LOCKED', 'Too many failed attempts. Try again later or reset your password.');
  }
  if (!valid) {
    await registerFailure(req, u);
    await audit(req, { action: 'auth.login_failed', actorId: String(u._id), actorEmail: u.email, meta: { reason: 'password' } });
    throw new AppError('UNAUTHENTICATED', GENERIC);
  }
  if (u.totpEnabled) {
    if (!input.totp) throw new AppError('TOTP_REQUIRED', 'Enter the 6-digit code from your authenticator app');
    const okCode = await checkSecondFactor(u, input.totp);
    if (!okCode) {
      await registerFailure(req, u);
      await audit(req, { action: 'auth.login_failed', actorId: String(u._id), actorEmail: u.email, meta: { reason: 'totp' } });
      throw new AppError('UNAUTHENTICATED', 'That code is not valid');
    }
  }
  u.failedLogins = 0;
  u.lockouts = 0;
  u.lockedUntil = null;
  u.lastLoginAt = new Date();
  await u.save();
  await startSession(req, res, u);
  await audit(req, { action: 'auth.login', actorId: String(u._id), actorEmail: u.email });
  return toSessionUser(u);
}

export const TOTP_KEY_CHANGED =
  "Your authenticator codes can no longer be checked because the site's encryption key (APP_SECRET) changed after you set up two-factor authentication. Sign in with one of your recovery codes instead, then turn two-factor off and on again under Account.";

async function checkSecondFactor(u: UserDoc, code: string): Promise<boolean> {
  if (/^\d{6}$/.test(code) && u.totpSecret) {
    let secret: { plain: string; stale: boolean };
    try {
      secret = decryptFieldWithStatus(u.totpSecret);
    } catch (err) {
      if (err instanceof FieldKeyMismatchError) {
        logger.error({ userId: String(u._id) }, 'TOTP secret cannot be decrypted: APP_SECRET / FIELD_ENCRYPTION_KEY changed');
        throw new AppError('TOTP_KEY_CHANGED', TOTP_KEY_CHANGED);
      }
      throw err;
    }
    const r = await verifyTotp({ secret: secret.plain, token: code, epochTolerance: 30 });
    // Written with a retired key (PREVIOUS_APP_SECRETS): move it to the current key; saved with the login.
    if (r.valid && secret.stale) u.totpSecret = encryptField(secret.plain);
    return r.valid;
  }
  const h = sha256(code.toLowerCase());
  const idx = u.recoveryCodes.indexOf(h);
  if (idx === -1) return false;
  u.recoveryCodes.splice(idx, 1);
  return true;
}

export async function refresh(req: Request, res: Response): Promise<SessionUser> {
  const token = (req.cookies as Record<string, string | undefined>)[cookieNames().refresh];
  if (!token) throw unauthenticated();
  const s = await SessionModel.findOne({ tokenHash: sha256(token) });
  if (!s) {
    clearAuthCookies(res);
    throw unauthenticated();
  }
  if (s.revokedAt || s.replacedAt) {
    // Refresh-token reuse: someone replayed an old token. Kill the whole family.
    await SessionModel.updateMany({ familyId: s.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
    await audit(req, { action: 'auth.refresh_reuse', actorId: String(s.userId), meta: { familyId: s.familyId } });
    clearAuthCookies(res);
    throw unauthenticated('Your session ended. Please sign in again.');
  }
  if (s.expiresAt < new Date()) {
    clearAuthCookies(res);
    throw unauthenticated();
  }
  const u = await UserModel.findById(s.userId);
  if (!u || u.disabled) {
    clearAuthCookies(res);
    throw unauthenticated();
  }
  s.replacedAt = new Date();
  s.lastUsedAt = new Date();
  await s.save();
  await startSession(req, res, u, s.familyId);
  return toSessionUser(u);
}

export async function logout(req: Request, res: Response): Promise<void> {
  const token = (req.cookies as Record<string, string | undefined>)[cookieNames().refresh];
  if (token) {
    const s = await SessionModel.findOne({ tokenHash: sha256(token) });
    if (s) await SessionModel.updateMany({ familyId: s.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
  }
  clearAuthCookies(res);
  if (req.user) await audit(req, { action: 'auth.logout' });
}

export async function logoutAll(req: Request, res: Response): Promise<void> {
  const id = req.user?.id;
  if (!id) throw unauthenticated();
  await UserModel.updateOne({ _id: id }, { $inc: { tokenVersion: 1 } });
  await SessionModel.updateMany({ userId: id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  clearAuthCookies(res);
  await audit(req, { action: 'auth.logout_all' });
}

export async function changePassword(
  req: Request,
  res: Response,
  currentPassword: string,
  newPassword: string,
): Promise<SessionUser> {
  const u = await UserModel.findById(req.user?.id).select('+passwordHash');
  if (!u) throw unauthenticated();
  if (!(await verifyPassword(u.passwordHash, currentPassword))) {
    throw new AppError('VALIDATION_FAILED', 'Current password is incorrect', {
      currentPassword: 'Current password is incorrect',
    });
  }
  if (currentPassword === newPassword)
    throw new AppError('VALIDATION_FAILED', 'Choose a different password', { newPassword: 'Choose a different password' });
  await assertPasswordPolicy(newPassword, [u.email.split('@')[0] ?? '', u.name]);
  u.passwordHash = await hashPassword(newPassword);
  u.mustChangePassword = false;
  u.tokenVersion += 1;
  await u.save();
  await SessionModel.updateMany({ userId: u._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  await startSession(req, res, u);
  await audit(req, { action: 'auth.password_changed' });
  return toSessionUser(u);
}

export async function requestReset(req: Request, email: string): Promise<void> {
  const u = await UserModel.findOne({ email, disabled: false });
  await audit(req, { action: 'auth.password_reset_requested', actorEmail: email, meta: { known: Boolean(u) } });
  if (!u) return;
  const token = randomToken(32);
  await PasswordResetModel.create({ userId: u._id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60_000) });
  const link = `${env().WEB_ORIGIN}/admin/reset-password?token=${encodeURIComponent(token)}`;
  const m = passwordResetMail(link);
  await enqueueMail({ to: u.email, ...m });
}

export async function confirmReset(req: Request, token: string, newPassword: string): Promise<void> {
  const r = await PasswordResetModel.findOneAndUpdate(
    { tokenHash: sha256(token), usedAt: null, expiresAt: op({ $gt: new Date() }) },
    { $set: { usedAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!r) throw new AppError('BAD_REQUEST', 'This reset link is invalid or has expired');
  const u = await UserModel.findById(r.userId).select('+passwordHash');
  if (!u) throw new AppError('BAD_REQUEST', 'This reset link is invalid or has expired');
  await assertPasswordPolicy(newPassword, [u.email.split('@')[0] ?? '', u.name]);
  u.passwordHash = await hashPassword(newPassword);
  u.tokenVersion += 1;
  u.mustChangePassword = false;
  u.failedLogins = 0;
  u.lockedUntil = null;
  await u.save();
  await SessionModel.updateMany({ userId: u._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
  await audit(req, { action: 'auth.password_reset', actorId: String(u._id), actorEmail: u.email });
}

/* ---------- TOTP 2FA ---------- */
export async function beginTotp(req: Request): Promise<{ secret: string; uri: string }> {
  const u = await UserModel.findById(req.user?.id).select('+totpSecret');
  if (!u) throw unauthenticated();
  if (u.totpEnabled) throw new AppError('CONFLICT', 'Two-factor authentication is already on');
  const secret = generateSecret();
  u.totpSecret = encryptField(secret);
  await u.save();
  return { secret, uri: generateURI({ issuer: 'Cerfern Admin', label: u.email, secret }) };
}

export async function enableTotp(req: Request, code: string): Promise<string[]> {
  const u = await UserModel.findById(req.user?.id).select('+totpSecret +recoveryCodes');
  if (!u?.totpSecret) throw new AppError('BAD_REQUEST', 'Start two-factor setup first');
  const r = await verifyTotp({ secret: decryptField(u.totpSecret), token: code, epochTolerance: 30 });
  if (!r.valid) throw new AppError('VALIDATION_FAILED', 'That code is not valid', { code: 'That code is not valid' });
  const codes = Array.from({ length: 10 }, () => {
    const t = randomToken(8)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, 'x');
    return `${t.slice(0, 5)}-${t.slice(5, 10).padEnd(5, '0')}`;
  });
  u.recoveryCodes = codes.map((c) => sha256(c));
  u.totpEnabled = true;
  await u.save();
  await audit(req, { action: 'auth.2fa_enabled' });
  return codes;
}

export async function disableTotp(req: Request, password: string): Promise<void> {
  const u = await UserModel.findById(req.user?.id).select('+passwordHash +totpSecret +recoveryCodes');
  if (!u) throw unauthenticated();
  if (!(await verifyPassword(u.passwordHash, password)))
    throw new AppError('VALIDATION_FAILED', 'Password is incorrect', { password: 'Password is incorrect' });
  u.totpEnabled = false;
  u.totpSecret = null;
  u.recoveryCodes = [];
  await u.save();
  await audit(req, { action: 'auth.2fa_disabled' });
}

export async function listSessions(req: Request) {
  const rows = await SessionModel.find({
    userId: req.user?.id,
    revokedAt: null,
    replacedAt: null,
    expiresAt: op({ $gt: new Date() }),
  })
    .sort({ lastUsedAt: -1 })
    .select('userAgent lastUsedAt createdAt expiresAt')
    .lean();
  return rows.map((s) => ({
    id: String(s._id),
    userAgent: s.userAgent,
    lastUsedAt: s.lastUsedAt,
    createdAt: s.createdAt,
    current: String(s._id) === req.user?.sid,
  }));
}
export async function revokeSession(req: Request, id: string): Promise<void> {
  if (!Types.ObjectId.isValid(id)) throw new AppError('NOT_FOUND', 'Session not found');
  const s = await SessionModel.findOne({ _id: id, userId: req.user?.id });
  if (!s) throw new AppError('NOT_FOUND', 'Session not found');
  await SessionModel.updateMany({ familyId: s.familyId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}
