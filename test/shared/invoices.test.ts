import { describe, expect, it } from 'vitest';
import {
  addDays,
  amountWords,
  boundText,
  defaultInvoiceProfile,
  docTotal,
  invoiceCreateInput,
  invoiceDoc,
  invoiceProfileInput,
  longDate,
  money,
  newInvoiceDoc,
  profileFromDoc,
  quotationToInvoiceDoc,
  readableOn,
  rowAmount,
  toWords,
  type InvoiceDoc,
  type ItemsSection,
  type TotalsSection,
} from '../../src/shared/index';

const profile = defaultInvoiceProfile({
  siteName: 'Cerfern',
  tagline: 'Software engineering',
  email: 'hello@cerfern.test',
  phone: '+94 11 000 0000',
  address: 'Colombo, Sri Lanka',
  website: 'cerfern.test',
});
const items = (d: InvoiceDoc) => d.sections.find((s): s is ItemsSection => s.type === 'items');
const totals = (d: InvoiceDoc) => d.sections.find((s): s is TotalsSection => s.type === 'totals');

describe('invoice templates', () => {
  it('builds valid invoice and quotation documents from the profile', () => {
    for (const kind of ['invoice', 'quotation'] as const) {
      const d = newInvoiceDoc(kind, profile);
      expect(invoiceDoc.safeParse(d).success).toBe(true);
      const h = d.sections[0];
      expect(h?.type === 'header' && h.meta.map((m) => m.bind)).toEqual(['number', 'issueDate', 'dueDate']);
    }
    expect(invoiceProfileInput.safeParse(profile).success).toBe(true);
  });
  it('round-trips business defaults through a document', () => {
    const d = newInvoiceDoc('invoice', profile);
    const h = d.sections[0];
    if (h?.type === 'header') h.brand = 'Cerfern (Pvt) Ltd';
    d.theme.accent = '#123456';
    const p2 = profileFromDoc(d, profile);
    expect(p2.brand).toBe('Cerfern (Pvt) Ltd');
    expect(p2.theme.accent).toBe('#123456');
    expect(p2.bank.kv.map((k) => k.label)).toEqual(profile.bank.kv.map((k) => k.label));
  });
});

describe('invoice money', () => {
  const c = { label: 'LKR', word: 'Rupees', minor: 'Cents', decimals: 2 as const, system: 'international' as const };
  it('computes row amounts from qty × rate, explicit numbers or text', () => {
    const base = { id: 'a', visible: true, name: 'x', desc: '', code: '' };
    expect(rowAmount({ ...base, qty: '2', rate: '1,500', amount: '' }, c)).toMatchObject({ value: 3000, text: 'LKR 3,000.00' });
    expect(rowAmount({ ...base, qty: '', rate: '', amount: 'Included' }, c)).toMatchObject({ value: 0, soft: true });
    expect(rowAmount({ ...base, qty: '3', rate: '10', amount: '25' }, c).value).toBe(25);
    expect(money(-50, c)).toBe('– LKR 50.00');
  });
  it('totals discount, tax and extra lines', () => {
    const d = newInvoiceDoc('invoice', profile);
    const it = items(d);
    const t = totals(d);
    if (!it || !t) throw new Error('template changed');
    it.rows = [
      { ...it.rows[0], id: 'r1', visible: true, name: 'A', desc: '', code: '', qty: '2', rate: '1000', amount: '' },
      { id: 'r2', visible: true, name: 'B', desc: '', code: '', qty: '1', rate: '500', amount: '' },
      { id: 'r3', visible: false, name: 'hidden', desc: '', code: '', qty: '1', rate: '99999', amount: '' },
    ];
    t.discount = { visible: true, label: 'Discount', type: 'percent', value: '10' };
    t.tax = { visible: true, label: 'VAT', percent: 18, zeroText: '' };
    t.extras = [{ id: 'e1', visible: true, label: 'Advance paid', value: '-1000' }];
    // (2500 - 250) × 1.18 - 1000
    expect(docTotal(d)).toBe(1655);
  });
  it('uses a typed amount instead of the items, still applying discount and tax when shown', () => {
    const d = newInvoiceDoc('quotation', profile);
    const t = totals(d);
    const it = items(d);
    if (!t || !it) throw new Error('template changed');
    it.rows = [{ id: 'r1', visible: true, name: 'Design', desc: '', code: '', qty: '', rate: '', amount: '' }];
    expect(docTotal(d)).toBe(0);
    t.total = { ...t.total, mode: 'manual', manual: '75,000' };
    expect(docTotal(d)).toBe(75000);
    t.discount = { visible: true, label: 'Discount', type: 'fixed', value: '5000' };
    t.tax = { visible: true, label: 'VAT', percent: 10, zeroText: '' };
    expect(docTotal(d)).toBe(77000);
    t.discount.visible = false;
    t.tax.visible = false;
    expect(docTotal(d)).toBe(75000);
    expect(invoiceDoc.safeParse(d).success).toBe(true);
    // Older documents (no mode) keep adding up their items.
    const { mode: _m, manual: _v, ...legacyTotal } = t.total;
    t.total = legacyTotal;
    t.tax.visible = true;
    it.rows[0] = { ...it.rows[0], qty: '1', rate: '100' } as (typeof it.rows)[number];
    expect(docTotal(d)).toBe(110);
  });
  it('writes amounts in words in both number systems', () => {
    expect(toWords(1234567, 'international')).toBe('One Million Two Hundred Thirty-Four Thousand Five Hundred Sixty-Seven');
    expect(toWords(1234567, 'indian')).toBe('Twelve Lakh Thirty-Four Thousand Five Hundred Sixty-Seven');
    expect(amountWords(50000.5, c)).toBe('Fifty Thousand Rupees and Fifty Cents Only');
    expect(toWords(0, 'international')).toBe('Zero');
  });
  it('picks readable badge text for light and dark badge colours', () => {
    expect(readableOn('#FFEA00')).toBe('#111111');
    expect(readableOn('#6C47FF')).toBe('#FFFFFF');
    expect(readableOn('nope')).toBe('#FFFFFF');
  });
  it('formats bound dates without time-zone drift', () => {
    expect(longDate('2026-11-06')).toBe('November 6, 2026');
    expect(addDays('2026-12-25', 14)).toBe('2027-01-08');
    expect(boundText('dueDate', { number: 'INV', issueDate: '2026-11-06', dueDate: '', clientName: '' })).toBe('');
  });
});

