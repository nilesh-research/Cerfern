import { email } from '@cerfern/shared';
import { Router } from 'express';
import { z } from 'zod';
import { body, ok } from '../../lib/http';
import { storage } from '../../lib/storage';
import { ApplicationModel, LeadModel } from '../../models/system';
import { asyncHandler } from '../../middleware/security';
import { requireRole } from '../auth/auth.middleware';
import { audit } from '../audit/audit.service';

const subject = z.strictObject({ email });

/** Data-subject tools (PDPA / GDPR): export or erase everything held about an email address. */
export function privacyRouter(): Router {
  const r = Router();
  r.use('/privacy', requireRole('admin'));
  // POST (not GET) so the person's email address never appears in URLs, access logs or proxy logs.
  r.post(
    '/privacy/export',
    asyncHandler(async (req, res) => {
      const { email: e } = body(req, subject);
      const [leads, applications] = await Promise.all([
        LeadModel.find({ email: e }).select('-ipHash -search').lean(),
        ApplicationModel.find({ email: e }).select('-ipHash -search -cvKey').lean(),
      ]);
      await audit(req, { action: 'privacy.export', meta: { leads: leads.length, applications: applications.length } });
      res.setHeader('Cache-Control', 'no-store');
      ok(res, { email: e, exportedAt: new Date().toISOString(), leads, applications });
    }),
  );
  r.post(
    '/privacy/erase',
    asyncHandler(async (req, res) => {
      const { email: e } = body(req, subject);
      const apps = await ApplicationModel.find({ email: e }).select('cvKey').lean();
      await Promise.all(apps.map((a) => storage().deletePrivate(a.cvKey)));
      const [l, a] = await Promise.all([LeadModel.deleteMany({ email: e }), ApplicationModel.deleteMany({ email: e })]);
      await audit(req, { action: 'privacy.erase', meta: { leads: l.deletedCount, applications: a.deletedCount } });
      ok(res, { leadsDeleted: l.deletedCount, applicationsDeleted: a.deletedCount, cvsDeleted: apps.length });
    }),
  );
  return r;
}
