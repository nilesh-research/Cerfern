import { randomUUID } from 'node:crypto';
import type { ApplicationSubmission, LeadSubmission } from '@cerfern/shared';
import type { Request } from 'express';
import { Types } from 'mongoose';
import { env } from '../../config/env';
import { hashIp } from '../../lib/crypto';
import { AppError } from '../../lib/errors';
import { verifyTurnstile } from '../../lib/external';
import { detectCv, virusScanner } from '../../lib/files';
import { logger } from '../../lib/logger';
import { storage } from '../../lib/storage';
import { searchText } from '../../models/common';
import { contentModel } from '../../models/content';
import { ApplicationModel, LeadModel } from '../../models/system';
import { enqueueMail } from '../mail/mail.service';
import { applicationAutoReply, applicationTeamMail, leadAutoReply, leadTeamMail } from '../mail/templates';
import { getSettings, visibilityMap } from '../pages/pages.service';

async function requireHuman(req: Request, token: string): Promise<void> {
  if (!(await verifyTurnstile(token, req.ip)))
    throw new AppError('BAD_REQUEST', 'Please complete the verification and try again', {
      turnstileToken: 'Verification failed',
    });
}

/** Store first, then send: an email outage never loses the lead. */
export async function submitLead(req: Request, input: LeadSubmission): Promise<{ id: string }> {
  await requireHuman(req, input.turnstileToken);
  const lead = await LeadModel.create({
    name: input.name,
    email: input.email,
    company: input.company,
    need: input.need,
    preferredDate: input.preferredDate,
    preferredTime: input.preferredTime,
    project: input.project,
    consentAt: new Date(),
    ipHash: hashIp(req.ip),
    search: searchText(input.name, input.email, input.company, input.need),
  });
  try {
    const s = await getSettings();
    const team = leadTeamMail(input, `${env().WEB_ORIGIN}/admin/leads?open=${String(lead._id)}`);
    await enqueueMail({ to: env().MAIL_TEAM_TO, replyTo: input.email, ...team });
    await enqueueMail({ to: input.email, ...leadAutoReply(input.name, s.siteName) });
  } catch (err) {
    logger.error({ err }, 'failed to queue lead emails');
  }
  return { id: String(lead._id) };
}

export async function submitApplication(
  req: Request,
  input: ApplicationSubmission,
  file: Express.Multer.File | undefined,
): Promise<{ id: string }> {
  if (!file) throw new AppError('VALIDATION_FAILED', 'Please attach your CV', { cv: 'Please attach your CV' });
  await requireHuman(req, input.turnstileToken);
  if ((await visibilityMap()).careers) throw new AppError('NOT_FOUND', 'Applications are closed');
  const job = await contentModel('jobs')
    .findOne({ _id: new Types.ObjectId(input.jobId), status: 'open' })
    .select('title')
    .lean<{ _id: Types.ObjectId; title: string }>();
  if (!job) throw new AppError('BAD_REQUEST', 'This role is no longer accepting applications');
  const cv = await detectCv(file.buffer, file.originalname);
  const scan = await virusScanner().scan(file.buffer);
  if (!scan.clean) {
    logger.warn({ signature: scan.signature }, 'infected CV rejected');
    throw new AppError('UNSUPPORTED_MEDIA_TYPE', 'This file could not be accepted. Please upload a different copy.');
  }
  const key = `cvs/${randomUUID()}.${cv.ext}`;
  const cvName = `${
    input.name
      .replace(/[^\w\- ]/g, '')
      .trim()
      .replace(/\s+/g, '-') || 'cv'
  }-cv.${cv.ext}`.slice(0, 120);
  await storage().putPrivate(key, file.buffer, cv.mime, cvName);
  try {
    const app = await ApplicationModel.create({
      jobId: job._id,
      jobTitle: job.title,
      name: input.name,
      email: input.email,
      phone: input.phone,
      linkedin: input.linkedin,
      portfolio: input.portfolio,
      message: input.message,
      cvKey: key,
      cvName,
      cvSize: file.size,
      cvMime: cv.mime,
      consentAt: new Date(),
      ipHash: hashIp(req.ip),
      search: searchText(input.name, input.email, job.title),
    });
    try {
      const s = await getSettings();
      await enqueueMail({
        to: env().MAIL_TEAM_TO,
        replyTo: input.email,
        ...applicationTeamMail(
          { ...input, jobTitle: job.title },
          `${env().WEB_ORIGIN}/admin/applications?open=${String(app._id)}`,
        ),
      });
      await enqueueMail({ to: input.email, ...applicationAutoReply(input.name, job.title, s.siteName) });
    } catch (err) {
      logger.error({ err }, 'failed to queue application emails');
    }
    return { id: String(app._id) };
  } catch (err) {
    await storage()
      .deletePrivate(key)
      .catch(() => undefined);
    throw err;
  }
}
