import { JOB_STATUSES, listQuery, pageMeta, RESOURCES, slugify, type BulkInput, type ResourceKey } from '@cerfern/shared';
import type { Request } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError, notFound } from '../../lib/errors';
import { revalidateTags } from '../../lib/external';
import { parse } from '../../lib/http';
import { assertMediaAllowed } from '../../lib/media-guard';
import { ApplicationModel } from '../../models/system';
import { audit } from '../audit/audit.service';
import { contentRepo, type Doc } from './content.repository';
import { op } from '../../db/trusted';

/** Serialise a stored document for the API: id string, no internal fields. */
export function serialize(d: Doc): Record<string, unknown> {
  const { _id, createdBy: _c, updatedBy: _u, previousSlugs: _p, ...rest } = d;
  return { id: String(_id), ...rest };
}

export function tagsFor(key: ResourceKey): string[] {
  const tags = RESOURCES[key].revalidate.map((p) => `page:${p}`);
  if (key === 'jobs') tags.push('jobs');
  if (key === 'redirects') tags.push('redirects');
  return [...tags, 'sitemap'];
}

const queryCache = new Map<ResourceKey, z.ZodType>();
export function listSchemaFor(
  key: ResourceKey,
): z.ZodType<{ page: number; limit: number; sort: string; q: string } & Record<string, string | undefined>> {
  let s = queryCache.get(key);
  if (!s) {
    const r = RESOURCES[key];
    const shape: Record<string, z.ZodType> = {};
    for (const f of r.filters) shape[f.param] = z.enum(f.options.map((o) => o[0]) as [string, ...string[]]).optional();
    if (r.hasActive) shape.active = z.enum(['true', 'false']).optional();
    s = listQuery(r.sortable, shape, r.defaultSort);
    queryCache.set(key, s);
  }
  return s as z.ZodType<{ page: number; limit: number; sort: string; q: string } & Record<string, string | undefined>>;
}

async function uniqueSlug(base: string, excludeId?: string): Promise<string> {
  const root = slugify(base) || 'role';
  let candidate = root;
  for (let i = 2; i < 200; i++) {
    const clash = await contentRepo.findOne('jobs', {
      $or: [{ slug: candidate }, { previousSlugs: candidate }],
      ...(excludeId ? { _id: op({ $ne: new Types.ObjectId(excludeId) }) } : {}),
    });
    if (!clash) return candidate;
    candidate = `${root}-${i}`;
  }
  throw new AppError('CONFLICT', 'Could not create a unique URL for this job');
}

