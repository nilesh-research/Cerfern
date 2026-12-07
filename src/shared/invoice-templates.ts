import type {
  CardSection,
  DocKv,
  DocSection,
  DocTheme,
  FooterSection,
  HeaderSection,
  InvoiceDoc,
  InvoiceKind,
  InvoiceProfile,
  ItemColumn,
  ItemRow,
  ItemsSection,
  PartiesSection,
  PartyCard,
  SignaturesSection,
  TotalsSection,
} from './invoices';

/* Starting points for new invoices and quotations, built from the site's invoice profile. */

export type ThemeColors = Omit<DocTheme, 'radius' | 'font' | 'scale'>;
export const INVOICE_THEMES = {
  Violet: {
    accent: '#6C47FF',
    onAccent: '#FFFFFF',
    badge: '#F59E0B',
    heading: '#111827',
    body: '#374151',
    muted: '#6B7280',
    border: '#E5E7EB',
    fill: '#F8F9FB',
  },
  Ocean: {
    accent: '#0E7490',
    onAccent: '#FFFFFF',
    badge: '#EA580C',
    heading: '#0B1F2A',
    body: '#334155',
    muted: '#64748B',
    border: '#DCE7EC',
    fill: '#F3F8FA',
  },
  Forest: {
    accent: '#166534',
    onAccent: '#FFFFFF',
    badge: '#CA8A04',
    heading: '#14231A',
    body: '#374137',
    muted: '#66705F',
    border: '#DDE6DA',
    fill: '#F5F8F4',
  },
  Charcoal: {
    accent: '#1F2937',
    onAccent: '#FFFFFF',
    badge: '#DC2626',
    heading: '#111111',
    body: '#3F3F46',
    muted: '#71717A',
    border: '#E4E4E7',
    fill: '#F6F6F7',
  },
  Rose: {
    accent: '#BE185D',
    onAccent: '#FFFFFF',
    badge: '#7C3AED',
    heading: '#2A0F1C',
    body: '#46343C',
    muted: '#7A6670',
    border: '#F1DDE6',
    fill: '#FDF6F9',
  },
  Sand: {
    accent: '#9A5B13',
    onAccent: '#FFFFFF',
    badge: '#0F766E',
    heading: '#2B2014',
    body: '#4A4034',
    muted: '#7C705F',
    border: '#EBE3D6',
    fill: '#FBF8F3',
  },
  /** Cerfern brand: black with the site's yellow badge. */
  Cerfern: {
    accent: '#0A0A0A',
    onAccent: '#FFFFFF',
    badge: '#FFEA00',
    heading: '#0A0A0A',
    body: '#303030',
    muted: '#6B6B6B',
    border: '#E3E3E3',
    fill: '#F7F7F5',
  },
} satisfies Record<string, ThemeColors>;
export type ThemeName = keyof typeof INVOICE_THEMES;

/** Short random id for sections and rows (not security-sensitive). */
export const uid = (): string => Math.random().toString(36).slice(2, 10) || 'x';
export const kvItem = (label: string, value: string, bind?: DocKv['bind']): DocKv => ({
  id: uid(),
  visible: true,
  label,
  value,
  ...(bind ? { bind } : {}),
});
export const itemRow = (name: string, desc: string, o: Partial<ItemRow> = {}): ItemRow => ({
  id: uid(),
  visible: true,
  name,
  desc,
  code: '',
  qty: '',
  rate: '',
  amount: '',
  ...o,
});
export const partyCard = (title: string, name: string, lines: [string, string][], o: Partial<PartyCard> = {}): PartyCard => ({
  id: uid(),
  visible: true,
  title,
  name,
  fill: false,
  lines: lines.map(([l, v]) => kvItem(l, v)),
  ...o,
});
export const itemColumns = (): ItemColumn[] =>
  (
    [
      ['index', '#'],
      ['item', 'Item'],
      ['desc', 'Description'],
      ['code', 'HSN / Code'],
      ['qty', 'Qty'],
      ['rate', 'Rate'],
      ['amount', 'Amount'],
    ] as const
  ).map(([key, label]) => ({ id: uid(), visible: key !== 'code', key, label }));

