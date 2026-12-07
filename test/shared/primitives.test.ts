import { describe, expect, it } from 'vitest';
import {
  csvCell,
  escapeRegex,
  httpUrl,
  leadSubmission,
  listQuery,
  optionalUrl,
  slugify,
  textOn,
  serviceInput,
  image,
} from '../../src/shared/index';
import { z } from 'zod';

describe('httpUrl', () => {
  it('accepts http(s)', () => {
    expect(httpUrl.safeParse('https://cerfern.com/a?b=1').success).toBe(true);
  });
  it.each(['javascript:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', '//evil.com', 'ftp://x.com', ' JaVaScRiPt:alert(1)'])(
    'rejects %s',
    (u) => {
      expect(httpUrl.safeParse(u).success).toBe(false);
    },
  );
  it('optionalUrl allows empty', () => {
    expect(optionalUrl.parse('')).toBe('');
  });
});

describe('csvCell', () => {
  it.each(['=SUM(A1)', '+1', '-1', '@cmd', '\tx'])('neutralises formula %s', (v) => {
    expect(csvCell(v).startsWith(`"'`)).toBe(true);
  });
  it('escapes quotes', () => {
    expect(csvCell('a"b')).toBe('"a""b"');
  });
});

describe('helpers', () => {
  it('escapeRegex', () => {
    expect(escapeRegex('a.*b')).toBe('a\\.\\*b');
  });
  it('slugify', () => {
    expect(slugify('Senior Full-Stack Engineer (React / Node.js)')).toBe('senior-full-stack-engineer-react-node-js');
  });
  it('textOn', () => {
    expect(textOn('#ffea00')).toBe('#0a0a0a');
    expect(textOn('#0a0a0a')).toBe('#ffffff');
  });
});

describe('strict schemas', () => {
  it('rejects unknown keys (mass assignment)', () => {
    const r = serviceInput.safeParse({ title: 'x', desc: 'y', createdBy: 'me' });
    expect(r.success).toBe(false);
  });
  it('rejects operator objects (NoSQL injection)', () => {
    const r = serviceInput.safeParse({ title: { $gt: '' }, desc: 'y' });
    expect(r.success).toBe(false);
  });
  it('image requires alt unless decorative', () => {
    expect(image.safeParse({ url: '/placeholders/a.svg', alt: '' }).success).toBe(false);
    expect(image.safeParse({ url: '/placeholders/a.svg', alt: '', decorative: true }).success).toBe(true);
    expect(image.safeParse({ url: 'javascript:alert(1)', alt: 'x' }).success).toBe(false);
  });
});

describe('listQuery', () => {
  const q = listQuery(['order', 'createdAt'], { status: z.enum(['new', 'won']).optional() }, '-createdAt');
  it('caps limit and defaults', () => {
    expect(q.parse({ limit: '5000' }).limit).toBe(100);
    expect(q.parse({}).page).toBe(1);
  });
  it('falls back on bad sort / page 0', () => {
    const r = q.parse({ sort: 'password', page: '0' });
    expect(r.sort).toBe('-createdAt');
    expect(r.page).toBe(1);
  });
  it('rejects unknown filters', () => {
    expect(q.safeParse({ role: 'admin' }).success).toBe(false);
  });
});

describe('leadSubmission', () => {
  const ok = {
    name: 'Jane Doe',
    email: 'jane@acme.com',
    need: 'Dedicated team',
    project: 'A booking platform for clinics',
    consent: true,
  };
  it('accepts a valid lead', () => {
    expect(leadSubmission.safeParse(ok).success).toBe(true);
  });
  it('rejects header injection in name', () => {
    expect(leadSubmission.safeParse({ ...ok, name: 'a\r\nBcc: x@y.com' }).success).toBe(false);
  });
  it('rejects filled honeypot', () => {
    expect(leadSubmission.safeParse({ ...ok, website: 'http://spam' }).success).toBe(false);
  });
  it('requires consent', () => {
    expect(leadSubmission.safeParse({ ...ok, consent: false }).success).toBe(false);
  });
  it('rejects weekend dates and odd times', () => {
    expect(leadSubmission.safeParse({ ...ok, preferredDate: '2026-11-14' }).success).toBe(false);
    expect(leadSubmission.safeParse({ ...ok, preferredTime: '08:15' }).success).toBe(false);
  });
});

describe('resource list filters', () => {
  it('never reuse reserved list-contract query parameters', async () => {
    const { RESOURCES } = await import('../../src/shared/resources');
    const reserved = new Set(['page', 'limit', 'sort', 'q', 'active', 'open', 'new']);
    for (const def of Object.values(RESOURCES))
      for (const f of def.filters) expect(reserved.has(f.param), `${def.key}.${f.param}`).toBe(false);
  });
});