export const contentService = {
  async list(key: ResourceKey, rawQuery: unknown) {
    const r = RESOURCES[key];
    const q = parse(listSchemaFor(key), rawQuery);
    const filter: Record<string, unknown> = {};
    for (const f of r.filters) if (q[f.param]) filter[f.key] = q[f.param];
    if (r.hasActive && q.active) filter.active = q.active === 'true';
    const { rows, total } = await contentRepo.list(key, {
      filter,
      sort: q.sort,
      page: q.page,
      limit: q.limit,
      q: q.q,
      searchFields: r.searchFields,
    });
    let data = rows.map(serialize);
    if (key === 'jobs' && rows.length) {
      // One aggregation for applicant counts (no N+1).
      const counts = await ApplicationModel.aggregate<{ _id: Types.ObjectId; n: number }>([
        { $match: { jobId: { $in: rows.map((x) => x._id) } } },
        { $group: { _id: '$jobId', n: { $sum: 1 } } },
      ]);
      const map = new Map(counts.map((c) => [String(c._id), c.n]));
      data = data.map((d) => ({ ...d, applicants: map.get(String(d.id)) ?? 0 }));
    }
    return { data, meta: pageMeta(q.page, q.limit, total) };
  },

  async all(key: ResourceKey) {
    const r = RESOURCES[key];
    const proj: Record<string, 1> = { order: 1, [r.titleField]: 1 };
    if (r.hasActive) proj.active = 1;
    return (await contentRepo.all(key, proj)).map(serialize);
  },

  async get(key: ResourceKey, id: string) {
    const d = await contentRepo.findById(key, id);
    if (!d) throw notFound(RESOURCES[key].single);
    return serialize(d);
  },

  async create(req: Request, key: ResourceKey, input: unknown) {
    const data = parse(RESOURCES[key].schema, input) as Record<string, unknown>;
    assertMediaAllowed(data);
    if (key === 'jobs') {
      data.slug = await uniqueSlug(typeof data.slug === 'string' && data.slug ? data.slug : String(data.title));
      data.postedAt ??= new Date().toISOString().slice(0, 10);
    }
    const doc = await contentRepo.create(key, { ...data, createdBy: req.user?.id ?? null, updatedBy: req.user?.id ?? null });
    await audit(req, { action: 'content.create', target: key, targetId: String(doc._id) });
    void revalidateTags(tagsFor(key));
    return serialize(doc);
  },

  async update(req: Request, key: ResourceKey, id: string, input: unknown) {
    const existing = await contentRepo.findById(key, id);
    if (!existing) throw notFound(RESOURCES[key].single);
    const data = parse(RESOURCES[key].schema, input) as Record<string, unknown>;
    assertMediaAllowed(data);
    if (key === 'jobs') {
      const wanted = typeof data.slug === 'string' && data.slug ? slugify(data.slug) : String(existing.slug);
      if (wanted !== existing.slug) {
        data.slug = await uniqueSlug(wanted, id);
        // Remember the old slug so /careers/<old> 301-redirects to the new URL.
        data.previousSlugs = [
          ...new Set([...((existing.previousSlugs as string[] | undefined) ?? []), String(existing.slug)]),
        ].slice(-20);
      } else data.slug = existing.slug;
      data.postedAt ??= existing.postedAt;
    }
    const doc = await contentRepo.update(key, id, { ...data, updatedBy: req.user?.id ?? null });
    if (!doc) throw notFound(RESOURCES[key].single);
    await audit(req, { action: 'content.update', target: key, targetId: id });
    void revalidateTags(tagsFor(key));
    return serialize(doc);
  },

  async remove(req: Request, key: ResourceKey, id: string) {
    if (!(await contentRepo.remove(key, id))) throw notFound(RESOURCES[key].single);
    await audit(req, { action: 'content.delete', target: key, targetId: id });
    void revalidateTags(tagsFor(key));
  },

  async reorder(req: Request, key: ResourceKey, ids: string[]) {
    if (!RESOURCES[key].orderable) throw new AppError('BAD_REQUEST', 'This list cannot be reordered');
    await contentRepo.reorder(key, ids, req.user?.id);
    await audit(req, { action: 'content.reorder', target: key, meta: { count: ids.length } });
    void revalidateTags(tagsFor(key));
  },

  async bulk(req: Request, key: ResourceKey, b: BulkInput) {
    const r = RESOURCES[key];
    let affected: number;
    if (b.action === 'delete') affected = await contentRepo.bulkDelete(key, b.ids);
    else if (b.action === 'setActive') {
      if (!r.hasActive || typeof b.active !== 'boolean') throw new AppError('BAD_REQUEST', 'Visibility cannot be changed here');
      affected = await contentRepo.bulkSet(key, b.ids, { active: b.active, updatedBy: req.user?.id ?? null });
    } else {
      if (key !== 'jobs' || !b.status || !(JOB_STATUSES as readonly string[]).includes(b.status))
        throw new AppError('BAD_REQUEST', 'Invalid status');
      affected = await contentRepo.bulkSet(key, b.ids, { status: b.status, updatedBy: req.user?.id ?? null });
    }
    await audit(req, { action: 'content.bulk', target: key, meta: { action: b.action, count: b.ids.length } });
    void revalidateTags(tagsFor(key));
    return { affected };
  },
};
