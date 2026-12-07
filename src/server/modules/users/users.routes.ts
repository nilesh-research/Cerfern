import { AUDIT_ACTIONS, listQuery, pageMeta, userCreateInput, userUpdateInput } from '@cerfern/shared';
import { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError, notFound } from '../../lib/errors';
import { body, noContent, ok, okList, param, query } from '../../lib/http';
import { AuditLogModel, SessionModel, UserModel } from '../../models/system';
import { asyncHandler } from '../../middleware/security';
import { requireRole } from '../auth/auth.middleware';
import { assertPasswordPolicy, hashPassword } from '../auth/passwords';
import { audit } from '../audit/audit.service';
import { toSort } from '../content/content.repository';
import { op } from '../../db/trusted';

const usersQuery = listQuery(
  ['createdAt', 'email', 'name', 'role', 'lastLoginAt'],
  { role: z.enum(['admin', 'editor']).optional() },
  'email',
);
const auditQuery = listQuery(['createdAt'], { action: z.enum(AUDIT_ACTIONS).optional() }, '-createdAt');

const publicUser = (u: Record<string, unknown>) => ({
  id: String(u._id),
  email: u.email,
  name: u.name,
  role: u.role,
  totpEnabled: u.totpEnabled,
  disabled: u.disabled,
  mustChangePassword: u.mustChangePassword,
  lastLoginAt: u.lastLoginAt,
  createdAt: u.createdAt,
});

async function assertNotLastAdmin(excludeId: string): Promise<void> {
  const n = await UserModel.countDocuments({ role: 'admin', disabled: false, _id: op({ $ne: new Types.ObjectId(excludeId) }) });
  if (n === 0) throw new AppError('CONFLICT', 'There must always be at least one active admin');
}

export function usersRouter(): Router {
  const r = Router();
  r.use(['/users', '/audit-logs'], requireRole('admin'));
  r.get(
    '/users',
    asyncHandler(async (req, res) => {
      const q = query(req, usersQuery);
      const filter: Record<string, unknown> = q.role ? { role: q.role } : {};
      if (q.q) filter.email = new RegExp(q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const [rows, total] = await Promise.all([
        UserModel.find(filter)
          .sort(toSort(q.sort))
          .skip((q.page - 1) * q.limit)
          .limit(q.limit)
          .lean(),
        UserModel.countDocuments(filter),
      ]);
      okList(
        res,
        rows.map((u) => publicUser(u as unknown as Record<string, unknown>)),
        pageMeta(q.page, q.limit, total),
      );
    }),
  );
  r.post(
    '/users',
    asyncHandler(async (req, res) => {
      const input = body(req, userCreateInput);
      await assertPasswordPolicy(input.password, [input.email.split('@')[0] ?? '', input.name]);
      const u = await UserModel.create({
        email: input.email,
        name: input.name,
        role: input.role,
        passwordHash: await hashPassword(input.password),
        mustChangePassword: true,
        createdBy: req.user?.id ?? null,
      });
      await audit(req, { action: 'user.create', target: 'users', targetId: String(u._id), meta: { role: input.role } });
      ok(res, publicUser(u.toObject()), 201);
    }),
  );
  r.patch(
    '/users/:id',
    asyncHandler(async (req, res) => {
      const id = param(req, 'id');
      if (!Types.ObjectId.isValid(id)) throw notFound('User');
      const input = body(req, userUpdateInput);
      const u = await UserModel.findById(id);
      if (!u) throw notFound('User');
      const self = id === req.user?.id;
      if (self && (input.role === 'editor' || input.disabled === true))
        throw new AppError('CONFLICT', 'You cannot demote or disable your own account');
      if ((input.role === 'editor' || input.disabled === true) && u.role === 'admin') await assertNotLastAdmin(id);
      if (input.role && input.role !== u.role) {
        await audit(req, { action: 'user.role_change', target: 'users', targetId: id, meta: { from: u.role, to: input.role } });
        u.tokenVersion += 1;
      }
      if (input.disabled === true) u.tokenVersion += 1;
      Object.assign(u, input, { updatedBy: req.user?.id ?? null });
      await u.save();
      if (input.disabled === true)
        await SessionModel.updateMany({ userId: u._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
      await audit(req, { action: 'user.update', target: 'users', targetId: id });
      ok(res, publicUser(u.toObject()));
    }),
  );
  r.post(
    '/users/:id/logout-all',
    asyncHandler(async (req, res) => {
      const id = param(req, 'id');
      if (!Types.ObjectId.isValid(id)) throw notFound('User');
      await UserModel.updateOne({ _id: id }, { $inc: { tokenVersion: 1 } });
      await SessionModel.updateMany({ userId: id, revokedAt: null }, { $set: { revokedAt: new Date() } });
      await audit(req, { action: 'auth.logout_all', target: 'users', targetId: id });
      noContent(res);
    }),
  );
  r.delete(
    '/users/:id',
    asyncHandler(async (req, res) => {
      const id = param(req, 'id');
      if (!Types.ObjectId.isValid(id)) throw notFound('User');
      if (id === req.user?.id) throw new AppError('CONFLICT', 'You cannot delete your own account');
      const u = await UserModel.findById(id).lean();
      if (!u) throw notFound('User');
      if (u.role === 'admin') await assertNotLastAdmin(id);
      await UserModel.deleteOne({ _id: id });
      await SessionModel.deleteMany({ userId: id });
      await audit(req, { action: 'user.delete', target: 'users', targetId: id });
      noContent(res);
    }),
  );
  r.get(
    '/audit-logs',
    asyncHandler(async (req, res) => {
      const q = query(req, auditQuery);
      const filter: Record<string, unknown> = q.action ? { action: q.action } : {};
      if (q.q) filter.actorEmail = new RegExp(q.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const [rows, total] = await Promise.all([
        AuditLogModel.find(filter)
          .sort(toSort(q.sort))
          .skip((q.page - 1) * q.limit)
          .limit(q.limit)
          .lean(),
        AuditLogModel.countDocuments(filter),
      ]);
      okList(
        res,
        rows.map((a) => ({
          id: String(a._id),
          action: a.action,
          actorEmail: a.actorEmail,
          target: a.target,
          targetId: a.targetId,
          meta: a.meta as unknown,
          createdAt: a.createdAt,
        })),
        pageMeta(q.page, q.limit, total),
      );
    }),
  );
  return r;
}
