import { z } from 'zod';
import { hexColor, isoDate, singleLine, text } from './primitives';

/* ======================================================================================================
   Invoices & quotations (admin only).
   A record = searchable metadata (kind, number, status, client, dates, computed total) + the document:
   an ordered list of typed sections that the admin "invoice studio" edits and renders to PDF / Word.
   ====================================================================================================== */

export const INVOICE_KINDS = ['invoice', 'quotation'] as const;
export type InvoiceKind = (typeof INVOICE_KINDS)[number];
export const INVOICE_STATUSES = ['draft', 'sent', 'paid', 'overdue', 'cancelled'] as const;
export const QUOTATION_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'expired'] as const;
export const DOC_STATUSES = ['draft', 'sent', 'paid', 'overdue', 'cancelled', 'accepted', 'declined', 'expired'] as const;
export type DocStatus = (typeof DOC_STATUSES)[number];
export const statusesFor = (kind: InvoiceKind): readonly DocStatus[] =>
  kind === 'invoice' ? INVOICE_STATUSES : QUOTATION_STATUSES;

export const INVOICE_FONTS = ['Inter', 'Manrope', 'DM Sans', 'IBM Plex Sans', 'Lora', 'Arial'] as const;
export const VALUE_FONTS = ['', 'typewriter', 'oldtype', 'mono'] as const;
export const ITEM_COLUMNS = ['index', 'item', 'desc', 'code', 'qty', 'rate', 'amount'] as const;
export type ItemColumnKey = (typeof ITEM_COLUMNS)[number];
/** Values that a header detail row or contact card can take from the record instead of free text. */
export const DOC_BINDS = ['number', 'issueDate', 'dueDate', 'client'] as const;
export type DocBind = (typeof DOC_BINDS)[number];

/** Largest embedded image (logo / signature) as a data URI. Images are downscaled in the browser before this. */
export const INVOICE_IMAGE_MAX = 700_000;
/** Request body limit for the invoice endpoints (documents carry embedded images). */
export const INVOICE_BODY_LIMIT = '2mb';

const sid = z.string().regex(/^[A-Za-z0-9_-]{1,24}$/, { error: 'Invalid id' });
const flag = z.boolean();
const column = z.enum(['full', 'left', 'right']);
const label = text(160);
const long = text(4000);
/** Amount-like fields are typed freely in the editor (numbers, or text such as "Included"). */
const amountText = z.union([z.number().transform(String), text(80)]);
const numberLike = z.union([z.number(), text(40)]);

export const invoiceImage = z
  .strictObject({
    src: z
      .string()
      .max(INVOICE_IMAGE_MAX, { error: 'That image is too large - use a smaller file' })
      .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/, { error: 'Unsupported image' }),
    w: z.number().int().min(1).max(4000),
    h: z.number().int().min(1).max(4000),
  })
  .nullable();
export type InvoiceImage = NonNullable<z.infer<typeof invoiceImage>>;

const kv = z.strictObject({
  id: sid,
  visible: flag,
  label,
  value: long,
  bind: z.enum(DOC_BINDS).optional(),
});
export type DocKv = z.infer<typeof kv>;

export const invoiceLogo = z.strictObject({
  mode: z.enum(['initials', 'image']),
  initials: text(4),
  image: invoiceImage,
  size: z.number().int().min(20).max(140).optional(),
  position: z.enum(['left', 'right']).optional(),
});
export type DocLogo = z.infer<typeof invoiceLogo>;

