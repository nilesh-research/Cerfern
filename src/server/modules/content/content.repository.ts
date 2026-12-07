import { escapeRegex, type ResourceKey } from '@cerfern/shared';
import { Types, type SortOrder } from 'mongoose';
import { contentModel } from '../../models/content';
import { op } from '../../db/trusted';

export type Doc = Record<string, unknown> & { _id: Types.ObjectId };
export interface ListArgs {
  filter: Record<string, unknown>;
  sort: string;
  page: number;
  limit: number;
  q: string;
  searchFields: readonly string[];
}

export function toSort(sort: string): Record<string, SortOrder> {
  const desc = sort.startsWith('-');
  const field = desc ? sort.slice(1) : sort;
  return field === '_id' ? { _id: desc ? -1 : 1 } : { [field]: desc ? -1 : 1, _id: 1 };
}

export function searchClause(q: string, fields: readonly string[]): Record<string, unknown> {
  if (!q) return {};
  const rx = new RegExp(escapeRegex(q), 'i');
  return { $or: fields.map((f) => ({ [f]: rx })) };
}

export const contentRepo = {
  async list(key: ResourceKey, a: ListArgs): Promise<{ rows: Doc[]; total: number }> {
    const M = contentModel(key);
    const where = { ...a.filter, ...searchClause(a.q, a.searchFields) };
    const [rows, total] = await Promise.all([
      M.find(where)
        .sort(toSort(a.sort))
        .skip((a.page - 1) * a.limit)
        .limit(a.limit)
        .lean<Doc[]>(),
      M.countDocuments(where),
    ]);
    return { rows, total };
  },
  async all(key: ResourceKey, projection: Record<string, 1>): Promise<Doc[]> {
    return contentModel(key).find({}).select(projection).sort({ order: 1, _id: 1 }).limit(1000).lean<Doc[]>();
  },
  async findById(key: ResourceKey, id: string): Promise<Doc | null> {
    if (!Types.ObjectId.isValid(id)) return null;
    return contentModel(key).findById(id).lean<Doc>();
  },
  async findOne(key: ResourceKey, filter: Record<string, unknown>): Promise<Doc | null> {
    return contentModel(key).findOne(filter).lean<Doc>();
  },
  async create(key: ResourceKey, data: Record<string, unknown>): Promise<Doc> {
    const doc = await contentModel(key).create(data);
    return doc.toObject() as Doc;
  },
  async update(key: ResourceKey, id: string, data: Record<string, unknown>): Promise<Doc | null> {
    return contentModel(key).findByIdAndUpdate(id, { $set: data }, { returnDocument: 'after', runValidators: true }).lean<Doc>();
  },
  async remove(key: ResourceKey, id: string): Promise<boolean> {
    const r = await contentModel(key).deleteOne({ _id: id });
    return r.deletedCount === 1;
  },
  async reorder(key: ResourceKey, ids: string[], userId: string | undefined): Promise<void> {
    await contentModel(key).bulkWrite(
      ids.map((id, i) => ({
        updateOne: {
          filter: { _id: new Types.ObjectId(id) },
          update: { $set: { order: i + 1, updatedBy: userId ? new Types.ObjectId(userId) : null } },
        },
      })),
    );
  },
  async bulkDelete(key: ResourceKey, ids: string[]): Promise<number> {
    const r = await contentModel(key).deleteMany({ _id: op({ $in: ids.map((i) => new Types.ObjectId(i)) }) });
    return r.deletedCount;
  },
  async bulkSet(key: ResourceKey, ids: string[], set: Record<string, unknown>): Promise<number> {
    const r = await contentModel(key).updateMany({ _id: op({ $in: ids.map((i) => new Types.ObjectId(i)) }) }, { $set: set });
    return r.modifiedCount;
  },
  async count(key: ResourceKey, filter: Record<string, unknown> = {}): Promise<number> {
    return contentModel(key).countDocuments(filter);
  },
};
