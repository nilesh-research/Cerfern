import { escapeRegex, LEAD_STATUSES, RESOURCE_KEYS, RESOURCES } from '@cerfern/shared';
import { Router } from 'express';
import { z } from 'zod';
import { ok, query } from '../../lib/http';
import { contentModel } from '../../models/content';
import { ApplicationModel, LeadModel } from '../../models/system';
import { asyncHandler } from '../../middleware/security';
import { requireRole } from '../auth/auth.middleware';
import { op } from '../../db/trusted';

const DAY = 86400_000;
let cache: { at: number; value: unknown } | undefined;

async function computeStats() {
  const start = new Date(Date.now() - 13 * DAY);
  start.setUTCHours(0, 0, 0, 0);
  const daily = (M: typeof LeadModel | typeof ApplicationModel) =>
    M.aggregate<{ _id: string; n: number }>([
      { $match: { createdAt: { $gte: start } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } },
    ]);
  const weekAgo = new Date(Date.now() - 7 * DAY);
  const [leadDays, appDays, pipeline, newApps, totalApps, weekLeads, openJobs, totalJobs, contentCounts] = await Promise.all([
    daily(LeadModel),
    daily(ApplicationModel),
    LeadModel.aggregate<{ _id: string; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    ApplicationModel.countDocuments({ status: 'new' }),
    ApplicationModel.estimatedDocumentCount(),
    LeadModel.countDocuments({ createdAt: op({ $gte: weekAgo }) }),
    contentModel('jobs').countDocuments({ status: 'open' }),
    contentModel('jobs').estimatedDocumentCount(),
    Promise.all(
      (['services', 'projects', 'reviews', 'caseStudies', 'testimonials', 'faqs', 'founders', 'blogPosts'] as const).map(
        async (k) => ({
          key: k,
          label: RESOURCES[k].label,
          live: await contentModel(k).countDocuments(RESOURCES[k].hasActive ? { active: true } : {}),
        }),
      ),
    ),
  ]);
  const lm = new Map(leadDays.map((d) => [d._id, d.n]));
  const am = new Map(appDays.map((d) => [d._id, d.n]));
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(start.getTime() + i * DAY).toISOString().slice(0, 10);
    return { date: d, leads: lm.get(d) ?? 0, applications: am.get(d) ?? 0 };
  });
  const pm = new Map(pipeline.map((p) => [p._id, p.n]));
  const pipe = LEAD_STATUSES.map((s) => ({ status: s, count: pm.get(s) ?? 0 }));
  const totalLeads = pipe.reduce((a, p) => a + p.count, 0);
  return {
    kpis: {
      newLeads: pm.get('new') ?? 0,
      leadsThisWeek: weekLeads,
      totalLeads,
      wonLeads: pm.get('won') ?? 0,
      applications: totalApps,
      newApplications: newApps,
      openJobs,
      totalJobs,
    },
    days,
    pipeline: pipe,
    content: contentCounts,
  };
}

const searchQuery = z.strictObject({ q: z.string().trim().min(1).max(80) });

export function dashboardRouter(): Router {
  const r = Router();
  const editors = requireRole('admin', 'editor');
  r.get(
    '/dashboard/stats',
    editors,
    asyncHandler(async (_req, res) => {
      if (!cache || Date.now() - cache.at > 60_000) cache = { at: Date.now(), value: await computeStats() };
      res.setHeader('Cache-Control', 'private, max-age=60');
      ok(res, cache.value);
    }),
  );
  r.get(
    '/nav-counts',
    editors,
    asyncHandler(async (_req, res) => {
      const [leads, applications, jobs] = await Promise.all([
        LeadModel.countDocuments({ status: 'new' }),
        ApplicationModel.countDocuments({ status: 'new' }),
        contentModel('jobs').countDocuments({ status: 'open' }),
      ]);
      ok(res, { leads, applications, jobs });
    }),
  );
  r.get(
    '/search',
    editors,
    asyncHandler(async (req, res) => {
      const { q } = query(req, searchQuery);
      const rx = new RegExp(escapeRegex(q.toLowerCase()));
      const rxi = new RegExp(escapeRegex(q), 'i');
      const [leads, apps, jobs] = await Promise.all([
        LeadModel.find({ search: rx }).select('name email').sort({ createdAt: -1 }).limit(5).lean(),
        ApplicationModel.find({ search: rx }).select('name email jobTitle').sort({ createdAt: -1 }).limit(5).lean(),
        contentModel('jobs')
          .find({ title: rxi })
          .select('title status')
          .limit(5)
          .lean<{ _id: unknown; title: string; status: string }[]>(),
      ]);
      const sections = RESOURCE_KEYS.filter((k) => RESOURCES[k].label.toLowerCase().includes(q.toLowerCase())).map((k) => ({
        type: 'section',
        label: RESOURCES[k].label,
        href: `/admin/${k}`,
      }));
      ok(res, [
        ...sections,
        ...leads.map((l) => ({ type: 'lead', label: l.name, sub: l.email, href: `/admin/leads?open=${String(l._id)}` })),
        ...apps.map((a) => ({
          type: 'application',
          label: a.name,
          sub: a.jobTitle,
          href: `/admin/applications?open=${String(a._id)}`,
        })),
        ...jobs.map((j) => ({ type: 'job', label: j.title, sub: j.status, href: `/admin/jobs?open=${String(j._id)}` })),
      ]);
    }),
  );
  return r;
}
