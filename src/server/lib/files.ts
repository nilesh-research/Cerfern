import { randomUUID } from 'node:crypto';
import { connect } from 'node:net';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import type { CV_ALLOWED_MIME } from '@cerfern/shared';
import { IMAGE_ALLOWED_MIME } from '@cerfern/shared';
import { env } from '../config/env';
import { AppError } from './errors';

export interface DetectedCv {
  mime: (typeof CV_ALLOWED_MIME)[number];
  ext: 'pdf' | 'doc' | 'docx';
}

/** Verify a CV by its magic bytes (never by extension or Content-Type). */
export async function detectCv(buf: Buffer, originalName: string): Promise<DetectedCv> {
  if (buf.length > env().CV_MAX_BYTES) throw new AppError('PAYLOAD_TOO_LARGE', 'The CV must be 2 MB or smaller');
  const ft = await fileTypeFromBuffer(buf);
  const nameExt = originalName.toLowerCase().split('.').pop() ?? '';
  if (ft?.mime === 'application/pdf') return { mime: 'application/pdf', ext: 'pdf' };
  if (ft?.ext === 'docx') return { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx' };
  // Legacy .doc files are OLE compound documents (file-type reports "cfb").
  if (ft?.ext === 'cfb' && nameExt === 'doc') return { mime: 'application/msword', ext: 'doc' };
  throw new AppError('UNSUPPORTED_MEDIA_TYPE', 'Please upload a PDF, DOC or DOCX file');
}

export interface ScanResult {
  clean: boolean;
  signature?: string;
}
export interface VirusScanner {
  scan(buf: Buffer): Promise<ScanResult>;
}

/** ClamAV INSTREAM adapter (clamd over TCP). */
export class ClamAvScanner implements VirusScanner {
  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly timeoutMs = 15000,
  ) {}
  scan(buf: Buffer): Promise<ScanResult> {
    return new Promise((resolve, reject) => {
      const socket = connect({ host: this.host, port: this.port });
      let reply = '';
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new Error('ClamAV scan timed out'));
      }, this.timeoutMs);
      socket.on('connect', () => {
        socket.write('zINSTREAM\0');
        const chunk = 64 * 1024;
        for (let i = 0; i < buf.length; i += chunk) {
          const part = buf.subarray(i, i + chunk);
          const len = Buffer.alloc(4);
          len.writeUInt32BE(part.length);
          socket.write(len);
          socket.write(part);
        }
        socket.write(Buffer.alloc(4));
      });
      socket.on('data', (d) => (reply += d.toString('utf8')));
      socket.on('end', () => {
        clearTimeout(timer);
        const text = reply.replace(/\0/g, '').trim();
        if (text.endsWith('OK')) resolve({ clean: true });
        else if (text.includes('FOUND'))
          resolve({ clean: false, signature: text.replace(/^stream:\s*/, '').replace(/\s*FOUND$/, '') });
        else reject(new Error(`Unexpected ClamAV reply: ${text.slice(0, 80)}`));
      });
      socket.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }
}
/** Used when no scanner is configured (development). Production deployments should set CLAMAV_HOST. */
export class NoopScanner implements VirusScanner {
  scan(): Promise<ScanResult> {
    return Promise.resolve({ clean: true });
  }
}
let scanner: VirusScanner | undefined;
export function virusScanner(): VirusScanner {
  scanner ??= env().CLAMAV_HOST ? new ClamAvScanner(env().CLAMAV_HOST, env().CLAMAV_PORT) : new NoopScanner();
  return scanner;
}
export function setVirusScanner(s: VirusScanner): void {
  scanner = s;
}

export const IMAGE_WIDTHS = [480, 960, 1600] as const;
export const IMAGE_MAX_DIMENSION = 2400;
export interface ProcessedImage {
  id: string;
  width: number;
  height: number;
  variants: { width: number; key: string; buffer: Buffer }[];
  main: { key: string; buffer: Buffer; bytes: number };
}

/**
 * Verify an image by magic bytes and re-encode it with sharp: strips EXIF/metadata,
 * neutralises polyglot files, caps dimensions and produces responsive WebP variants.
 * SVG is rejected (scriptable format).
 */
export async function processImage(buf: Buffer): Promise<ProcessedImage> {
  const ft = await fileTypeFromBuffer(buf);
  if (!ft || !(IMAGE_ALLOWED_MIME as readonly string[]).includes(ft.mime)) {
    throw new AppError('UNSUPPORTED_MEDIA_TYPE', 'Upload a JPEG, PNG, WebP or AVIF image');
  }
  const id = randomUUID();
  const base = sharp(buf, { failOn: 'error', limitInputPixels: 50_000_000 }).rotate();
  const meta = await base.metadata();
  if (!meta.width || !meta.height) throw new AppError('UNSUPPORTED_MEDIA_TYPE', 'Could not read that image');
  const main = await base
    .clone()
    .resize({ width: IMAGE_MAX_DIMENSION, height: IMAGE_MAX_DIMENSION, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  const variants: ProcessedImage['variants'] = [];
  for (const w of IMAGE_WIDTHS) {
    if (w >= main.info.width) continue;
    const b = await base.clone().resize({ width: w, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    variants.push({ width: w, key: `media/${id}-${w}.webp`, buffer: b });
  }
  return {
    id,
    width: main.info.width,
    height: main.info.height,
    variants,
    main: { key: `media/${id}.webp`, buffer: main.data, bytes: main.data.length },
  };
}
