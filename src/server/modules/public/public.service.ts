import { PAGE_KEYS, type PageKey, type ResourceKey } from '@cerfern/shared';
import { notFound } from '../../lib/errors';
import { contentModel } from '../../models/content';
import { getPage, getSettings, visibilityMap } from '../pages/pages.service';
import { op } from '../../db/trusted';

const HIDE = '-createdBy -updatedBy -createdAt -previousSlugs';
type Row = Record<string, unknown> & { id: string };
async function active(key: ResourceKey, filter: Record<string, unknown> = {}): Promise<Row[]> {
  const rows = await contentModel(key)
    .find({ active: true, ...filter })
    .select(HIDE)
    .sort({ order: 1, _id: 1 })
    .limit(200)
    .lean<Record<string, unknown>[]>();
  return rows.map((r) => {
    const { _id, ...rest } = r;
    return { ...rest, id: String(_id) };
  });
}

export async function siteInfo() {
  const [settings, visibility, redirects] = await Promise.all([getSettings(), visibilityMap(), active('redirects')]);
  return { settings, visibility, redirects: redirects.map((r) => ({ from: r.from, to: r.to, permanent: r.permanent })) };
}

export async function pageBundle(key: PageKey) {
  const vis = await visibilityMap();
  if (key !== 'home' && vis[key]) throw notFound('Page');
  switch (key) {
    case 'home': {
      const [page, clients, services, caseStudies, testimonials, whyUs, faqs] = await Promise.all([
        getPage('home'),
        active('clients'),
        active('services'),
        active('caseStudies'),
        active('testimonials', { page: 'home' }),
        active('whyUs'),
        active('faqs', { page: 'home' }),
      ]);
      return { page, clients, services, caseStudies, testimonials, whyUs, faqs };
    }
    case 'services': {
      const [page, home, services, capabilities, processSteps, caseStudies, whyUs, blogPosts] = await Promise.all([
        getPage('services'),
        getPage('home'),
        active('services'),
        active('capabilities'),
        active('processSteps'),
        active('caseStudies'),
        active('whyUs'),
        active('blogPosts', { pages: 'services' }),
      ]);
      return { page, home, services, capabilities, processSteps, caseStudies, whyUs, blogPosts };
    }
    case 'culture': {
      const [page, values, testimonials, pledges, benefits, blogPosts] = await Promise.all([
        getPage('culture'),
        active('values'),
        active('testimonials', { page: 'culture' }),
        active('pledges'),
        active('benefits'),
        active('blogPosts', { pages: 'culture' }),
      ]);
      return { page, values, testimonials, pledges, benefits, blogPosts };
    }
    case 'careers': {
      const [page, benefits, jobs] = await Promise.all([getPage('careers'), active('benefits'), listJobs()]);
      return { page, benefits, jobs };
    }
    case 'portfolio': {
      const [page, projects, reviews] = await Promise.all([getPage('portfolio'), active('projects'), active('reviews')]);
      return {
        page,
        // Featured projects first, then the admin's order.
        projects: [...projects].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))),
        reviews: reviews.map(({ helpfulYes: _y, helpfulNo: _n, ...r }) => r),
      };
    }
    case 'contact': {
      const [page, capabilities, founders, offices, faqs] = await Promise.all([
        getPage('contact'),
        active('capabilities'),
        active('founders'),
        active('offices'),
        active('faqs', { page: 'contact' }),
      ]);
      return { page, capabilities: capabilities.map((c) => ({ id: c.id, name: c.name })), founders, offices, faqs };
    }
    case 'privacy':
      return { page: await getPage('privacy') };
  }
}

/** Counts a "was this helpful?" vote on a published review. */
export async function voteOnReview(id: string, helpful: boolean): Promise<void> {
  const r = await contentModel('reviews').updateOne(
    { _id: id, active: true },
    { $inc: helpful ? { helpfulYes: 1 } : { helpfulNo: 1 } },
  );
  if (r.matchedCount === 0) throw notFound('Review');
}

const JOB_LIST = 'title slug department location type employmentType status summary postedAt validThrough updatedAt';
export async function listJobs() {
  const rows = await contentModel('jobs')
    .find({ status: 'open' })
    .select(JOB_LIST)
    .sort({ order: 1, postedAt: -1 })
    .limit(200)
    .lean<Record<string, unknown>[]>();
  return rows.map(({ _id, ...r }) => ({ id: String(_id), ...r }));
}

/** Returns the job, or a redirect target when the slug was renamed. Draft jobs are never public. */
export async function jobBySlug(slug: string): Promise<{ job: Record<string, unknown> } | { redirectTo: string }> {
  const vis = await visibilityMap();
  if (vis.careers) throw notFound('Job');
  const M = contentModel('jobs');
  const job = await M.findOne({ slug, status: op({ $in: ['open', 'closed'] }) })
    .select(`${JOB_LIST} body`)
    .lean<Record<string, unknown>>();
  if (job) {
    const { _id, ...rest } = job;
    return { job: { id: String(_id), ...rest } };
  }
  const moved = await M.findOne({ previousSlugs: slug, status: op({ $in: ['open', 'closed'] }) })
    .select('slug')
    .lean<{ slug: string }>();
  if (moved) return { redirectTo: `/careers/${moved.slug}` };
  throw notFound('Job');
}

export async function sitemapData() {
  const vis = await visibilityMap();
  const pages = await Promise.all(
    PAGE_KEYS.filter((k) => k === 'home' || !vis[k]).map(async (k) => {
      const p = await getPage(k);
      return { key: k, noindex: p.seo.noindex };
    }),
  );
  const jobs = vis.careers
    ? []
    : await contentModel('jobs').find({ status: 'open' }).select('slug updatedAt').lean<{ slug: string; updatedAt: Date }[]>();
  const { PageModel } = await import('../../models/system');
  const stamps = await PageModel.find({}).select('key updatedAt').lean<{ key: string; updatedAt: Date }[]>();
  const stampMap = new Map(stamps.map((s) => [s.key, s.updatedAt]));
  return {
    pages: pages.filter((p) => !p.noindex).map((p) => ({ key: p.key, lastModified: stampMap.get(p.key) ?? new Date() })),
    jobs: jobs.map((j) => ({ slug: j.slug, lastModified: j.updatedAt })),
  };
}
