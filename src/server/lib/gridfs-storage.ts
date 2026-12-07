import { Readable } from 'node:stream';
import mongoose, { type mongo } from 'mongoose';
import { env } from '../config/env';
import { hmac, safeEqual } from './crypto';
import type { StoragePort } from './storage';

/**
 * Uploads stored in MongoDB GridFS (bucket `media` for public images, `private` for CVs), so a deployment
 * needs nothing but the database. Public files are served by `GET /media/<key>` (files.routes.ts) with an
 * immutable Cache-Control header, so the CDN answers repeat requests. Private files are only reachable through
 * short-lived HMAC-signed links.
 */
export type BucketName = 'media' | 'private';

export interface StoredFile {
  id: mongo.ObjectId;
  length: number;
  contentType: string;
  downloadName: string;
  uploadDate: Date;
}

/** Object keys are generated server-side; this guard keeps lookups to the shapes we create. */
export const KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9/_.-]{0,239}$/;
export const isValidKey = (key: string): boolean => KEY_PATTERN.test(key) && !key.includes('..') && !key.includes('//');

function bucket(name: BucketName): mongo.GridFSBucket {
  const db = mongoose.connection.db;
  if (!db) throw new Error('MongoDB is not connected');
  return new mongoose.mongo.GridFSBucket(db, { bucketName: name, chunkSizeBytes: 255 * 1024 });
}

async function put(name: BucketName, key: string, body: Buffer, contentType: string, downloadName = ''): Promise<void> {
  if (!isValidKey(key)) throw new Error('Invalid storage key');
  const b = bucket(name);
  const previous = await b.find({ filename: key }).toArray();
  await new Promise<void>((resolve, reject) => {
    const upload = b.openUploadStream(key, { metadata: { contentType, downloadName } });
    Readable.from([body])
      .pipe(upload)
      .on('error', reject)
      .on('finish', () => {
        resolve();
      });
  });
  await Promise.all(previous.map((f) => b.delete(f._id)));
}

async function remove(name: BucketName, key: string): Promise<void> {
  if (!isValidKey(key)) return;
  const b = bucket(name);
  const files = await b.find({ filename: key }).toArray();
  await Promise.all(files.map((f) => b.delete(f._id)));
}

/** Newest stored version of `key`, or null. */
export async function findFile(name: BucketName, key: string): Promise<StoredFile | null> {
  if (!isValidKey(key)) return null;
  const [f] = await bucket(name).find({ filename: key }).sort({ uploadDate: -1 }).limit(1).toArray();
  if (!f) return null;
  const meta = (f.metadata ?? {}) as { contentType?: string; downloadName?: string };
  return {
    id: f._id,
    length: f.length,
    contentType: meta.contentType ?? 'application/octet-stream',
    downloadName: meta.downloadName ?? '',
    uploadDate: f.uploadDate,
  };
}

export function openFile(name: BucketName, id: mongo.ObjectId): NodeJS.ReadableStream {
  return bucket(name).openDownloadStream(id);
}

/* ---------- signed links for private files ---------- */
const sign = (payload: string) => hmac(env().ACCESS_TOKEN_SECRET, `private-file:${payload}`);

export function signPrivateToken(key: string, seconds: number, downloadName: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ k: key, e: Math.floor(now / 1000) + seconds, n: downloadName })).toString(
    'base64url',
  );
  return `${payload}.${sign(payload)}`;
}

export function verifyPrivateToken(token: string, now = Date.now()): { key: string; downloadName: string } | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { k?: unknown; e?: unknown; n?: unknown };
    if (typeof data.k !== 'string' || typeof data.e !== 'number' || data.e * 1000 < now) return null;
    return { key: data.k, downloadName: typeof data.n === 'string' ? data.n : '' };
  } catch {
    return null;
  }
}

export const gridfsStorage: StoragePort = {
  publicUrl(key) {
    return `${env().MEDIA_PUBLIC_BASE_URL.replace(/\/$/, '')}/${key}`;
  },
  async putPublic(key, body, contentType) {
    await put('media', key, body, contentType);
    return this.publicUrl(key);
  },
  async putPrivate(key, body, contentType, downloadName) {
    await put('private', key, body, contentType, downloadName);
  },
  signedPrivateUrl(key, seconds, downloadName) {
    return Promise.resolve(`/api/v1/files/private/${signPrivateToken(key, seconds, downloadName)}`);
  },
  deletePublic(key) {
    return remove('media', key);
  },
  deletePrivate(key) {
    return remove('private', key);
  },
};
