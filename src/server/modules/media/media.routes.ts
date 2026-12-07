import { escapeRegex, IMAGE_MAX_BYTES, listQuery, mediaUpdateInput, pageMeta } from '@cerfern/shared';
import { Router } from 'express';
import multer from 'multer';
import { Types } from 'mongoose';
import { z } from 'zod';
import { AppError, notFound } from '../../lib/errors';
import { processImage } from '../../lib/files';
import { body, noContent, ok, okList, param, parse, query } from '../../lib/http';
import { storage } from '../../lib/storage';
import { MediaModel } from '../../models/system';
import { searchText } from '../../models/common';
import { uploadLimiter } from '../../middleware/rate-limit';
import { asyncHandler } from '../../middleware/security';
import { requireRole } from '../auth/auth.middleware';
import { audit } from '../audit/audit.service';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: IMAGE_MAX_BYTES, files: 1, fields: 4, fieldSize: 1024 },
});
const uploadFields = z.strictObject({
  alt: z.string().trim().max(250).default(''),
  decorative: z.enum(['true', 'false']).default('false'),
});
const mediaQuery = listQuery(['createdAt', 'bytes'], {}, '-createdAt');

const serialize = (m: Record<string, unknown>) => {
  const { _id, createdBy: _c, updatedBy: _u, search: _s, ...rest } = m;
  return { id: String(_id), ...rest };
};

export function mediaRouter(): Router {
  const r = Router();
  const editors = requireRole('admin', 'editor');
  r.post(
    '/uploads/image',
    editors,
    uploadLimiter(),
    upload.single('file'),
    asyncHandler(async (req, res) => {
      if (!req.file) throw new AppError('BAD_REQUEST', 'Choose an image to upload');
      const f = parse(uploadFields, req.body);
      if (f.decorative !== 'true' && !f.alt)
        throw new AppError('VALIDATION_FAILED', 'Alt text is required', {
          alt: 'Describe the image for people using screen readers',
        });
      const img = await processImage(req.file.buffer);
      const url = await storage().putPublic(img.main.key, img.main.buffer, 'image/webp');
      const variants = await Promise.all(
        img.variants.map(async (v) => ({
          width: v.width,
          key: v.key,
          url: await storage().putPublic(v.key, v.buffer, 'image/webp'),
        })),
      );
      const originalName = req.file.originalname.replace(/[^\w.\- ]/g, '_').slice(0, 200);
      const doc = await MediaModel.create({
        key: img.main.key,
        url,
        variants,
        mime: 'image/webp',
        width: img.width,
        height: img.height,
        bytes: img.main.bytes,
        alt: f.decorative === 'true' ? '' : f.alt,
        originalName,
        search: searchText(f.alt, originalName),
        createdBy: req.user?.id ?? null,
      });
      await audit(req, { action: 'media.upload', target: 'media', targetId: String(doc._id) });
      ok(res, serialize(doc.toObject()), 201);
    }),
  );
  r.get(
    '/media',
    editors,
    asyncHandler(async (req, res) => {
      const q = query(req, mediaQuery);
      const filter = q.q ? { search: new RegExp(escapeRegex(q.q.toLowerCase())) } : {};
      const [rows, total] = await Promise.all([
        MediaModel.find(filter)
          .sort(q.sort.startsWith('-') ? { [q.sort.slice(1)]: -1 } : { [q.sort]: 1 })
          .skip((q.page - 1) * q.limit)
          .limit(q.limit)
          .lean(),
        MediaModel.countDocuments(filter),
      ]);
      okList(
        res,
        rows.map((x) => serialize(x as unknown as Record<string, unknown>)),
        pageMeta(q.page, q.limit, total),
      );
    }),
  );
  r.put(
    '/media/:id',
    editors,
    asyncHandler(async (req, res) => {
      const id = param(req, 'id');
      if (!Types.ObjectId.isValid(id)) throw notFound('Image');
      const { alt } = body(req, mediaUpdateInput);
      const d = await MediaModel.findByIdAndUpdate(
        id,
        { $set: { alt, search: searchText(alt), updatedBy: req.user?.id ?? null } },
        { returnDocument: 'after' },
      ).lean();
      if (!d) throw notFound('Image');
      ok(res, serialize(d));
    }),
  );
  r.delete(
    '/media/:id',
    requireRole('admin'),
    asyncHandler(async (req, res) => {
      const id = param(req, 'id');
      if (!Types.ObjectId.isValid(id)) throw notFound('Image');
      const d = await MediaModel.findByIdAndDelete(id).lean();
      if (!d) throw notFound('Image');
      await Promise.all([
        storage().deletePublic(d.key),
        ...d.variants.map((v) => (v.key ? storage().deletePublic(v.key) : Promise.resolve())),
      ]);
      await audit(req, { action: 'media.delete', target: 'media', targetId: id });
      noContent(res);
    }),
  );
  return r;
}