const header = z.strictObject({
  id: sid,
  type: z.literal('header'),
  visible: flag,
  column,
  title: label,
  badge: label,
  subtitle: text(300),
  show: z.strictObject({
    title: flag,
    badge: flag,
    subtitle: flag,
    meta: flag,
    logo: flag,
    brand: flag,
    tagline: flag,
    biz: flag,
  }),
  meta: z.array(kv).max(30),
  biz: z.array(kv).max(20),
  logo: invoiceLogo,
  brand: label,
  tagline: text(300),
});
const partyCard = z.strictObject({
  id: sid,
  visible: flag,
  title: label,
  name: label,
  fill: flag,
  bind: z.enum(DOC_BINDS).optional(),
  lines: z.array(kv).max(20),
});
const parties = z.strictObject({ id: sid, type: z.literal('parties'), visible: flag, column, cards: z.array(partyCard).max(6) });
const itemColumn = z.strictObject({ id: sid, visible: flag, key: z.enum(ITEM_COLUMNS), label });
const itemRow = z.strictObject({
  id: sid,
  visible: flag,
  name: text(300),
  desc: long,
  code: amountText,
  qty: amountText,
  rate: amountText,
  amount: amountText,
});
const items = z.strictObject({
  id: sid,
  type: z.literal('items'),
  visible: flag,
  column,
  descBelow: flag,
  columns: z.array(itemColumn).max(7),
  rows: z.array(itemRow).max(300),
});
const totals = z.strictObject({
  id: sid,
  type: z.literal('totals'),
  visible: flag,
  column,
  card: flag,
  subtotal: z.strictObject({ visible: flag, label, mode: z.enum(['auto', 'manual']), manual: numberLike }),
  discount: z.strictObject({ visible: flag, label, type: z.enum(['percent', 'fixed']), value: numberLike }),
  tax: z.strictObject({ visible: flag, label, percent: numberLike, zeroText: label }),
  extras: z.array(z.strictObject({ id: sid, visible: flag, label, value: numberLike })).max(20),
  /**
   * mode "manual": the amount is typed in instead of adding up the items (items may have no prices). Discount, tax and
   * extra lines still apply when shown; with them hidden the typed amount is the total.
   */
  total: z.strictObject({ visible: flag, label, mode: z.enum(['auto', 'manual']).optional(), manual: numberLike.optional() }),
  words: z.strictObject({ visible: flag, label }),
});
const card = z.strictObject({
  id: sid,
  type: z.literal('card'),
  visible: flag,
  column,
  title: label,
  style: z.enum(['kv', 'bullets', 'text']),
  fill: flag,
  valueFont: z.enum(VALUE_FONTS),
  valueBold: flag,
  kv: z.array(kv).max(40),
  bullets: z.array(z.strictObject({ id: sid, visible: flag, lead: label, text: long })).max(40),
  text: long,
  note: long,
  noteVisible: flag,
});
const signatures = z.strictObject({
  id: sid,
  type: z.literal('signatures'),
  visible: flag,
  column,
  blocks: z.array(z.strictObject({ id: sid, visible: flag, above: label, below: label, image: invoiceImage })).max(4),
});
const footer = z.strictObject({ id: sid, type: z.literal('footer'), visible: flag, column, text: long });

export const docSection = z.discriminatedUnion('type', [header, parties, items, totals, card, signatures, footer]);
export type DocSection = z.infer<typeof docSection>;
export type HeaderSection = z.infer<typeof header>;
export type PartiesSection = z.infer<typeof parties>;
export type PartyCard = z.infer<typeof partyCard>;
export type ItemsSection = z.infer<typeof items>;
export type ItemRow = z.infer<typeof itemRow>;
export type ItemColumn = z.infer<typeof itemColumn>;
export type TotalsSection = z.infer<typeof totals>;
export type CardSection = z.infer<typeof card>;
export type SignaturesSection = z.infer<typeof signatures>;
export type FooterSection = z.infer<typeof footer>;
export type SectionType = DocSection['type'];

export const docCurrency = z.strictObject({
  label: text(12),
  word: text(30),
  minor: text(30),
  decimals: z.union([z.literal(0), z.literal(2)]),
  system: z.enum(['international', 'indian']),
});
export type DocCurrency = z.infer<typeof docCurrency>;

export const docTheme = z.strictObject({
  accent: hexColor,
  onAccent: hexColor,
  badge: hexColor,
  heading: hexColor,
  body: hexColor,
  muted: hexColor,
  border: hexColor,
  fill: hexColor,
  radius: z.number().int().min(0).max(20),
  font: z.enum(INVOICE_FONTS),
  scale: z.number().int().min(85).max(120),
});
export type DocTheme = z.infer<typeof docTheme>;

export const invoiceDoc = z.strictObject({
  version: z.literal(1),
  layoutV3: z.boolean().optional(),
  fileName: text(120),
  currency: docCurrency,
  theme: docTheme,
  sections: z.array(docSection).max(40),
});
export type InvoiceDoc = z.infer<typeof invoiceDoc>;