export function headerSection(o: Partial<HeaderSection> = {}): HeaderSection {
  return {
    id: uid(),
    type: 'header',
    visible: true,
    column: 'full',
    title: 'Invoice',
    badge: 'Unpaid',
    subtitle: '',
    show: { title: true, badge: true, subtitle: true, meta: true, logo: true, brand: true, tagline: true, biz: true },
    meta: [],
    biz: [],
    logo: { mode: 'initials', initials: 'YB', image: null, size: 52, position: 'left' },
    brand: 'Your Business',
    tagline: '',
    ...o,
  };
}
export const partiesSection = (cards: PartyCard[]): PartiesSection => ({
  id: uid(),
  type: 'parties',
  visible: true,
  column: 'full',
  cards,
});
export const itemsSection = (o: Partial<ItemsSection> = {}): ItemsSection => ({
  id: uid(),
  type: 'items',
  visible: true,
  column: 'full',
  descBelow: true,
  columns: itemColumns(),
  rows: [],
  ...o,
});
export const totalsSection = (o: Partial<TotalsSection> = {}): TotalsSection => ({
  id: uid(),
  type: 'totals',
  visible: true,
  column: 'right',
  card: true,
  subtotal: { visible: true, label: 'Sub Total', mode: 'auto', manual: 0 },
  discount: { visible: true, label: 'Discount', type: 'percent', value: 0 },
  tax: { visible: true, label: 'Tax', percent: 0, zeroText: '' },
  extras: [],
  total: { visible: true, label: 'Total' },
  words: { visible: true, label: 'Total in words' },
  ...o,
});
export const cardSection = (title: string, style: CardSection['style'], o: Partial<CardSection> = {}): CardSection => ({
  id: uid(),
  type: 'card',
  visible: true,
  column: 'left',
  title,
  style,
  fill: true,
  valueFont: '',
  valueBold: true,
  kv: [],
  bullets: [],
  text: '',
  note: '',
  noteVisible: false,
  ...o,
});
export const signaturesSection = (blocks: [string, string][], o: Partial<SignaturesSection> = {}): SignaturesSection => ({
  id: uid(),
  type: 'signatures',
  visible: true,
  column: 'right',
  blocks: blocks.map(([above, below]) => ({ id: uid(), visible: true, above, below, image: null })),
  ...o,
});
export const footerSection = (text: string): FooterSection => ({
  id: uid(),
  type: 'footer',
  visible: true,
  column: 'full',
  text,
});

export interface ProfileSeed {
  siteName: string;
  tagline: string;
  email: string;
  phone: string;
  address: string;
  website: string;
}
const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('') || 'C';

/** First-time profile, filled from Site settings. Bank details stay as visible placeholders. */
export function defaultInvoiceProfile(seed: ProfileSeed): InvoiceProfile {
  const biz: DocKv[] = [];
  if (seed.address) biz.push(kvItem('', seed.address));
  biz.push(kvItem('Phone', seed.phone || '[Phone number]'));
  biz.push(kvItem('Email', seed.email || '[Email address]'));
  if (seed.website) biz.push(kvItem('Web', seed.website));
  return {
    brand: seed.siteName || 'Your Business',
    tagline: seed.tagline,
    logo: { mode: 'initials', initials: initialsOf(seed.siteName), image: null, size: 52, position: 'left' },
    biz,
    showBiz: true,
    bank: {
      title: 'Bank Details',
      kv: [
        kvItem('Bank Name', '[Bank name]'),
        kvItem('Account Holder', '[Account holder name]'),
        kvItem('Account Number', '[Account number]'),
        kvItem('Branch', '[Branch]'),
      ],
      note: '',
      noteVisible: false,
    },
    currency: { label: 'LKR', word: 'Rupees', minor: 'Cents', decimals: 2, system: 'international' },
    theme: { ...INVOICE_THEMES.Cerfern, radius: 10, font: 'Inter', scale: 100 },
    prefixes: { invoice: 'INV', quotation: 'QT' },
    dueDays: 14,
    validDays: 30,
  };
}

