import {
  calcTotals,
  cardSection,
  footerSection,
  headerSection,
  INVOICE_FONTS,
  INVOICE_THEMES,
  isManualTotal,
  itemRow,
  itemsSection,
  kvItem,
  num,
  partiesSection,
  partyCard,
  signaturesSection,
  totalsSection,
  typedAmountPath,
  uid,
  type BoundFields,
  type CardSection,
  type DocBind,
  type DocSection,
  type HeaderSection,
  type InvoiceDoc,
  type ItemsSection,
  type PartiesSection,
  type SectionType,
  type SignaturesSection,
  type ThemeName,
  type TotalsSection,
} from '@cerfern/shared';
import { getArray, getPath, getString, setPath } from './paths';
import { fileToInvoiceImage } from './images';
import { loadDocFonts } from './fonts';
import { docHTML, esc, LOGO_SIZE, VALUE_FONT_CSS, vis } from './render';

/* ======================================================================================================
   Invoice studio: the editing panel (Content / Style) and the live, click-to-edit A4 preview.
   Imperative on purpose: the preview is contentEditable HTML that must not be re-rendered while typing.
   React (InvoiceEditor) owns the record fields, saving and downloads; this class owns the document.
   ====================================================================================================== */

export interface StudioOptions {
  panel: HTMLElement;
  preview: HTMLElement;
  stage: HTMLElement;
  sheet: HTMLElement;
  doc: InvoiceDoc;
  fields: BoundFields;
  onChange: (doc: InvoiceDoc) => void;
  onHistory: (canUndo: boolean) => void;
  onBoundClick: (bind: DocBind) => void;
  toast: (msg: string, tone?: 'ok' | 'error') => void;
}

