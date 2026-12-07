import { ipKeyGenerator, rateLimit, type Options, type Store, type IncrementResponse } from 'express-rate-limit';
import type { Request } from 'express';
import { env } from '../config/env';
import { RateLimitModel } from '../models/system';
import { hashIp } from '../lib/crypto';
import { op } from '../db/trusted';

/** Shared MongoDB store so limits hold across multiple API instances. */
export class MongoRateStore implements Store {
  windowMs = 60_000;
  prefix: string;
  localKeys = false;
  constructor(prefix: string) {
    this.prefix = prefix;
  }
  init(options: Options): void {
    this.windowMs = options.windowMs;
  }
  private id(key: string): string {
    return `${this.prefix}:${key}`;
  }
  async increment(key: string): Promise<IncrementResponse> {
    const now = Date.now();
    const id = this.id(key);
    const doc = await RateLimitModel.findOneAndUpdate(
      { _id: id, expiresAt: op({ $gt: new Date(now) }) },
      { $inc: { hits: 1 } },
      { returnDocument: 'after' },
    ).lean();
    if (doc) return { totalHits: doc.hits, resetTime: doc.expiresAt };
    const expiresAt = new Date(now + this.windowMs);
    const fresh = await RateLimitModel.findOneAndUpdate(
      { _id: id },
      { $set: { hits: 1, expiresAt } },
      { upsert: true, returnDocument: 'after' },
    ).lean();
    return { totalHits: fresh.hits, resetTime: fresh.expiresAt };
  }
  async decrement(key: string): Promise<void> {
    await RateLimitModel.updateOne({ _id: this.id(key), hits: op({ $gt: 0 }) }, { $inc: { hits: -1 } });
  }
  async resetKey(key: string): Promise<void> {
    await RateLimitModel.deleteOne({ _id: this.id(key) });
  }
}

const handler: Options['handler'] = (_req, res) => {
  res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a little and try again.' } });
};
/** IPv6 addresses are grouped by /56 subnet (ipKeyGenerator) so rotating within a subnet can't bypass limits; then hashed. */
const ipKey = (req: Request) => hashIp(ipKeyGenerator(req.ip ?? ''));
const emailOf = (req: Request): string => {
  const b = req.body as { email?: unknown } | undefined;
  return typeof b?.email === 'string' ? b.email.toLowerCase().slice(0, 254) : '';
};

const make = (
  prefix: string,
  windowMs: number,
  limit: number,
  keyGenerator: (req: Request) => string,
  skipSuccessfulRequests = false,
) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    store: new MongoRateStore(prefix),
    keyGenerator,
    handler,
    skipSuccessfulRequests,
    skip: () => env().NODE_ENV === 'test' && process.env.RATE_LIMIT_IN_TESTS !== '1',
  });

export const globalLimiter = () => make('global', 60_000, env().RATE_LIMIT_GLOBAL_PER_MIN, ipKey);
/** 5 failed sign-ins per 15 min per IP + account. */
export const authLimiter = () => make('auth', 15 * 60_000, 5, (req) => `${ipKey(req)}:${emailOf(req)}`, true);
export const authIpLimiter = () => make('auth-ip', 15 * 60_000, 30, ipKey);
/** Public forms: 5 per hour per IP + email. */
export const formLimiter = () => make('form', 60 * 60_000, 5, (req) => `${ipKey(req)}:${emailOf(req)}`);
export const formIpLimiter = () => make('form-ip', 60 * 60_000, 20, ipKey);
/** "Was this review helpful?": one vote per review per IP per day, and at most 60 votes per IP per hour. */
export const voteLimiter = () => make('vote', 24 * 60 * 60_000, 1, (req) => `${ipKey(req)}:${String(req.params.id ?? '')}`);
export const voteIpLimiter = () => make('vote-ip', 60 * 60_000, 60, ipKey);
export const uploadLimiter = () => make('upload', 60 * 60_000, 60, ipKey);