const copyKv = (a: readonly DocKv[]): DocKv[] => a.map((x) => ({ ...x, id: uid() }));

/** A ready-to-edit document for a new invoice or quotation. Header details are bound to the record fields. */
export function newInvoiceDoc(kind: InvoiceKind, p: InvoiceProfile): InvoiceDoc {
  const isInvoice = kind === 'invoice';
  const word = isInvoice ? 'Invoice' : 'Quotation';
  const header = headerSection({
    title: word,
    badge: isInvoice ? 'Unpaid' : `Valid ${String(p.validDays)} days`,
    subtitle: '',
    meta: [
      kvItem(`${word} #`, '', 'number'),
      kvItem(`${word} Date`, '', 'issueDate'),
      kvItem(isInvoice ? 'Due Date' : 'Valid Until', '', 'dueDate'),
    ],
    biz: copyKv(p.biz),
    logo: structuredClone(p.logo),
    brand: p.brand,
    tagline: p.tagline,
  });
  header.show.biz = p.showBiz;
  header.show.subtitle = false;
  const sections: DocSection[] = [
    header,
    partiesSection([
      partyCard(
        isInvoice ? 'Billed By' : 'Prepared By',
        p.brand,
        p.biz.slice(0, 3).map((b) => [b.label, b.value]),
      ),
      partyCard(
        isInvoice ? 'Billed To' : 'Prepared For',
        '',
        [
          ['', '[Client address]'],
          ['Phone', '[Client phone]'],
          ['Email', '[Client email]'],
        ],
        { bind: 'client' },
      ),
    ]),
    itemsSection({
      rows: [itemRow('Service or product', 'Describe the work or item.', { qty: '1', rate: '' })],
    }),
    cardSection(p.bank.title, 'kv', { kv: copyKv(p.bank.kv), note: p.bank.note, noteVisible: p.bank.noteVisible }),
    cardSection('Terms and Conditions', 'bullets', {
      bullets: (
        (isInvoice
          ? [
              ['', `Please pay within ${String(p.dueDays)} days of the invoice date.`],
              ['', 'Please quote the invoice number when paying.'],
            ]
          : [
              ['Validity:', `This quotation is valid for ${String(p.validDays)} days.`],
              ['Payment:', 'An advance payment is required to start the work; the balance is due on handover.'],
            ]) as [string, string][]
      ).map(([lead, text]) => ({ id: uid(), visible: true, lead, text })),
    }),
    totalsSection({ words: { visible: true, label: `${word} total in words` } }),
    signaturesSection(
      isInvoice
        ? [[`For ${p.brand}`, 'Authorised Signatory']]
        : [
            [`For ${p.brand}`, 'Authorised Signatory'],
            ['Accepted by client', 'Signature & Date'],
          ],
    ),
  ];
  if (isInvoice) sections.splice(5, 0, cardSection('Additional Notes', 'text', { text: 'Thank you for your business.' }));
  return {
    version: 1,
    layoutV3: true,
    fileName: word,
    currency: { ...p.currency },
    theme: { ...p.theme },
    sections,
  };
}

/** Extracts the reusable business defaults from a document (Save as defaults in the studio). */
export function profileFromDoc(doc: InvoiceDoc, base: InvoiceProfile): InvoiceProfile {
  const h = doc.sections.find((s): s is HeaderSection => s.type === 'header');
  const bank = doc.sections.find((s): s is CardSection => s.type === 'card' && s.style === 'kv');
  return {
    ...base,
    brand: h?.brand ?? base.brand,
    tagline: h?.tagline ?? base.tagline,
    logo: h ? structuredClone(h.logo) : base.logo,
    biz: h ? copyKv(h.biz) : base.biz,
    showBiz: h ? h.show.biz : base.showBiz,
    bank: bank ? { title: bank.title, kv: copyKv(bank.kv), note: bank.note, noteVisible: bank.noteVisible } : base.bank,
    currency: { ...doc.currency },
    theme: { ...doc.theme },
  };
}
