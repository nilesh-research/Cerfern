import { defaultInvoiceProfile, invoiceDoc, newInvoiceDoc, type BoundFields, type InvoiceDoc } from '@cerfern/shared';
import { describe, expect, it, vi } from 'vitest';
import { getPath, setPath } from '@/lib/invoices/paths';
import { docHTML, esc, groups, safeImg } from '@/lib/invoices/render';
import { InvoiceStudio } from '@/lib/invoices/studio';
import legacy from './fixtures/invoice-studio-v1.json';

const profile = defaultInvoiceProfile({
  siteName: 'Cerfern',
  tagline: '',
  email: 'a@b.test',
  phone: '',
  address: '',
  website: '',
});
const fields: BoundFields = { number: 'INV-2026-0007', issueDate: '2026-11-21', dueDate: '2026-12-05', clientName: 'Acme' };

describe('invoice document rendering', () => {
  it('fills bound values from the record and keeps them out of free-text editing', () => {
    const html = docHTML({ doc: newInvoiceDoc('invoice', profile), fields, edit: true });
    expect(html).toContain('INV-2026-0007');
    expect(html).toContain('November 21, 2026');
    expect(html).toContain('data-bound="client"');
    expect(html).not.toContain('data-e="sections.0.meta.0.value"');
  });
  it('escapes everything typed into the document', () => {
    const doc = newInvoiceDoc('invoice', profile);
    const h = doc.sections[0];
    if (h?.type === 'header') h.title = '<img src=x onerror=alert(1)>';
    const html = docHTML({ doc, fields: { ...fields, clientName: '"><script>x</script>' }, edit: false });
    expect(html).not.toMatch(/<img src=x|<script>/);
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(esc(`a"b'c&`)).toBe('a&quot;b&#39;c&amp;');
    expect(safeImg('javascript:alert(1)')).toBe('');
    expect(safeImg('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
  });
  it('shows a typed amount with the rows that are switched on, editable on the page', () => {
    const doc = newInvoiceDoc('quotation', profile);
    const t = doc.sections.find((s) => s.type === 'totals');
    if (t?.type !== 'totals') throw new Error('template changed');
    t.total = { ...t.total, mode: 'manual', manual: '50000' };
    t.discount = { ...t.discount, visible: false };
    t.tax = { ...t.tax, visible: true, label: 'VAT', percent: 10 };
    t.subtotal = { ...t.subtotal, visible: true, label: 'Project fee' };
    let html = docHTML({ doc, fields, edit: true });
    expect(html).toContain('Project fee');
    expect(html).toContain('VAT');
    expect(html).not.toContain('Discount');
    expect(html).toContain('LKR 55,000.00');
    expect(html).toContain('Fifty-Five Thousand Rupees Only');
    expect(html).toMatch(/Project fee<\/span><\/span><span><span data-e="sections\.\d+\.total\.manual"/);
    // With every other row hidden, the total itself is the typed amount and is editable.
    t.subtotal.visible = false;
    t.tax.visible = false;
    html = docHTML({ doc, fields, edit: true });
    expect(html).toMatch(/class="r big only".*data-e="sections\.\d+\.total\.manual"/);
    expect(html).toContain('LKR 50,000.00');
  });
  it('puts consecutive left/right sections side by side', () => {
    const g = groups(newInvoiceDoc('invoice', profile));
    const two = g.find((x) => !('full' in x));
    expect(two && !('full' in two) && [two.left.length, two.right.length]).toEqual([3, 2]);
  });
  it('opens documents saved by the original Invoice Studio', () => {
    const parsed = invoiceDoc.safeParse(legacy);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(docHTML({ doc: parsed.data, fields, edit: false })).toContain('Website development');
  });
});

describe('document paths', () => {
  it('reads and writes nested values and refuses prototype keys', () => {
    const doc: unknown = { sections: [{ rows: [{ name: 'a' }] }] };
    setPath(doc, 'sections.0.rows.0.name', 'b');
    expect(getPath(doc, 'sections.0.rows.0.name')).toBe('b');
    setPath(doc, '__proto__.polluted', true);
    setPath(doc, 'sections.__proto__', { polluted: true });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('invoice studio', () => {
  Element.prototype.scrollIntoView = vi.fn();
  function mount(doc: InvoiceDoc) {
    document.body.innerHTML =
      '<div id="panel"><div class="inv-panes"></div></div><div id="preview"><div id="stage"><div id="sheet"></div></div></div>';
    const el = (id: string) => document.getElementById(id) as HTMLElement;
    const onChange = vi.fn<(d: InvoiceDoc) => void>();
    const onHistory = vi.fn<(b: boolean) => void>();
    const studio = new InvoiceStudio({
      panel: el('panel'),
      preview: el('preview'),
      stage: el('stage'),
      sheet: el('sheet'),
      doc,
      fields,
      onChange,
      onHistory,
      onBoundClick: vi.fn(),
      toast: vi.fn(),
    });
    return { studio, onChange, onHistory };
  }

  it('edits through the panel, re-renders the page and can undo', () => {
    const { studio, onChange, onHistory } = mount(newInvoiceDoc('invoice', profile));
    const items = [...document.querySelectorAll<HTMLButtonElement>('.inv-gname')].find((b) =>
      b.textContent.includes('Items table'),
    );
    items?.click();
    const rate = document.querySelector<HTMLInputElement>('input[data-bind="sections.2.rows.0.rate"]');
    expect(rate).not.toBeNull();
    if (!rate) return;
    rate.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    rate.value = '1500';
    rate.dispatchEvent(new Event('input', { bubbles: true }));
    rate.dispatchEvent(new Event('change', { bubbles: true }));
    expect(onChange).toHaveBeenCalled();
    expect(document.getElementById('sheet')?.textContent).toContain('LKR 1,500.00');
    expect(onHistory).toHaveBeenLastCalledWith(true);
    studio.undo();
    expect(document.getElementById('sheet')?.textContent).not.toContain('1,500.00');
    studio.destroy();
  });

  it('switches the totals between "add up the items" and a typed amount', () => {
    const doc = newInvoiceDoc('invoice', profile);
    const items = doc.sections.find((s) => s.type === 'items');
    if (items?.type === 'items') items.rows[0] = { ...items.rows[0], qty: '2', rate: '1000' } as (typeof items.rows)[number];
    const { studio } = mount(doc);
    const group = [...document.querySelectorAll<HTMLButtonElement>('.inv-gname')].find((b) => b.textContent.includes('Totals'));
    group?.click();
    document.querySelector<HTMLButtonElement>('[data-act="totalmode"][data-mode="manual"]')?.click();
    const t = studio.getDoc().sections.find((s) => s.type === 'totals');
    // Starts from the current amount so nothing jumps to zero.
    expect(t?.type === 'totals' && [t.total.mode, t.total.manual]).toEqual(['manual', '2000']);
    // The row labels and show/hide switches are there in this mode too.
    for (const sel of [
      'input[data-bind$=".subtotal.label"]',
      'input[data-bind$=".discount.label"]',
      'input[data-bind$=".tax.label"]',
    ])
      expect(document.querySelector(sel)).not.toBeNull();
    const amount = document.querySelector<HTMLInputElement>('input[data-bind$=".total.manual"]');
    expect(amount).not.toBeNull();
    if (!amount) return;
    amount.value = '1500';
    amount.dispatchEvent(new Event('input', { bubbles: true }));
    expect(document.getElementById('sheet')?.textContent).toContain('LKR 1,500.00');
    document.querySelector<HTMLButtonElement>('[data-act="flip"][data-path$=".subtotal.visible"]')?.click();
    const after = studio.getDoc().sections.find((s) => s.type === 'totals');
    expect(after?.type === 'totals' && after.subtotal.visible).toBe(false);
    document.querySelector<HTMLButtonElement>('[data-act="totalmode"][data-mode="auto"]')?.click();
    expect(document.getElementById('sheet')?.textContent).toContain('LKR 2,000.00');
    studio.destroy();
  });

  it('adds, hides and deletes sections (delete asks twice)', () => {
    const { studio } = mount(newInvoiceDoc('quotation', profile));
    const before = studio.getDoc().sections.length;
    document.querySelector<HTMLButtonElement>('[data-act="addsec"][data-kind="footer"]')?.click();
    expect(studio.getDoc().sections.length).toBe(before + 1);
    document.querySelector<HTMLButtonElement>('[data-act="stoggle"][data-i="0"]')?.click();
    expect(studio.getDoc().sections[0]?.visible).toBe(false);
    document.querySelector<HTMLButtonElement>('[data-act="sdel"][data-i="1"]')?.click();
    expect(studio.getDoc().sections.length).toBe(before + 1);
    document.querySelector<HTMLButtonElement>('[data-act="sdel"][data-i="1"]')?.click();
    expect(studio.getDoc().sections.length).toBe(before);
    expect(invoiceDoc.safeParse(studio.getDoc()).success).toBe(true);
    studio.destroy();
  });
});