describe('invoice validation', () => {
  const doc = newInvoiceDoc('quotation', profile);
  it('rejects statuses that do not fit the kind and due dates before the issue date', () => {
    const r = invoiceCreateInput.safeParse({
      kind: 'quotation',
      status: 'paid',
      issueDate: '2026-11-10',
      dueDate: '2026-11-01',
      doc,
    });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path[0]).sort()).toEqual(['dueDate', 'status']);
  });
  it('rejects scripts disguised as images and unknown keys', () => {
    const bad = structuredClone(doc);
    const h = bad.sections[0];
    if (h?.type === 'header') h.logo.image = { src: 'javascript:alert(1)', w: 1, h: 1 };
    expect(invoiceDoc.safeParse(bad).success).toBe(false);
    expect(invoiceDoc.safeParse({ ...doc, extra: 1 }).success).toBe(false);
    const svg = structuredClone(doc);
    const h2 = svg.sections[0];
    if (h2?.type === 'header') h2.logo.image = { src: 'data:image/svg+xml;base64,PHN2Zz4=', w: 1, h: 1 };
    expect(invoiceDoc.safeParse(svg).success).toBe(false);
  });
  it('accepts numbers typed into amount fields (as saved by older files)', () => {
    const d = structuredClone(doc);
    const it = items(d);
    if (!it) throw new Error('template changed');
    const raw = JSON.parse(JSON.stringify(d)) as { sections: { type: string; rows?: Record<string, unknown>[] }[] };
    const rows = raw.sections.find((s) => s.type === 'items')?.rows;
    if (rows?.[0]) rows[0].rate = 2500;
    const parsed = invoiceDoc.parse(raw);
    expect(items(parsed)?.rows[0]?.rate).toBe('2500');
  });
});

describe('quotation → invoice', () => {
  it('swaps labels, resets the badge and drops the client acceptance signature', () => {
    const q = newInvoiceDoc('quotation', profile);
    const inv = quotationToInvoiceDoc(q);
    const h = inv.sections[0];
    expect(h?.type === 'header' && [h.title, h.badge, h.meta.map((m) => m.label)]).toEqual([
      'Invoice',
      'Unpaid',
      ['Invoice #', 'Invoice Date', 'Due Date'],
    ]);
    const p = inv.sections.find((s) => s.type === 'parties');
    expect(p?.type === 'parties' && p.cards.map((c) => c.title)).toEqual(['Billed By', 'Billed To']);
    const terms = inv.sections.find((s) => s.type === 'card' && s.style === 'bullets');
    expect(terms?.type === 'card' && terms.bullets.map((b) => b.lead)).toEqual(['Payment:']);
    const sig = inv.sections.find((s) => s.type === 'signatures');
    expect(sig?.type === 'signatures' && sig.blocks.map((b) => b.above)).toEqual(['For Cerfern']);
    expect(invoiceDoc.safeParse(inv).success).toBe(true);
    // The original is untouched.
    expect(q.sections[0]?.type === 'header' && q.sections[0].title).toBe('Quotation');
  });
});
