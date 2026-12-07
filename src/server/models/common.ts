import mongoose, { model, Schema, type SchemaDefinition } from 'mongoose';

/**
 * `mongoose.model()` that tolerates being evaluated more than once in a process (Next.js dev reloads, or the same
 * module bundled into several route handlers): an existing registration is replaced instead of throwing.
 */
export const defineModel = ((...args: Parameters<typeof model>) => {
  const [name] = args;
  if (Object.prototype.hasOwnProperty.call(mongoose.models, name)) mongoose.deleteModel(name);
  return model(...args);
}) as typeof model;

export const ImageSchema = new Schema(
  {
    url: { type: String, required: true, maxlength: 2048 },
    alt: { type: String, default: '', maxlength: 250 },
    decorative: { type: Boolean, default: false },
  },
  { _id: false },
);

export const audit = {
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
};

/** Content collection schema: adds order/active + audit fields, timestamps, {active, order} index. */
export function contentSchema(def: SchemaDefinition, opts: { orderable?: boolean; hasActive?: boolean } = {}): Schema {
  const { orderable = true, hasActive = true } = opts;
  const s = new Schema(
    {
      ...def,
      ...(orderable ? { order: { type: Number, default: 0, min: 0 } } : {}),
      ...(hasActive ? { active: { type: Boolean, default: true } } : {}),
      ...audit,
    },
    { timestamps: true, strict: 'throw', minimize: false, versionKey: false },
  );
  if (hasActive && orderable) s.index({ active: 1, order: 1 });
  if (orderable) s.index({ order: 1 });
  s.index({ updatedAt: -1 });
  return s;
}

/** Lower-cased concatenation of searchable fields, used for anchored case-insensitive search. */
export function searchText(...parts: (string | undefined | null)[]): string {
  return parts.filter(Boolean).join(' ').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').slice(0, 2000);
}
