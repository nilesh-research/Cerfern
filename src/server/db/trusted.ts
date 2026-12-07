import mongoose from 'mongoose';

/**
 * mongoose.set('sanitizeFilter', true) neutralises any `$operator` object inside a query filter (defence in depth
 * against selector injection). Operator objects the server builds itself - never from raw input - are marked here.
 */
export function op<T extends object>(o: T): T {
  return mongoose.trusted(o);
}