/* ---------------- record ---------------- */
const docNumber = singleLine(40).refine((s) => s === '' || /^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/.test(s), {
  error: 'Use letters, numbers, spaces and - _ . /',
});
const dueDate = z.union([z.literal(''), isoDate]);

/** Cross-field rules shared by create and update (status must fit the kind; due date not before issue date). */
export function recordProblems(v: {
  kind: InvoiceKind;
  status: DocStatus;
  issueDate: string;
  dueDate: string;
}): { path: 'status' | 'dueDate'; message: string }[] {
  const out: { path: 'status' | 'dueDate'; message: string }[] = [];
  if (!statusesFor(v.kind).includes(v.status))
    out.push({ path: 'status', message: `That status is not available for a ${v.kind}` });
  if (v.dueDate && v.dueDate < v.issueDate)
    out.push({ path: 'dueDate', message: 'This date must be on or after the issue date' });
  return out;
}

/** Create: the number may be left blank - the API assigns the next one (INV-2026-0001). */
export const invoiceCreateInput = z
  .strictObject({
    kind: z.enum(INVOICE_KINDS),
    number: docNumber.default(''),
    status: z.enum(DOC_STATUSES).default('draft'),
    clientName: text(160).default(''),
    issueDate: isoDate,
    dueDate: dueDate.default(''),
    doc: invoiceDoc,
  })
  .superRefine((v, ctx) => {
    for (const p of recordProblems(v)) ctx.addIssue({ code: 'custom', path: [p.path], message: p.message });
  });
export type InvoiceCreateInput = z.input<typeof invoiceCreateInput>;

/** Update: the kind of an existing record never changes (convert a quotation to create an invoice). */
export const invoiceUpdateInput = z.strictObject({
  number: docNumber.pipe(z.string().min(1, { error: 'Number is required' })),
  status: z.enum(DOC_STATUSES),
  clientName: text(160),
  issueDate: isoDate,
  dueDate,
  doc: invoiceDoc,
});
export type InvoiceUpdateInput = z.input<typeof invoiceUpdateInput>;

export const invoiceBulkInput = z.strictObject({
  ids: z
    .array(z.string().regex(/^[a-f0-9]{24}$/))
    .min(1)
    .max(500),
  action: z.enum(['delete', 'setStatus']),
  status: z.enum(DOC_STATUSES).optional(),
});

/** Business defaults used to start new documents (one per site). */
export const invoiceProfileInput = z.strictObject({
  brand: label,
  tagline: text(300),
  logo: invoiceLogo,
  biz: z.array(kv).max(20),
  showBiz: flag,
  bank: z.strictObject({ title: label, kv: z.array(kv).max(20), note: long, noteVisible: flag }),
  currency: docCurrency,
  theme: docTheme,
  prefixes: z.strictObject({
    invoice: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{1,8}$/),
    quotation: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{1,8}$/),
  }),
  dueDays: z.number().int().min(0).max(365),
  validDays: z.number().int().min(0).max(365),
});
export type InvoiceProfile = z.infer<typeof invoiceProfileInput>;

export interface InvoiceTotalsByCurrency {
  currency: string;
  total: number;
  count: number;
}
export interface InvoiceSummaryStats {
  byStatus: Record<string, number>;
  /** Invoices sent and not yet paid. */
  outstanding: InvoiceTotalsByCurrency[];
  /** Paid invoices issued this calendar year. */
  paidThisYear: InvoiceTotalsByCurrency[];
  /** Quotations sent and awaiting an answer. */
  openQuotes: InvoiceTotalsByCurrency[];
}