const A4_W = 794;
const A4_H = 1123;
const SVG = (d: string) =>
  `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  chev: SVG('<path d="m9 6 6 6-6 6"/>'),
  up: SVG('<path d="m6 15 6-6 6 6"/>'),
  down: SVG('<path d="m6 9 6 6 6-6"/>'),
  eye: SVG('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeoff: SVG(
    '<path d="M3 3l18 18M10.6 5.1A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4.4-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  ),
  del: SVG('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
};
const SEC_NAME: Record<SectionType, string> = {
  header: 'Header',
  parties: 'Contact cards',
  items: 'Items table',
  totals: 'Totals',
  card: 'Info box',
  signatures: 'Signatures',
  footer: 'Footer note',
};
const COLOR_FIELDS = [
  ['accent', 'Accent'],
  ['onAccent', 'Text on accent'],
  ['badge', 'Badge'],
  ['heading', 'Headings'],
  ['body', 'Body text'],
  ['muted', 'Labels'],
  ['border', 'Borders'],
  ['fill', 'Box fill'],
] as const;
const fid = (p: string) => `inv-f-${p.replace(/\./g, '-')}`;

type ItemKind = 'kv' | 'party' | 'row' | 'extra' | 'bullet' | 'sign';
type NewSectionKind = 'header' | 'parties' | 'items' | 'totals' | 'kv' | 'bullets' | 'text' | 'signatures' | 'footer';

const CE_MODE = ((): string => {
  if (typeof document === 'undefined') return 'true';
  const d = document.createElement('div');
  try {
    d.contentEditable = 'plaintext-only';
  } catch {
    /* older browsers */
  }
  return d.contentEditable === 'plaintext-only' ? 'plaintext-only' : 'true';
})();

export class InvoiceStudio {
  private doc: InvoiceDoc;
  private fields: BoundFields;
  private readonly o: StudioOptions;
  private readonly hist: string[] = [];
  private readonly open = new Set<string>();
  private tab: 'content' | 'style' = 'content';
  private pendingDel: number | null = null;
  private focusSnap: string | null = null;
  private editSnap: string | null = null;
  private editDirty = false;
  private editSwapped = false;
  private rendering = false;
  private readonly picker: HTMLInputElement;
  private readonly ro: ResizeObserver | null;
  private readonly cleanups: (() => void)[] = [];

  constructor(o: StudioOptions) {
    this.o = o;
    this.doc = structuredClone(o.doc);
    this.fields = { ...o.fields };
    this.picker = document.createElement('input');
    this.picker.type = 'file';
    this.picker.accept = 'image/png,image/jpeg,image/webp';
    this.picker.hidden = true;
    o.panel.appendChild(this.picker);
    this.on(this.picker, 'change', () => {
      void this.readImage(this.picker, this.picker.dataset.img ?? '');
    });
    this.bindPanel();
    this.bindSheet();
    this.ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.layout());
    this.ro?.observe(o.preview);
    this.renderEditor();
    this.renderPreview();
    void loadDocFonts().then(() => this.layout());
    o.onHistory(false);
  }

  destroy(): void {
    this.ro?.disconnect();
    for (const c of this.cleanups) c();
    this.picker.remove();
  }

  getDoc(): InvoiceDoc {
    return structuredClone(this.doc);
  }
  /** Replace the document (import, server copy after save). `keepHistory` lets Undo restore the previous one. */
  setDoc(doc: InvoiceDoc, keepHistory: boolean): void {
    if (keepHistory) this.snapshot();
    else {
      this.hist.length = 0;
      this.o.onHistory(false);
    }
    this.doc = structuredClone(doc);
    this.open.clear();
    this.renderEditor();
    this.renderPreview();
    if (keepHistory) this.emit();
  }
  setFields(f: BoundFields): void {
    this.fields = { ...f };
    this.renderPreview();
  }
  undo(): void {
    const prev = this.hist.pop();
    if (!prev) return;
    this.doc = JSON.parse(prev) as InvoiceDoc;
    this.o.onHistory(this.hist.length > 0);
    this.renderEditor();
    this.renderPreview();
    this.emit();
    this.o.toast('Undone');
  }

  /* ---------------- plumbing ---------------- */
  private on<K extends keyof HTMLElementEventMap>(
    el: HTMLElement,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    capture = false,
  ): void {
    el.addEventListener(type, fn, capture);
    this.cleanups.push(() => {
      el.removeEventListener(type, fn, capture);
    });
  }
  private emit(): void {
    this.o.onChange(this.doc);
  }
  private snapshot(): void {
    this.hist.push(JSON.stringify(this.doc));
    if (this.hist.length > 80) this.hist.shift();
    this.o.onHistory(true);
  }
  private pushHistory(snap: string | null): void {
    if (!snap || snap === JSON.stringify(this.doc)) return;
    this.hist.push(snap);
    if (this.hist.length > 80) this.hist.shift();
    this.o.onHistory(true);
  }
  private get(path: string): unknown {
    return getPath(this.doc, path);
  }
  private set(path: string, v: unknown): void {
    setPath(this.doc, path, v);
  }
  private q(sel: string): HTMLElement | null {
    return this.o.panel.querySelector<HTMLElement>(sel);
  }

  /* ---------------- preview ---------------- */
  renderPreview(): void {
    const { sheet } = this.o;
    const a = document.activeElement;
    const ap = a instanceof HTMLElement && sheet.contains(a) ? a.dataset.e : undefined;
    this.rendering = true;
    try {
      sheet.innerHTML = docHTML({ doc: this.doc, fields: this.fields, edit: true });
      sheet.querySelectorAll<HTMLElement>('[data-e]').forEach((el) => {
        el.contentEditable = CE_MODE;
        el.spellcheck = true;
        el.setAttribute('role', 'textbox');
        el.setAttribute('aria-label', 'Edit text');
      });
      this.layout();
      if (ap) {
        const el = sheet.querySelector<HTMLElement>(`[data-e="${CSS.escape(ap)}"]`);
        if (el) {
          el.focus();
          caretEnd(el);
        }
      }
    } finally {
      this.rendering = false;
    }
  }
  layout(): void {
    const { sheet, stage, preview } = this.o;
    const d = sheet.firstElementChild;
    if (!(d instanceof HTMLElement)) return;
    const cs = getComputedStyle(preview);
    const avail = preview.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const k = Math.min(1.25, Math.max(0.3, avail / A4_W));
    const h = d.offsetHeight;
    sheet.style.transform = `scale(${String(k)})`;
    stage.style.width = `${String(A4_W * k)}px`;
    stage.style.height = `${String(h * k)}px`;
    stage.querySelectorAll('.inv-guide').forEach((x) => {
      x.remove();
    });
    for (let p = 1; p * A4_H < h - 2; p++) {
      const g = document.createElement('div');
      g.className = 'inv-guide';
      g.style.top = `${String(p * A4_H * k)}px`;
      g.innerHTML = `<span>Page ${String(p + 1)}</span>`;
      stage.appendChild(g);
    }
  }

  private bindSheet(): void {
    const { sheet } = this.o;
    const target = (e: Event): HTMLElement | null =>
      e.target instanceof Element ? e.target.closest<HTMLElement>('[data-e]') : null;
    this.on(sheet, 'focusin', (e) => {
      const el = target(e);
      if (!el) return;
      if (!this.rendering) {
        this.editSnap = JSON.stringify(this.doc);
        this.editDirty = false;
        this.editSwapped = false;
      }
      if (el.dataset.num) {
        const raw = getString(this.doc, el.dataset.e ?? '');
        const v = raw !== '' ? raw : (el.dataset.auto ?? '');
        if (el.textContent !== v) {
          el.textContent = v;
          this.editSwapped = true;
          caretEnd(el);
        }
      }
    });
    this.on(sheet, 'input', (e) => {
      const el = target(e);
      if (!el?.dataset.e) return;
      const v = editText(el);
      this.set(el.dataset.e, v);
      this.editDirty = true;
      const f = document.getElementById(fid(el.dataset.e));
      if ((f instanceof HTMLInputElement || f instanceof HTMLTextAreaElement) && f.value !== v) f.value = v;
      this.layout();
      this.emit();
    });
    this.on(sheet, 'focusout', (e) => {
      const el = target(e);
      if (!el || this.rendering || !el.isConnected) return;
      if (this.editDirty) this.pushHistory(this.editSnap);
      const changed = this.editDirty;
      const swapped = this.editSwapped;
      this.editSnap = null;
      this.editDirty = false;
      this.editSwapped = false;
      if (changed || swapped)
        setTimeout(() => {
          this.renderPreview();
          if (changed) this.renderEditor();
        }, 0);
    });
    this.on(sheet, 'keydown', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      const img = t?.closest<HTMLElement>('[data-logo],[data-sigimg]');
      if (img && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        img.click();
        return;
      }
      const el = target(e);
      if (!el) return;
      if (e.key === 'Escape' || (e.key === 'Enter' && (!el.dataset.ml || el.dataset.num) && !e.shiftKey)) {
        e.preventDefault();
        el.blur();
      }
    });
    this.on(sheet, 'paste', (e) => {
      const el = target(e);
      if (!el) return;
      e.preventDefault();
      let t = e.clipboardData?.getData('text/plain') ?? '';
      if (!el.dataset.ml) t = t.replace(/\s*\n\s*/g, ' ');
      // execCommand keeps the browser's undo stack for the pasted text; deprecated but still the only way.
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- no standard replacement for inserting text with native undo
      document.execCommand('insertText', false, t);
    });
    this.on(sheet, 'drop', (e) => {
      if (target(e)) e.preventDefault();
    });
    this.on(sheet, 'mousedown', (e) => {
      if (e.target instanceof Element && e.target.closest('.cp')) e.preventDefault();
    });
    this.on(sheet, 'click', (e) => {
      if (!(e.target instanceof Element)) return;
      const cb = e.target.closest<HTMLElement>('[data-copy],[data-copyall]');
      if (cb) {
        e.stopImmediatePropagation();
        void this.copy(cb);
        return;
      }
      const lg = e.target.closest<HTMLElement>('[data-logo]');
      if (lg?.dataset.logo) {
        this.pickImage(`${lg.dataset.logo}.logo.image`);
        return;
      }
      const sg = e.target.closest<HTMLElement>('[data-sigimg]');
      if (sg?.dataset.sigimg) {
        this.pickImage(sg.dataset.sigimg);
        return;
      }
      const bd = e.target.closest<HTMLElement>('[data-bound]');
      if (bd?.dataset.bound) {
        this.o.onBoundClick(bd.dataset.bound as DocBind);
        return;
      }
      if (e.target.closest('[data-e]')) return;
      const sec = e.target.closest<HTMLElement>('[data-sec]');
      if (!sec?.dataset.sec) return;
      this.open.add(sec.dataset.sec);
      this.setTab('content');
      const el = this.q(`.inv-group[data-id="${CSS.escape(sec.dataset.sec)}"]`);
      el?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }
  private async copy(btn: HTMLElement): Promise<void> {
    let t = '';
    let what = 'Value';
    if (btn.dataset.copy) {
      t = getString(this.doc, `${btn.dataset.copy}.value`);
      what = getString(this.doc, `${btn.dataset.copy}.label`) || 'Value';
    } else if (btn.dataset.copyall) {
      const c = this.get(btn.dataset.copyall) as CardSection;
      t = vis(c.kv)
        .map((x) => (x.label ? `${x.label}: ${x.value}` : x.value))
        .join('\n');
      what = c.title || 'Details';
    }
    if (!t.trim()) {
      this.o.toast('Nothing to copy yet.');
      return;
    }
    try {
      await navigator.clipboard.writeText(t);
      const html = btn.innerHTML;
      btn.classList.add('done');
      btn.textContent = btn.classList.contains('cpall') ? '✓ Copied' : '✓';
      setTimeout(() => {
        if (btn.isConnected) {
          btn.classList.remove('done');
          btn.innerHTML = html;
        }
      }, 1200);
      this.o.toast(`${what} copied`);
    } catch {
      this.o.toast('Copy did not work in this browser. Select the text and press Ctrl+C.', 'error');
    }
  }
  private pickImage(path: string): void {
    this.picker.value = '';
    this.picker.dataset.img = path;
    this.picker.click();
  }
  private async readImage(input: HTMLInputElement, path: string): Promise<void> {
    const f = input.files?.[0];
    if (!f || !path) return;
    try {
      const img = await fileToInvoiceImage(f);
      this.snapshot();
      this.set(path, img);
      if (/\.logo\.image$/.test(path)) {
        this.set(path.replace(/\.image$/, '.mode'), 'image');
        this.set(path.replace(/\.logo\.image$/, '.show.logo'), true);
        this.o.toast('Logo added. Use "Save as defaults" to reuse it on new documents.');
      }
      this.renderEditor();
      this.renderPreview();
      this.emit();
    } catch (err) {
      this.o.toast(err instanceof Error ? err.message : 'That image could not be read.', 'error');
    }
  }

  /* ---------------- panel: form helpers ---------------- */
  private inp(label: string, path: string, o: { num?: boolean; ph?: string; re?: boolean; type?: string } = {}): string {
    const v = getString(this.doc, path);
    const aria = label ? '' : ` aria-label="${esc(o.ph ?? path)}"`;
    return `<label class="inv-f">${label ? `<span>${esc(label)}</span>` : ''}<input id="${fid(path)}" type="${o.type ?? 'text'}" data-bind="${esc(path)}"${
      o.num ? ' inputmode="decimal"' : ''
    } value="${esc(v)}" placeholder="${esc(o.ph ?? '')}"${o.re ? ' data-re="1"' : ''}${aria}></label>`;
  }
  private area(label: string, path: string, o: { rows?: number; ph?: string } = {}): string {
    const aria = label ? '' : ` aria-label="${esc(o.ph ?? 'Text')}"`;
    return `<label class="inv-f">${label ? `<span>${esc(label)}</span>` : ''}<textarea id="${fid(path)}" data-bind="${esc(path)}" rows="${String(
      o.rows ?? 3,
    )}" placeholder="${esc(o.ph ?? '')}"${aria}>${esc(getString(this.doc, path))}</textarea></label>`;
  }
  private sel(
    label: string,
    path: string,
    opts: readonly (readonly [string, string])[],
    o: { re?: boolean; bool?: boolean } = {},
  ): string {
    const raw = this.get(path);
    const v = o.bool ? (raw === false ? '0' : '1') : typeof raw === 'number' ? String(raw) : typeof raw === 'string' ? raw : '';
    return `<label class="inv-f"><span>${esc(label)}</span><select id="${fid(path)}" data-bind="${esc(path)}"${o.re === false ? '' : ' data-re="1"'}${
      o.bool ? ' data-bool="1"' : ''
    }>${opts.map(([a, b]) => `<option value="${esc(a)}"${v === a ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></label>`;
  }
  private chk(label: string, path: string, o: { re?: boolean } = {}): string {
    return `<label class="atoggle"><input type="checkbox" id="${fid(path)}" data-bind="${esc(path)}"${this.get(path) === true ? ' checked' : ''}${
      o.re ? ' data-re="1"' : ''
    }>${esc(label)}</label>`;
  }
  private chip(label: string, path: string): string {
    const on = this.get(path) === true;
    return `<button type="button" class="chip${on ? ' on' : ''}" data-act="flip" data-path="${esc(path)}" aria-pressed="${String(on)}">${esc(label)}</button>`;
  }
  private ctl(path: string, i: number, len: number): string {
    const p = `${path}.${String(i)}`;
    const on = this.get(`${p}.visible`) === true;
    return `<div class="inv-lc">
      <button type="button" class="iconbtn" data-act="toggle" data-path="${esc(p)}" title="${on ? 'Hide' : 'Show'}" aria-label="${on ? 'Hide' : 'Show'}">${on ? ICON.eye : ICON.eyeoff}</button>
      <button type="button" class="iconbtn inv-del" data-act="del" data-path="${esc(path)}" data-i="${String(i)}" title="Remove" aria-label="Remove">${ICON.del}</button></div>
      <div class="inv-lc"><button type="button" class="iconbtn" data-act="up" data-path="${esc(path)}" data-i="${String(i)}" title="Move up" aria-label="Move up"${i === 0 ? ' disabled' : ''}>${ICON.up}</button>
      <button type="button" class="iconbtn" data-act="down" data-path="${esc(path)}" data-i="${String(i)}" title="Move down" aria-label="Move down"${i === len - 1 ? ' disabled' : ''}>${ICON.down}</button></div>`;
  }
  private list(path: string, rowFn: (q: string, i: number) => string, addLabel: string, kind: ItemKind, cls = ''): string {
    const arr = getArray(this.doc, path);
    return `<div class="inv-list">${arr
      .map((x, i) => {
        const on = getPath(x, 'visible') === true;
        return `<div class="inv-li${on ? '' : ' off'}"><div class="inv-lf ${cls}">${rowFn(`${path}.${String(i)}`, i)}</div>${this.ctl(path, i, arr.length)}</div>`;
      })
      .join(
        '',
      )}</div><button type="button" class="btn-secondary btn-sm inv-add" data-act="add" data-path="${esc(path)}" data-kind="${kind}">+ ${esc(addLabel)}</button>`;
  }
  private colSel(s: DocSection, i: number): string {
    if (s.type === 'header') return '';
    return this.sel('Position on page', `sections.${String(i)}.column`, [
      ['full', 'Full width'],
      ['left', 'Left column'],
      ['right', 'Right column'],
    ]);
  }
  private kvList(path: string, addLabel: string, ph = 'Label'): string {
    return this.list(
      path,
      (q) => this.inp('', `${q}.label`, { ph }) + this.inp('', `${q}.value`, { ph: 'Value' }),
      addLabel,
      'kv',
      'c2',
    );
  }

  /* ---------------- panel: section editors ---------------- */
  private edHeader(s: HeaderSection, p: string): string {
    const parts = [
      ['title', 'Title'],
      ['badge', 'Badge'],
      ['subtitle', 'Subtitle'],
      ['meta', 'Details'],
      ['logo', 'Logo'],
      ['brand', 'Business name'],
      ['tagline', 'Tagline'],
      ['biz', 'Business details'],
    ] as const;
    const size = LOGO_SIZE(s.logo);
    return `<div class="inv-lbl">Show or hide parts</div><div class="inv-toggles">${parts.map(([k, l]) => this.chip(l, `${p}.show.${k}`)).join('')}</div>
      <div class="inv-row2">${this.inp('Title', `${p}.title`)}${this.inp('Badge', `${p}.badge`, { ph: 'e.g. Paid' })}</div>
      ${this.inp('Subtitle', `${p}.subtitle`)}
      <div class="subhead">Details</div>
      <p class="afield__hint">Rows marked “from record” show the number, dates or client from the details above the page.</p>
      ${this.list(
        `${p}.meta`,
        (q) =>
          this.inp('', `${q}.label`, { ph: 'Label' }) +
          (getString(this.doc, `${q}.bind`)
            ? `<span class="inv-boundtag">from record</span>`
            : this.inp('', `${q}.value`, { ph: 'Value' })),
        'Add detail',
        'kv',
        'c2',
      )}
      <div class="subhead">Logo and business</div>
      <div class="inv-row2">${this.sel('Logo', `${p}.logo.mode`, [
        ['initials', 'Initials'],
        ['image', 'Image'],
      ])}${
        s.logo.mode === 'image'
          ? `<label class="inv-f"><span>${s.logo.image ? 'Replace logo' : 'Upload logo'}</span><input type="file" accept="image/png,image/jpeg,image/webp" data-img="${esc(p)}.logo.image"></label>`
          : this.inp('Initials', `${p}.logo.initials`)
      }</div>
      <div class="inv-row2"><label class="inv-f"><span>Logo size</span><span class="inv-range"><input type="range" id="${fid(`${p}.logo.size`)}" min="24" max="120" step="2" data-bind="${esc(p)}.logo.size" data-unit="px" value="${String(size)}"><output>${String(size)}px</output></span></label>
      ${this.sel(
        'Logo position',
        `${p}.logo.position`,
        [
          ['left', 'Left'],
          ['right', 'Right'],
        ],
        { re: false },
      )}</div>
      ${s.logo.mode === 'image' && s.logo.image ? `<button type="button" class="btn-secondary btn-sm inv-add" data-act="clearimg" data-path="${esc(p)}.logo.image">Remove logo</button>` : ''}
      <div class="inv-row2">${this.inp('Business name', `${p}.brand`)}${this.inp('Tagline', `${p}.tagline`)}</div>
      <div class="subhead">Business details (under the logo)</div>
      ${this.kvList(`${p}.biz`, 'Add business detail', 'Label, e.g. BR No')}
      <p class="afield__hint">Leave the label empty for a plain line such as an address. Use “Save as defaults” (More menu) to start new documents with this logo and these details.</p>`;
  }
  private edParties(_s: PartiesSection, p: string): string {
    return this.list(
      `${p}.cards`,
      (q) =>
        `<div class="inv-row2">${this.inp('Card title', `${q}.title`)}${
          getString(this.doc, `${q}.bind`)
            ? `<label class="inv-f"><span>Name</span><span class="inv-boundtag">Client name from record</span></label>`
            : this.inp('Name', `${q}.name`)
        }</div>${this.chk('Filled background', `${q}.fill`)}
        <div class="inv-lbl">Lines (leave the label empty for a plain line)</div>${this.kvList(`${q}.lines`, 'Add line')}`,
      'Add card',
      'party',
    );
  }
  private edItems(s: ItemsSection, p: string): string {
    return `${this.chk('Show description under the item name', `${p}.descBelow`, { re: true })}
      <div class="subhead">Columns</div><p class="afield__hint">Rename a column, or hide it with the eye button.</p>
      <div class="inv-list">${s.columns
        .map(
          (
            c,
            i,
          ) => `<div class="inv-li${c.visible ? '' : ' off'}"><div class="inv-lf">${this.inp('', `${p}.columns.${String(i)}.label`, { ph: c.key })}</div><div class="inv-lc inv-lc--row">
        <button type="button" class="iconbtn" data-act="toggle" data-path="${esc(p)}.columns.${String(i)}" aria-label="${c.visible ? 'Hide' : 'Show'} column ${esc(c.label)}">${c.visible ? ICON.eye : ICON.eyeoff}</button>
        <button type="button" class="iconbtn" data-act="up" data-path="${esc(p)}.columns" data-i="${String(i)}" aria-label="Move column left"${i === 0 ? ' disabled' : ''}>${ICON.up}</button>
        <button type="button" class="iconbtn" data-act="down" data-path="${esc(p)}.columns" data-i="${String(i)}" aria-label="Move column right"${i === s.columns.length - 1 ? ' disabled' : ''}>${ICON.down}</button></div></div>`,
        )
        .join('')}</div>
      <div class="subhead">Rows</div><p class="afield__hint">Amount is Qty × Rate. Type into Amount to override it with a number or text such as “Included”. Prices are optional: to show only a total, leave them empty and choose “Enter the amount myself” in Totals.</p>
      ${this.list(
        `${p}.rows`,
        (q) =>
          `${this.inp('Item', `${q}.name`)}${this.area('Description', `${q}.desc`, { rows: 2 })}<div class="inv-row2">${this.inp('Code', `${q}.code`)}${this.inp('Qty', `${q}.qty`, { num: true })}</div><div class="inv-row2">${this.inp('Rate', `${q}.rate`, { num: true })}${this.inp('Amount', `${q}.amount`, { ph: 'Auto' })}</div>`,
        'Add row',
        'row',
      )}`;
  }
  private edTotals(s: TotalsSection, p: string): string {
    const typed = typedAmountPath(s);
    const manual = typed !== null;
    return `<div class="inv-lbl">How is the amount worked out?</div>
      <div class="segment inv-seg" role="group" aria-label="How is the amount worked out?">
        <button type="button" class="chip${manual ? '' : ' on'}" data-act="totalmode" data-path="${esc(p)}" data-mode="auto" aria-pressed="${String(!manual)}">Add up the items</button>
        <button type="button" class="chip${manual ? ' on' : ''}" data-act="totalmode" data-path="${esc(p)}" data-mode="manual" aria-pressed="${String(manual)}">Enter the amount myself</button>
      </div>
      ${
        manual
          ? `${this.inp('Amount', `${p}.${typed}`, { num: true, ph: 'e.g. 50000' })}
      <p class="afield__hint">Item prices are optional - leave Rate and Amount empty, or hide the Amount column in the Items table. Discount, tax and extra lines below apply to this amount when they are shown; with them hidden, this amount is the total. You can also click the amount on the page to change it.</p>`
          : `<p class="afield__hint">The sub total adds up the items' Qty × Rate (or the Amount you typed), then discount, tax and extra lines apply.</p>`
      }
      ${this.chk('Show inside a box', `${p}.card`)}
      <div class="subhead">Show or hide rows</div><div class="inv-toggles">${this.chip('Sub total', `${p}.subtotal.visible`)}${this.chip('Discount', `${p}.discount.visible`)}${this.chip('Tax', `${p}.tax.visible`)}${this.chip('Total', `${p}.total.visible`)}${this.chip('Amount in words', `${p}.words.visible`)}</div>
      <div class="inv-row2">${this.inp('Sub total label', `${p}.subtotal.label`)}${this.inp('Total label', `${p}.total.label`)}</div>
      <div class="inv-row3">${this.inp('Discount label', `${p}.discount.label`)}${this.sel(
        'Type',
        `${p}.discount.type`,
        [
          ['percent', 'Percent'],
          ['fixed', 'Fixed'],
        ],
        { re: false },
      )}${this.inp('Value', `${p}.discount.value`, { num: true })}</div>
      <div class="inv-row3">${this.inp('Tax label', `${p}.tax.label`)}${this.inp('Tax %', `${p}.tax.percent`, { num: true })}${this.inp('Text at 0%', `${p}.tax.zeroText`, { ph: 'e.g. N/A' })}</div>
      <div class="subhead">Extra lines</div><p class="afield__hint">Shipping, advance paid (use a negative number), and similar.</p>
      ${this.list(`${p}.extras`, (q) => this.inp('', `${q}.label`, { ph: 'Label' }) + this.inp('', `${q}.value`, { ph: 'Amount', num: true }), 'Add line', 'extra', 'c2')}
      ${this.inp('Words label', `${p}.words.label`)}`;
  }
  private edCard(s: CardSection, p: string): string {
    const fonts: [string, string][] = [
      ['', 'Same as document'],
      ...Object.entries(VALUE_FONT_CSS).map(([k, v]) => [k, v.label] as [string, string]),
    ];
    return `<div class="inv-row2">${this.inp('Title', `${p}.title`)}${this.sel('Content type', `${p}.style`, [
      ['kv', 'Label and value'],
      ['bullets', 'Bullet points'],
      ['text', 'Paragraph'],
    ])}</div>
      ${this.chk('Filled background', `${p}.fill`)}
      ${
        s.style === 'kv'
          ? `<div class="inv-row2">${this.sel('Value font', `${p}.valueFont`, fonts, { re: false })}${this.sel(
              'Value weight',
              `${p}.valueBold`,
              [
                ['1', 'Bold'],
                ['0', 'Regular'],
              ],
              { re: false, bool: true },
            )}</div><p class="afield__hint">Changes only the values on the right, not the labels or title.</p>${this.kvList(`${p}.kv`, 'Add row')}`
          : s.style === 'bullets'
            ? this.list(
                `${p}.bullets`,
                (q) =>
                  this.inp('', `${q}.lead`, { ph: 'Bold lead-in (optional)' }) +
                  this.area('', `${q}.text`, { rows: 2, ph: 'Point' }),
                'Add bullet',
                'bullet',
              )
            : this.area('Text', `${p}.text`, { rows: 4 })
      }
      ${this.chk('Show small note underneath', `${p}.noteVisible`, { re: true })}${s.noteVisible ? this.area('', `${p}.note`, { rows: 2, ph: 'Note' }) : ''}`;
  }
  private edSign(s: SignaturesSection, p: string): string {
    return this.list(
      `${p}.blocks`,
      (q, i) =>
        `${this.inp('Text above', `${q}.above`)}${this.inp('Text below', `${q}.below`)}<label class="inv-f"><span>Signature image (optional)</span><input type="file" accept="image/png,image/jpeg,image/webp" data-img="${esc(q)}.image"></label>${
          s.blocks[i]?.image
            ? `<button type="button" class="btn-secondary btn-sm inv-add" data-act="clearimg" data-path="${esc(q)}.image">Remove image</button>`
            : ''
        }`,
      'Add signature',
      'sign',
    );
  }
  private summary(s: DocSection): string {
    switch (s.type) {
      case 'header':
      case 'card':
        return s.title;
      case 'items':
        return `${String(vis(s.rows).length)} rows`;
      case 'parties':
        return vis(s.cards)
          .map((c) => (c.bind === 'client' ? this.fields.clientName || 'Client' : c.name))
          .join(' · ');
      case 'signatures':
        return `${String(vis(s.blocks).length)} blocks`;
      case 'footer':
        return s.text;
      case 'totals':
        return typedAmountPath(s) ? 'Amount entered by hand' : 'Added up from the items';
    }
  }
  private sectionBody(s: DocSection, p: string): string {
    switch (s.type) {
      case 'header':
        return this.edHeader(s, p);
      case 'parties':
        return this.edParties(s, p);
      case 'items':
        return this.edItems(s, p);
      case 'totals':
        return this.edTotals(s, p);
      case 'card':
        return this.edCard(s, p);
      case 'signatures':
        return this.edSign(s, p);
      case 'footer':
        return this.area('Text', `${p}.text`, { rows: 3 });
    }
  }

  private renderContent(): string {
    let h = `<div class="inv-group${this.open.has('doc') ? ' open' : ''}" data-id="doc"><div class="inv-gh"><button type="button" class="inv-gname" data-act="expand" data-id="doc" aria-expanded="${String(this.open.has('doc'))}">${ICON.chev}<b>Document settings</b><small>${esc(this.doc.currency.label)}</small></button></div><div class="inv-gb">
      ${this.inp('File name', 'fileName')}
      <div class="inv-row2">${this.inp('Currency label', 'currency.label', { ph: 'LKR, Rs., $' })}${this.inp('Currency in words', 'currency.word', { ph: 'Rupees' })}</div>
      <div class="inv-row3">${this.sel(
        'Decimals',
        'currency.decimals',
        [
          ['0', '0'],
          ['2', '2'],
        ],
        { re: false },
      )}${this.inp('Cents word', 'currency.minor')}${this.sel(
        'Number style',
        'currency.system',
        [
          ['international', '1,000,000'],
          ['indian', '10,00,000'],
        ],
        { re: false },
      )}</div></div></div>`;
    h += this.doc.sections
      .map((s, i) => {
        const p = `sections.${String(i)}`;
        const isOpen = this.open.has(s.id);
        const body = isOpen ? this.sectionBody(s, p) + this.colSel(s, i) : '';
        const delLabel = this.pendingDel === i ? 'Delete?' : '';
        return `<div class="inv-group${isOpen ? ' open' : ''}${s.visible ? '' : ' off'}" data-id="${esc(s.id)}"><div class="inv-gh">
          <button type="button" class="inv-gname" data-act="expand" data-id="${esc(s.id)}" aria-expanded="${String(isOpen)}">${ICON.chev}<b>${SEC_NAME[s.type]}</b><small>${esc(this.summary(s))}</small></button>
          <button type="button" class="iconbtn" data-act="sup" data-i="${String(i)}" aria-label="Move ${SEC_NAME[s.type]} up"${i === 0 ? ' disabled' : ''}>${ICON.up}</button>
          <button type="button" class="iconbtn" data-act="sdown" data-i="${String(i)}" aria-label="Move ${SEC_NAME[s.type]} down"${i === this.doc.sections.length - 1 ? ' disabled' : ''}>${ICON.down}</button>
          <button type="button" class="iconbtn" data-act="stoggle" data-i="${String(i)}" aria-label="${s.visible ? 'Hide' : 'Show'} ${SEC_NAME[s.type]}" title="${s.visible ? 'Hide' : 'Show'} section">${s.visible ? ICON.eye : ICON.eyeoff}</button>
          <button type="button" class="iconbtn inv-del${delLabel ? ' confirm' : ''}" data-act="sdel" data-i="${String(i)}" aria-label="Delete ${SEC_NAME[s.type]}" title="Delete section">${delLabel || ICON.del}</button>
        </div><div class="inv-gb">${body}</div></div>`;
      })
      .join('');
    const add: [NewSectionKind, string][] = [
      ['header', 'Header'],
      ['parties', 'Contact cards'],
      ['items', 'Items table'],
      ['totals', 'Totals'],
      ['kv', 'Info box: details'],
      ['bullets', 'Info box: bullets'],
      ['text', 'Info box: paragraph'],
      ['signatures', 'Signatures'],
      ['footer', 'Footer note'],
    ];
    h += `<div class="subhead">Add a section</div><div class="add-grid">${add
      .map(([k, l]) => `<button type="button" class="add-tile" data-act="addsec" data-kind="${k}">${esc(l)}</button>`)
      .join('')}</div>
      <p class="afield__hint">Sections set to Left or Right column sit side by side when they are next to each other in this list. Click any text on the page to edit it in place. Click the logo or a signature box to upload an image. Click elsewhere in a section to jump to its settings here.</p>`;
    return h;
  }
  private renderStyle(): string {
    const t = this.doc.theme;
    const themes = Object.entries(INVOICE_THEMES) as [ThemeName, (typeof INVOICE_THEMES)[ThemeName]][];
    return `<div class="subhead">Colour themes</div><div class="inv-swatches">${themes
      .map(
        ([n, v]) =>
          `<button type="button" class="inv-sw" data-act="theme" data-name="${n}"><span aria-hidden="true"><b style="background:${v.accent}"></b><b style="background:${v.badge}"></b><b style="background:${v.fill}"></b></span>${n}</button>`,
      )
      .join('')}</div>
      <div class="subhead">Colours</div><div class="inv-colors">${COLOR_FIELDS.map(
        ([k, l]) =>
          `<label class="inv-cl"><input type="color" id="inv-c-${k}" data-bind="theme.${k}" value="${esc(t[k])}" aria-label="${l}"><span><small>${l}</small><input type="text" id="inv-ct-${k}" data-bind="theme.${k}" data-hex="1" value="${esc(t[k])}" aria-label="${l} hex code"></span></label>`,
      ).join('')}</div>
      <div class="subhead">Shape and type</div>
      <label class="inv-f"><span>Corner roundness</span><span class="inv-range"><input type="range" id="inv-f-radius" min="0" max="20" step="1" data-bind="theme.radius" data-unit="px" value="${String(t.radius)}"><output>${String(t.radius)}px</output></span></label>
      <label class="inv-f"><span>Text size</span><span class="inv-range"><input type="range" id="inv-f-scale" min="85" max="120" step="1" data-bind="theme.scale" data-unit="%" value="${String(t.scale)}"><output>${String(t.scale)}%</output></span></label>
      ${this.sel(
        'Font',
        'theme.font',
        INVOICE_FONTS.map((f) => [f, f] as const),
        { re: false },
      )}
      <p class="afield__hint">Inter is embedded in Word files and PDFs. Other fonts show in Word only if they are installed on the computer that opens the file.</p>`;
  }
  renderEditor(): void {
    const tabs = this.q('.inv-panes');
    if (!tabs) return;
    tabs.innerHTML = this.tab === 'content' ? this.renderContent() : this.renderStyle();
    this.o.panel.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => {
      const on = b.dataset.tab === this.tab;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    });
  }
  setTab(t: 'content' | 'style'): void {
    this.tab = t;
    this.renderEditor();
  }

  /* ---------------- panel: events ---------------- */
  private newItem(kind: ItemKind): unknown {
    switch (kind) {
      case 'kv':
        return kvItem('Label', 'Value');
      case 'party':
        return partyCard('Card title', 'Name', [['', 'Address']]);
      case 'row':
        return itemRow('New item', '', { qty: '1', rate: '' });
      case 'extra':
        return { id: uid(), visible: true, label: 'Shipping', value: 0 };
      case 'bullet':
        return { id: uid(), visible: true, lead: '', text: 'New point' };
      case 'sign':
        return { id: uid(), visible: true, above: 'For …', below: 'Signature', image: null };
    }
  }
  private newSection(kind: NewSectionKind): DocSection {
    switch (kind) {
      case 'header':
        return headerSection();
      case 'parties':
        return partiesSection([
          partyCard('Billed By', 'Your Business', [['', 'Address']]),
          partyCard('Billed To', 'Client', [['', 'Address']]),
        ]);
      case 'items':
        return itemsSection({ rows: [itemRow('New item', '', { qty: '1', rate: '0' })] });
      case 'totals':
        return totalsSection();
      case 'kv':
        return cardSection('Details', 'kv', { kv: [kvItem('Label', 'Value')] });
      case 'bullets':
        return cardSection('Terms', 'bullets', { bullets: [{ id: uid(), visible: true, lead: '', text: 'New point' }] });
      case 'text':
        return cardSection('Notes', 'text', { text: 'Write a note here.' });
      case 'signatures':
        return signaturesSection([['For Your Business', 'Authorised Signatory']]);
      case 'footer':
        return footerSection('Thank you for your business.');
    }
  }
  private act(e: MouseEvent): void {
    if (!(e.target instanceof Element)) return;
    const tabBtn = e.target.closest<HTMLButtonElement>('[data-tab]');
    if (tabBtn?.dataset.tab === 'content' || tabBtn?.dataset.tab === 'style') {
      this.setTab(tabBtn.dataset.tab);
      return;
    }
    const b = e.target.closest<HTMLButtonElement>('[data-act]');
    if (!b || b.disabled) return;
    const a = b.dataset.act ?? '';
    const p = b.dataset.path ?? '';
    const i = Number(b.dataset.i);
    if (a === 'expand') {
      const id = b.dataset.id ?? '';
      if (this.open.has(id)) this.open.delete(id);
      else this.open.add(id);
      this.renderEditor();
      return;
    }
    if (a === 'sdel') {
      if (this.pendingDel !== i) {
        this.pendingDel = i;
        this.renderEditor();
        setTimeout(() => {
          if (this.pendingDel === i) {
            this.pendingDel = null;
            this.renderEditor();
          }
        }, 3000);
        return;
      }
      this.pendingDel = null;
    }
    this.snapshot();
    const arr = (path: string): unknown[] => getArray(this.doc, path);
    switch (a) {
      case 'flip':
        this.set(p, this.get(p) !== true);
        break;
      case 'toggle':
        this.set(`${p}.visible`, this.get(`${p}.visible`) !== true);
        break;
      case 'del':
        arr(p).splice(i, 1);
        break;
      case 'up':
      case 'down': {
        const list = arr(p);
        const j = a === 'up' ? i - 1 : i + 1;
        if (j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        break;
      }
      case 'add':
        arr(p).push(this.newItem((b.dataset.kind ?? 'kv') as ItemKind));
        break;
      case 'clearimg':
        this.set(p, null);
        break;
      case 'sup':
      case 'sdown': {
        const s = this.doc.sections;
        const j = a === 'sup' ? i - 1 : i + 1;
        const x = s[i];
        const y = s[j];
        if (!x || !y) return;
        s[i] = y;
        s[j] = x;
        break;
      }
      case 'stoggle': {
        const s = this.doc.sections[i];
        if (s) s.visible = !s.visible;
        break;
      }
      case 'sdel':
        this.doc.sections.splice(i, 1);
        this.o.toast('Section deleted. Use Undo to bring it back.');
        break;
      case 'addsec': {
        const s = this.newSection((b.dataset.kind ?? 'footer') as NewSectionKind);
        this.doc.sections.push(s);
        this.open.add(s.id);
        setTimeout(() => {
          this.q(`.inv-group[data-id="${CSS.escape(s.id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }, 30);
        break;
      }
      case 'totalmode': {
        const t = this.get(p) as TotalsSection;
        if (b.dataset.mode === 'manual') {
          if (!isManualTotal(t)) {
            // Start from the amount already shown (an older typed sub total, or what the items add up to).
            const start = t.subtotal.mode === 'manual' ? num(t.subtotal.manual) : calcTotals(this.doc, t).sub;
            if (num(t.total.manual) == null || t.subtotal.mode === 'manual') t.total.manual = String(start ?? 0);
          }
          t.total.mode = 'manual';
        } else t.total.mode = 'auto';
        t.subtotal.mode = 'auto';
        break;
      }
      case 'theme': {
        const name = b.dataset.name as ThemeName | undefined;
        if (name && name in INVOICE_THEMES) Object.assign(this.doc.theme, INVOICE_THEMES[name]);
        break;
      }
      default:
        return;
    }
    this.renderEditor();
    this.renderPreview();
    this.emit();
  }
  private bindValue(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): boolean {
    const path = el.dataset.bind;
    if (!path) return false;
    let v: unknown;
    if (el instanceof HTMLInputElement && el.type === 'checkbox') v = el.checked;
    else {
      v = el.value;
      if (el.dataset.hex && !/^#[0-9a-fA-F]{6}$/.test(el.value)) return false;
      if (el instanceof HTMLInputElement && el.type === 'range') v = Number(el.value);
    }
    if (path === 'currency.decimals') v = Number(el.value) === 2 ? 2 : 0;
    if (el.dataset.bool) v = el.value === '1';
    this.set(path, v);
    return true;
  }
  private bindPanel(): void {
    const { panel } = this.o;
    const field = (t: EventTarget | null) =>
      t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement ? t : null;
    this.on(panel, 'click', (e) => {
      this.act(e);
    });
    this.on(panel, 'focusin', (e) => {
      if (field(e.target)?.dataset.bind) this.focusSnap = JSON.stringify(this.doc);
    });
    this.on(panel, 'input', (e) => {
      const el = field(e.target);
      if (!el?.dataset.bind) return;
      if (!this.bindValue(el)) return;
      if (el instanceof HTMLInputElement && el.type === 'range') {
        const out = el.parentElement?.querySelector('output');
        if (out) out.textContent = `${el.value}${el.dataset.unit ?? ''}`;
      }
      if (el instanceof HTMLInputElement && el.type === 'color') {
        const t = document.getElementById(`inv-ct-${el.id.slice(6)}`);
        if (t instanceof HTMLInputElement) t.value = el.value;
      }
      if (el.dataset.hex) {
        const c = document.getElementById(`inv-c-${el.id.slice(7)}`);
        if (c instanceof HTMLInputElement) c.value = el.value;
      }
      this.renderPreview();
      this.emit();
    });
    this.on(panel, 'change', (e) => {
      const el = field(e.target);
      if (!el) return;
      if (el instanceof HTMLInputElement && el.dataset.img) {
        void this.readImage(el, el.dataset.img);
        return;
      }
      if (!el.dataset.bind) return;
      if ((el instanceof HTMLInputElement && el.type === 'checkbox') || el instanceof HTMLSelectElement) {
        this.pushHistory(this.focusSnap ?? JSON.stringify(this.doc));
        this.bindValue(el);
      } else this.pushHistory(this.focusSnap);
      this.focusSnap = JSON.stringify(this.doc);
      this.renderPreview();
      this.emit();
      if (el.dataset.re || el instanceof HTMLSelectElement) this.renderEditor();
    });
  }
}

function caretEnd(el: HTMLElement): void {
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(false);
  const s = window.getSelection();
  s?.removeAllRanges();
  s?.addRange(r);
}
function editText(el: HTMLElement): string {
  let t = el.dataset.ml ? el.innerText : (el.textContent ?? '');
  t = el.dataset.ml ? t.replace(/\n$/, '') : t.replace(/\s*\n\s*/g, ' ');
  return t;
}
