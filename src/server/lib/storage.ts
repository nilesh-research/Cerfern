import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env';
import { gridfsStorage } from './gridfs-storage';

let client: S3Client | undefined;
function s3(): S3Client {
  if (!client) {
    const e = env();
    client = new S3Client({
      region: e.S3_REGION,
      ...(e.S3_ENDPOINT ? { endpoint: e.S3_ENDPOINT } : {}),
      forcePathStyle: e.S3_FORCE_PATH_STYLE,
      credentials: { accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY },
    });
  }
  return client;
}

export interface StoragePort {
  putPublic(key: string, body: Buffer, contentType: string): Promise<string>;
  putPrivate(key: string, body: Buffer, contentType: string, downloadName: string): Promise<void>;
  signedPrivateUrl(key: string, seconds: number, downloadName: string): Promise<string>;
  deletePublic(key: string): Promise<void>;
  deletePrivate(key: string): Promise<void>;
  publicUrl(key: string): string;
}

/** S3-compatible storage (Cloudflare R2 / AWS S3 / MinIO). Media bucket is public-read via CDN, CV bucket is private. */
export const s3Storage: StoragePort = {
  publicUrl(key) {
    return `${env().MEDIA_PUBLIC_BASE_URL.replace(/\/$/, '')}/${key}`;
  },
  async putPublic(key, body, contentType) {
    await s3().send(
      new PutObjectCommand({
        Bucket: env().S3_MEDIA_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
    return this.publicUrl(key);
  },
  async putPrivate(key, body, contentType, downloadName) {
    await s3().send(
      new PutObjectCommand({
        Bucket: env().S3_PRIVATE_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
        ContentDisposition: `attachment; filename="${downloadName.replace(/[^\w.\- ]/g, '_')}"`,
        ServerSideEncryption: env().S3_ENDPOINT ? undefined : 'AES256',
      }),
    );
  },
  async signedPrivateUrl(key, seconds, downloadName) {
    return getSignedUrl(
      s3(),
      new GetObjectCommand({
        Bucket: env().S3_PRIVATE_BUCKET,
        Key: key,
        ResponseContentDisposition: `attachment; filename="${downloadName.replace(/[^\w.\- ]/g, '_')}"`,
      }),
      { expiresIn: seconds },
    );
  },
  async deletePublic(key) {
    await s3().send(new DeleteObjectCommand({ Bucket: env().S3_MEDIA_BUCKET, Key: key }));
  },
  async deletePrivate(key) {
    await s3().send(new DeleteObjectCommand({ Bucket: env().S3_PRIVATE_BUCKET, Key: key }));
  },
};

let current: StoragePort | undefined;
/** The configured adapter: GridFS (default, inside MongoDB) or an S3-compatible bucket (STORAGE_DRIVER=s3). */
export const storage = (): StoragePort => (current ??= env().STORAGE_DRIVER === 's3' ? s3Storage : gridfsStorage);
/** Test hook to swap the storage adapter. */
export function setStorage(port: StoragePort): void {
  current = port;
}