/** Shape returned by the API for list rows and the editor. */
export interface InvoiceSummary {
  id: string;
  kind: InvoiceKind;
  number: string;
  status: DocStatus;
  clientName: string;
  issueDate: string;
  dueDate: string;
  total: number;
  currency: string;
  convertedFrom: string | null;
  convertedTo: string | null;
  /** A sent invoice whose due date has passed (derived, not stored). */
  overdue: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface InvoiceRecord extends InvoiceSummary {
  doc: InvoiceDoc;
}
/** Record fields the document can display through `bind`. */
export interface BoundFields {
  number: string;
  issueDate: string;
  dueDate: string;
  clientName: string;
}

/* ======================================================================================================
   Money, totals and amount in words (shared so the API stores the same total the PDF shows).
   ====================================================================================================== */
export function num(v: unknown): number | null {
  if (v === '' || v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const n = parseFloat(v.replace(/,/g, ''));
  return Number.isNaN(n) ? null : n;
}
export function fmtAmount(n: number, c: DocCurrency): string {
  const d = c.decimals;
  return (Math.round(n * 10 ** d) / 10 ** d).toLocaleString(c.system === 'indian' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
}
export function money(n: number, c: DocCurrency): string {
  const l = c.label.trim();
  return `${n < 0 ? '– ' : ''}${l ? `${l} ` : ''}${fmtAmount(Math.abs(n), c)}`;
}
export interface RowAmount {
  text: string;
  value: number;
  soft: boolean;
}
/** Amount column: an explicit amount (number or text like "Included"), else Qty × Rate. */
export function rowAmount(r: ItemRow, c: DocCurrency): RowAmount {
  const t = r.amount.trim();
  if (t !== '') {
    const n = /^[-\d.,\s]+$/.test(t) ? num(t) : null;
    return n != null ? { text: money(n, c), value: n, soft: false } : { text: t, value: 0, soft: true };
  }
  const rate = num(r.rate);
  if (rate == null) return { text: '', value: 0, soft: true };
  const q = num(r.qty);
  const v = (q ?? 1) * rate;
  return { text: money(v, c), value: v, soft: false };
}
const visible = <T extends { visible: boolean }>(a: readonly T[]): T[] => a.filter((x) => x.visible);
export function itemsTotal(doc: InvoiceDoc): number {
  const s = doc.sections.find((x): x is ItemsSection => x.type === 'items' && x.visible);
  return s ? visible(s.rows).reduce((a, r) => a + rowAmount(r, doc.currency).value, 0) : 0;
}
export interface Totals {
  sub: number;
  disc: number;
  dv: number;
  taxable: number;
  tax: number;
  tp: number;
  ex: number;
  total: number;
}
/** True when the amount is typed in rather than added up from the items. */
export const isManualTotal = (t: TotalsSection): boolean => t.total.mode === 'manual';
/** Where a typed amount lives: the totals' own field, or the older "sub total entered manually" setting. */
export function typedAmountPath(t: TotalsSection): 'total.manual' | 'subtotal.manual' | null {
  if (isManualTotal(t)) return 'total.manual';
  return t.subtotal.mode === 'manual' ? 'subtotal.manual' : null;
}
export function calcTotals(doc: InvoiceDoc, t: TotalsSection): Totals {
  const typed = typedAmountPath(t);
  const sub =
    typed === 'total.manual'
      ? (num(t.total.manual) ?? 0)
      : typed === 'subtotal.manual'
        ? (num(t.subtotal.manual) ?? 0)
        : itemsTotal(doc);
  const dv = num(t.discount.value) ?? 0;
  const disc = t.discount.visible ? (t.discount.type === 'percent' ? (sub * dv) / 100 : dv) : 0;
  const taxable = sub - disc;
  const tp = num(t.tax.percent) ?? 0;
  const tax = t.tax.visible ? (taxable * tp) / 100 : 0;
  const ex = visible(t.extras).reduce((a, e) => a + (num(e.value) ?? 0), 0);
  return { sub, disc, dv, taxable, tax, tp, ex, total: taxable + tax + ex };
}
/** The document's grand total: the first visible totals box, or the sum of the items when there is none. */
export function docTotal(doc: InvoiceDoc): number {
  const t = doc.sections.find((x): x is TotalsSection => x.type === 'totals' && x.visible);
  const v = t ? calcTotals(doc, t).total : itemsTotal(doc);
  return Math.round(v * 100) / 100;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const w99 = (n: number): string =>
  n < 20 ? (ONES[n] ?? '') : `${TENS[Math.floor(n / 10)] ?? ''}${n % 10 ? `-${ONES[n % 10] ?? ''}` : ''}`;
const w999 = (n: number): string => {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h] ?? ''} Hundred` : '', r ? w99(r) : ''].filter(Boolean).join(' ');
};
export function toWords(input: number, system: DocCurrency['system']): string {
  let n = Math.floor(Math.abs(input));
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  if (system === 'indian') {
    const cr = Math.floor(n / 1e7);
    n %= 1e7;
    const lk = Math.floor(n / 1e5);
    n %= 1e5;
    const th = Math.floor(n / 1e3);
    n %= 1e3;
    if (cr) parts.push(`${toWords(cr, 'indian')} Crore`);
    if (lk) parts.push(`${w99(lk)} Lakh`);
    if (th) parts.push(`${w99(th)} Thousand`);
    if (n) parts.push(w999(n));
  } else {
    for (const [v, l] of [
      [1e12, 'Trillion'],
      [1e9, 'Billion'],
      [1e6, 'Million'],
      [1e3, 'Thousand'],
    ] as const) {
      const q = Math.floor(n / v);
      if (q) {
        parts.push(`${w999(q)} ${l}`);
        n %= v;
      }
    }
    if (n) parts.push(w999(n));
  }
  return parts.join(' ');
}
export function amountWords(total: number, c: DocCurrency): string {
  const whole = Math.floor(Math.abs(total));
  const frac = c.decimals ? Math.round((Math.abs(total) - whole) * 100) : 0;
  let s = toWords(whole, c.system) + (c.word ? ` ${c.word}` : '');
  if (frac) s += ` and ${toWords(frac, c.system)}${c.minor ? ` ${c.minor}` : ''}`;
  return `${s} Only`;
}

/** Black or white, whichever reads better on the given background (WCAG relative luminance). */
export function readableOn(hex: string): '#111111' | '#FFFFFF' {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return '#FFFFFF';
  const lin = (h: string | undefined) => {
    const c = parseInt(h ?? '0', 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin(m[1]) + 0.7152 * lin(m[2]) + 0.0722 * lin(m[3]);
  // Contrast against white vs. against near-black (#111): pick the larger.
  return (L + 0.05) / 0.0552 > 1.05 / (L + 0.05) ? '#111111' : '#FFFFFF';
}

/** "November 6, 2026" from an ISO date, independent of the viewer's time zone. */
export function longDate(iso: string): string {
  if (!iso) return '';
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}
export function boundText(bind: DocBind, f: BoundFields): string {
  switch (bind) {
    case 'number':
      return f.number;
    case 'issueDate':
      return longDate(f.issueDate);
    case 'dueDate':
      return longDate(f.dueDate);
    case 'client':
      return f.clientName;
  }
}
/** ISO date `days` after `iso`. */
export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/* ---------------- quotation → invoice ---------------- */
const swapWords = (s: string): string =>
  s
    .replace(/\bQuotations?\b/g, 'Invoice')
    .replace(/\bquotations?\b/g, 'invoice')
    .replace(/\bQUOTATION\b/g, 'INVOICE')
    .replace(/\bQuote\b/g, 'Invoice')
    .replace(/\bPrepared By\b/gi, 'Billed By')
    .replace(/\bPrepared For\b/gi, 'Billed To')
    .replace(/\bValid Until\b/gi, 'Due Date');

/** Turns an accepted quotation's document into the matching invoice document (labels, badge, signatures). */
export function quotationToInvoiceDoc(doc: InvoiceDoc): InvoiceDoc {
  const d = structuredClone(doc);
  d.fileName = swapWords(d.fileName) || 'Invoice';
  for (const s of d.sections) {
    switch (s.type) {
      case 'header':
        s.title = swapWords(s.title);
        s.badge = s.badge ? 'Unpaid' : s.badge;
        for (const m of s.meta) m.label = swapWords(m.label);
        break;
      case 'parties':
        for (const c of s.cards) c.title = swapWords(c.title);
        break;
      case 'totals':
        s.total.label = swapWords(s.total.label);
        s.words.label = swapWords(s.words.label);
        break;
      case 'card':
        s.title = swapWords(s.title);
        s.note = swapWords(s.note);
        // A quotation's validity period means nothing on an invoice.
        s.bullets = s.bullets.filter((b) => !/^validity\b/i.test(b.lead.trim()) && !/\bquotation is valid\b/i.test(b.text));
        break;
      case 'signatures': {
        const keep = s.blocks.filter((b) => !/^accepted by/i.test(b.above));
        if (keep.length) s.blocks = keep;
        break;
      }
      case 'items':
      case 'footer':
        break;
    }
  }
  return d;
}
