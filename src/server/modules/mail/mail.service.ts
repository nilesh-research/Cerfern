import { waitUntil } from '@vercel/functions';
import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { OutboxModel } from '../../models/system';
import { op } from '../../db/trusted';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}
export interface MailProvider {
  send(msg: MailMessage): Promise<void>;
}

class SmtpProvider implements MailProvider {
  private transporter: Transporter;
  constructor() {
    const e = env();
    this.transporter = nodemailer.createTransport({
      host: e.SMTP_HOST,
      port: e.SMTP_PORT,
      secure: e.SMTP_SECURE,
      ...(e.SMTP_USER ? { auth: { user: e.SMTP_USER, pass: e.SMTP_PASS } } : {}),
    });
  }
  async send(msg: MailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: env().MAIL_FROM,
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      ...(msg.replyTo ? { replyTo: msg.replyTo } : {}),
    });
  }
}
class ResendProvider implements MailProvider {
  async send(msg: MailMessage): Promise<void> {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env().RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env().MAIL_FROM,
        to: [msg.to],
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
        ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
      }),
    });
    if (!res.ok) throw new Error(`Resend responded ${res.status}`);
  }
}
class LogProvider implements MailProvider {
  readonly sent: MailMessage[] = [];
  send(msg: MailMessage): Promise<void> {
    this.sent.push(msg);
    logger.info({ subject: msg.subject }, 'mail (log provider)');
    return Promise.resolve();
  }
}

let provider: MailProvider | undefined;
/** True when a mail provider is configured (MAIL_PROVIDER is not `none`) or a test provider was injected. */
export const mailEnabled = (): boolean => provider !== undefined || env().MAIL_PROVIDER !== 'none';
export function mailProvider(): MailProvider {
  if (!provider) {
    const p = env().MAIL_PROVIDER;
    if (p === 'none') throw new Error('Email is not configured (set RESEND_API_KEY or SMTP_HOST)');
    provider = p === 'resend' ? new ResendProvider() : p === 'log' ? new LogProvider() : new SmtpProvider();
  }
  return provider;
}
export function setMailProvider(p: MailProvider): void {
  provider = p;
}

/** Queue an email. The record is stored first, so a provider outage never loses the message. */
export async function enqueueMail(msg: MailMessage): Promise<void> {
  if (!msg.to) return;
  await OutboxModel.create({ ...msg, replyTo: msg.replyTo ?? '' });
  if (!mailEnabled()) {
    logger.warn({ subject: msg.subject }, 'email queued but not sent: no mail provider configured');
    return;
  }
  // Deliver right away; waitUntil keeps a serverless function alive until the send finishes.
  waitUntil(
    processOutbox(5).catch((err: unknown) => {
      logger.warn({ err }, 'immediate outbox flush failed');
    }),
  );
}

const MAX_ATTEMPTS = 8;
/** Deliver pending emails with exponential backoff (1 min → ~2 h). */
export async function processOutbox(batch = 25): Promise<number> {
  if (!mailEnabled()) return 0;
  let sent = 0;
  for (let i = 0; i < batch; i++) {
    const job = await OutboxModel.findOneAndUpdate(
      { status: 'pending', nextAttemptAt: op({ $lte: new Date() }) },
      { $inc: { attempts: 1 }, $set: { nextAttemptAt: new Date(Date.now() + 5 * 60_000) } },
      { returnDocument: 'after', sort: { nextAttemptAt: 1 } },
    );
    if (!job) break;
    try {
      await mailProvider().send({
        to: job.to,
        subject: job.subject,
        text: job.text,
        html: job.html,
        ...(job.replyTo ? { replyTo: job.replyTo } : {}),
      });
      job.status = 'sent';
      job.sentAt = new Date();
      job.lastError = '';
      sent++;
    } catch (err) {
      const message = err instanceof Error ? err.message.slice(0, 300) : 'send failed';
      job.lastError = message;
      if (job.attempts >= MAX_ATTEMPTS) job.status = 'failed';
      else job.nextAttemptAt = new Date(Date.now() + Math.min(2 ** job.attempts, 128) * 60_000);
      logger.warn({ attempts: job.attempts, message }, 'email delivery failed');
    }
    await job.save();
  }
  return sent;
}
