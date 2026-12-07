import {
  amountWords,
  boundText,
  calcTotals,
  fmtAmount,
  money,
  num,
  readableOn,
  rowAmount,
  typedAmountPath,
  type BoundFields,
  type CardSection,
  type DocKv,
  type DocLogo,
  type DocSection,
  type HeaderSection,
  type INVOICE_FONTS,
  type InvoiceDoc,
  type ItemColumn,
  type ItemColumnKey,
  type ItemsSection,
  type PartiesSection,
  type SignaturesSection,
  type TotalsSection,
} from '@cerfern/shared';

/* HTML for the invoice document. Used by the live preview (with edit hooks) and for PDF export (without).
   Every value goes through esc(); images are validated data: URIs (see invoiceImage in @cerfern/shared). */

export const esc = (s: string | number | null | undefined): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
const SAFE_IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;
export const safeImg = (src: string): string => (SAFE_IMG.test(src) ? src : '');

export const VALUE_FONT_CSS: Record<string, { css: string; word: string; label: string }> = {
  typewriter: { css: "'IS Typewriter','Courier New',monospace", word: 'Courier New', label: 'Typewriter (Courier Prime)' },
  oldtype: { css: "'IS Old Typewriter','Courier New',monospace", word: 'Courier New', label: 'Old typewriter (Special Elite)' },
  mono: { css: "'IS Mono',Consolas,monospace", word: 'Consolas', label: 'Monospace (IBM Plex Mono)' },
};
const FONT_CSS: Record<(typeof INVOICE_FONTS)[number], string> = {
  Inter: "'Inter',system-ui,sans-serif",
  Manrope: "'Manrope',system-ui,sans-serif",
  'DM Sans': "'DM Sans',system-ui,sans-serif",
  'IBM Plex Sans': "'IBM Plex Sans',system-ui,sans-serif",
  Lora: "'Lora',Georgia,serif",
  Arial: 'Arial,Helvetica,sans-serif',
};

export const vis = <T extends { visible: boolean }>(a: readonly T[]): T[] => a.filter((x) => x.visible);
export const LOGO_SIZE = (l: DocLogo | undefined): number => Math.max(20, Math.min(140, l?.size ?? 52));

export type Group = { full: DocSection } | { left: DocSection[]; right: DocSection[] };
/** Full-width sections stand alone; consecutive left/right sections share a two-column row. */
export function groups(doc: InvoiceDoc): Group[] {
  const out: Group[] = [];
  let g: { left: DocSection[]; right: DocSection[] } | null = null;
  for (const s of doc.sections) {
    if (!s.visible) continue;
    if (s.column === 'full' || s.type === 'header') {
      g = null;
      out.push({ full: s });
    } else {
      if (!g) {
        g = { left: [], right: [] };
        out.push(g);
      }
      g[s.column === 'right' ? 'right' : 'left'].push(s);
    }
  }
  return out;
}

export const itemCols = (s: ItemsSection): ItemColumn[] => vis(s.columns).filter((c) => !(c.key === 'desc' && s.descBelow));
const WEIGHT: Record<ItemColumnKey, number> = { index: 6, item: 24, desc: 50, code: 11, qty: 8, rate: 13, amount: 16 };
const weight = (key: ItemColumnKey, s: ItemsSection) =>
  key === 'item' && s.descBelow ? WEIGHT.item + WEIGHT.desc * 0.6 : WEIGHT[key];
/** Column width in % of the table. */
export function colW(key: ItemColumnKey, s: ItemsSection): number {
  const w = itemCols(s).reduce((a, c) => a + weight(c.key, s), 0);
  return +((weight(key, s) / w) * 100).toFixed(2);
}

export interface RenderCtx {
  doc: InvoiceDoc;
  fields: BoundFields;
  /** Adds click-to-edit hooks for the live preview. */
  edit: boolean;
}
const ICON_CP =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';

interface EOpts {
  ml?: boolean;
  num?: boolean;
  auto?: string;
}
function E(x: RenderCtx, path: string, o: EOpts = {}): string {
  if (!x.edit) return '';
  return ` data-e="${esc(path)}"${o.ml ? ' data-ml="1"' : ''}${o.num ? ' data-num="1"' : ''}${o.auto != null ? ` data-auto="${esc(o.auto)}"` : ''}`;
}
/** A value that comes from the record (number, dates, client): shown read-only, edited in the details form. */
function bound(x: RenderCtx, item: { bind?: DocKv['bind']; value: string }, path: string, o: EOpts = {}): string {
  if (item.bind) {
    const t = boundText(item.bind, x.fields);
    const attr = x.edit ? ` data-bound="${item.bind}" title="Edit this in the details above the page"` : '';
    return `<span${attr}>${esc(t || (x.edit ? placeholderFor(item.bind) : ''))}</span>`;
  }
  return `<span${E(x, path, o)}>${esc(item.value)}</span>`;
}
const placeholderFor = (b: NonNullable<DocKv['bind']>) =>
  ({ number: 'Assigned when saved', issueDate: 'Set a date', dueDate: 'Set a date', client: 'Client name' })[b];

function hHeader(x: RenderCtx, s: HeaderSection, P: string): string {
  const sh = s.show;
  const left: string[] = [];
  if ((sh.title && s.title) || (sh.badge && s.badge))
    left.push(
      `<div class="d-title-row">${sh.title && s.title ? `<h1 class="d-title"${E(x, `${P}.title`)}>${esc(s.title)}</h1>` : ''}${
        sh.badge && s.badge ? `<span class="d-badge"${E(x, `${P}.badge`)}>${esc(s.badge)}</span>` : ''
      }</div>`,
    );
  if (sh.subtitle && s.subtitle) left.push(`<div class="d-subt"${E(x, `${P}.subtitle`)}>${esc(s.subtitle)}</div>`);
  const m = vis(s.meta);
  if (sh.meta && m.length)
    left.push(
      `<table class="d-meta">${m
        .map((r) => {
          const q = `${P}.meta.${String(s.meta.indexOf(r))}`;
          return `<tr><td${E(x, `${q}.label`)}>${esc(r.label)}</td><td>${bound(x, r, `${q}.value`)}</td></tr>`;
        })
        .join('')}</table>`,
    );
  const size = LOGO_SIZE(s.logo);
  const lp = x.edit ? ` data-logo="${esc(P)}" title="Click to upload or replace the logo" role="button" tabindex="0"` : '';
  let logo = '';
  if (sh.logo) {
    const img = s.logo.mode === 'image' && s.logo.image ? safeImg(s.logo.image.src) : '';
    if (img)
      logo = `<div class="d-logo img"${lp}><img src="${img}" alt="" style="max-height:${String(size)}px;max-width:${String(Math.min(size * 3, 280))}px"></div>`;
    else if (s.logo.mode !== 'image' && s.logo.initials) {
      const b = Math.round(size * 0.8);
      logo = `<div class="d-logo"${lp} style="width:${String(b)}px;height:${String(b)}px;font-size:calc(${((12 * size) / 52).toFixed(2)}pt*var(--k))">${esc(s.logo.initials)}</div>`;
    } else if (x.edit) {
      const b = Math.round(size * 0.8);
      logo = `<div class="d-logo add"${lp} style="width:${String(Math.max(b, 56))}px;height:${String(b)}px">+ Logo</div>`;
    }
  }
  const txt =
    (sh.brand && s.brand ? `<div class="d-bname"${E(x, `${P}.brand`)}>${esc(s.brand)}</div>` : '') +
    (sh.tagline && s.tagline ? `<div class="d-btag"${E(x, `${P}.tagline`)}>${esc(s.tagline)}</div>` : '');
  const bl = sh.biz ? vis(s.biz) : [];
  const biz = bl.length
    ? `<div class="d-biz">${bl
        .map((l) => {
          const q = `${P}.biz.${String(s.biz.indexOf(l))}`;
          return l.label
            ? `<div class="d-bl"><span class="k"${E(x, `${q}.label`)}>${esc(l.label)}</span><span class="v"${E(x, `${q}.value`, { ml: true })}>${esc(l.value)}</span></div>`
            : `<div class="d-bl v"${E(x, `${q}.value`, { ml: true })}>${esc(l.value)}</div>`;
        })
        .join('')}</div>`
    : '';
  const right =
    logo || txt || biz
      ? `<div class="d-brandwrap">${logo || txt ? `<div class="d-brand">${logo}${txt ? `<div>${txt}</div>` : ''}</div>` : ''}${biz}</div>`
      : '';
  return `<div class="d-head${s.logo.position !== 'right' ? ' logo-left' : ''}"><div>${left.join('')}</div>${right}</div>`;
}

function hParties(x: RenderCtx, s: PartiesSection, P: string): string {
  const cs = vis(s.cards);
  if (!cs.length) return '';
  return `<div class="d-cards" style="grid-template-columns:repeat(${String(cs.length)},1fr)">${cs
    .map((c) => {
      const q = `${P}.cards.${String(s.cards.indexOf(c))}`;
      const name = c.bind
        ? bound(x, { bind: c.bind, value: c.name }, `${q}.name`)
        : `<span${E(x, `${q}.name`)}>${esc(c.name)}</span>`;
      const hasName = c.bind ? true : Boolean(c.name);
      return `<div class="d-card${c.fill ? ' fill' : ''}">${c.title ? `<div class="d-ct"${E(x, `${q}.title`)}>${esc(c.title)}</div>` : ''}${
        hasName ? `<div class="d-pname">${name}</div>` : ''
      }${vis(c.lines)
        .map((l) => {
          const lq = `${q}.lines.${String(c.lines.indexOf(l))}`;
          return l.label
            ? `<div class="d-line"><span class="k"${E(x, `${lq}.label`)}>${esc(l.label)}</span><span class="v"${E(x, `${lq}.value`)}>${esc(l.value)}</span></div>`
            : `<div class="d-line"${E(x, `${lq}.value`)}>${esc(l.value)}</div>`;
        })
        .join('')}</div>`;
    })
    .join('')}</div>`;
}

function hItems(x: RenderCtx, s: ItemsSection, P: string): string {
  const cols = itemCols(s);
  if (!cols.length) return '';
  const c = x.doc.currency;
  const numK: ItemColumnKey[] = ['qty', 'rate', 'amount'];
  const descShown = s.descBelow && vis(s.columns).some((k) => k.key === 'desc');
  const head = cols
    .map(
      (k) =>
        `<th class="${numK.includes(k.key) ? 'num' : ''}"${E(x, `${P}.columns.${String(s.columns.indexOf(k))}.label`)}>${esc(k.label)}</th>`,
    )
    .join('');
  const body = vis(s.rows)
    .map((r, i) => {
      const q = `${P}.rows.${String(s.rows.indexOf(r))}`;
      return `<tr>${cols
        .map((k) => {
          switch (k.key) {
            case 'index':
              return `<td class="idx">${String(i + 1).padStart(2, '0')}</td>`;
            case 'item':
              return `<td><div class="nm"${E(x, `${q}.name`)}>${esc(r.name)}</div>${descShown && r.desc ? `<div class="ds"${E(x, `${q}.desc`, { ml: true })}>${esc(r.desc)}</div>` : ''}</td>`;
            case 'desc':
              return `<td class="ds"${E(x, `${q}.desc`, { ml: true })}>${esc(r.desc)}</td>`;
            case 'code':
              return `<td${E(x, `${q}.code`)}>${esc(r.code)}</td>`;
            case 'qty':
              return `<td class="num"${E(x, `${q}.qty`, { num: true })}>${esc(r.qty)}</td>`;
            case 'rate': {
              const n = num(r.rate);
              return `<td class="num"${E(x, `${q}.rate`, { num: true })}>${n == null ? esc(r.rate) : esc(money(n, c))}</td>`;
            }
            case 'amount': {
              const a = rowAmount(r, c);
              return `<td class="num${a.soft ? ' soft' : ''}"${E(x, `${q}.amount`, { num: true, auto: a.soft ? '' : fmtAmount(a.value, c) })}>${esc(a.text)}</td>`;
            }
          }
        })
        .join('')}</tr>`;
    })
    .join('');
  return `<div class="d-items"><table><colgroup>${cols.map((k) => `<col style="width:${String(colW(k.key, s))}%">`).join('')}</colgroup><thead><tr>${head}</tr></thead><tbody>${
    body || `<tr><td colspan="${String(cols.length)}" class="soft" style="text-align:center">No items yet</td></tr>`
  }</tbody></table></div>`;
}

/** Rows shown in a totals box: [label, value]. Shared by the Word export. */
export function totalRows(doc: InvoiceDoc, t: TotalsSection): { rows: [string, string][]; total: number } {
  const c = calcTotals(doc, t);
  const cur = doc.currency;
  const rows: [string, string][] = [];
  if (t.subtotal.visible) rows.push([t.subtotal.label, money(c.sub, cur)]);
  if (t.discount.visible)
    rows.push([
      t.discount.label + (t.discount.type === 'percent' ? ` (${fmtAmount(c.dv, cur)}%)` : ''),
      c.disc ? money(-c.disc, cur) : money(0, cur),
    ]);
  if (t.tax.visible)
    rows.push([t.tax.label + (c.tp ? ` (${String(c.tp)}%)` : ''), !c.tp && t.tax.zeroText ? t.tax.zeroText : money(c.tax, cur)]);
  for (const e of vis(t.extras)) rows.push([e.label, money(num(e.value) ?? 0, cur)]);
  return { rows, total: c.total };
}

function hTotals(x: RenderCtx, t: TotalsSection, P: string): string {
  const c = calcTotals(x.doc, t);
  const cur = x.doc.currency;
  const R: string[] = [];
  const row = (a: string, b: string) => `<div class="r"><span>${a}</span><span>${b}</span></div>`;
  const L = (path: string, v: string) => `<span${E(x, path)}>${esc(v)}</span>`;
  const N = (path: string, shown: string) => `<span${E(x, path, { num: true })}>${esc(shown)}</span>`;
  // A typed amount is edited where it shows: on the sub total row, or on the total when nothing else is shown.
  const typed = typedAmountPath(t);
  if (t.subtotal.visible)
    R.push(
      row(L(`${P}.subtotal.label`, t.subtotal.label), typed ? N(`${P}.${typed}`, money(c.sub, cur)) : esc(money(c.sub, cur))),
    );
  if (t.discount.visible) {
    const pc = t.discount.type === 'percent';
    const dv = c.disc ? money(-c.disc, cur) : money(0, cur);
    R.push(
      row(
        L(`${P}.discount.label`, t.discount.label) + (pc ? ` (${N(`${P}.discount.value`, fmtAmount(c.dv, cur))}%)` : ''),
        pc ? esc(dv) : N(`${P}.discount.value`, dv),
      ),
    );
  }
  if (t.tax.visible)
    R.push(
      row(
        L(`${P}.tax.label`, t.tax.label) + (c.tp ? ` (${N(`${P}.tax.percent`, String(c.tp))}%)` : ''),
        !c.tp && t.tax.zeroText ? L(`${P}.tax.zeroText`, t.tax.zeroText) : esc(money(c.tax, cur)),
      ),
    );
  t.extras.forEach((e, i) => {
    if (!e.visible) return;
    const q = `${P}.extras.${String(i)}`;
    R.push(row(L(`${q}.label`, e.label), N(`${q}.value`, money(num(e.value) ?? 0, cur))));
  });
  const inner =
    R.join('') +
    (t.total.visible
      ? `<div class="r big${R.length ? '' : ' only'}"><span${E(x, `${P}.total.label`)}>${esc(t.total.label)}</span>${
          typed && !R.length ? N(`${P}.${typed}`, money(c.total, cur)) : `<span>${esc(money(c.total, cur))}</span>`
        }</div>`
      : '');
  const box = inner ? `<div class="d-tot ${t.card ? 'd-card' : 'bare'}">${inner}</div>` : '';
  const words = t.words.visible
    ? `<div class="d-words"><div class="l"${E(x, `${P}.words.label`)}>${esc(t.words.label)}</div><div class="w">${esc(amountWords(c.total, cur))}</div></div>`
    : '';
  return `<div class="d-totwrap">${box}${words}</div>`;
}

function hCard(x: RenderCtx, s: CardSection, P: string): string {
  let body = '';
  if (s.style === 'kv') {
    const r = vis(s.kv);
    const f = s.valueFont ? VALUE_FONT_CSS[s.valueFont] : undefined;
    const vst = (f ? `font-family:${f.css};` : '') + (s.valueBold ? '' : 'font-weight:400;');
    if (r.length)
      body = `<table class="d-kv">${r
        .map((it) => {
          const q = `${P}.kv.${String(s.kv.indexOf(it))}`;
          const val = x.edit
            ? `<span${E(x, `${q}.value`)}>${esc(it.value)}</span><button type="button" class="cp" data-copy="${esc(q)}" title="Copy ${esc(it.label || 'value')}" aria-label="Copy ${esc(it.label || 'value')}">${ICON_CP}</button>`
            : esc(it.value);
          return `<tr><td${E(x, `${q}.label`)}>${esc(it.label)}</td><td${vst ? ` style="${vst}"` : ''}>${val}</td></tr>`;
        })
        .join('')}</table>`;
  } else if (s.style === 'bullets')
    body = s.bullets
      .map((b, i) => {
        if (!b.visible) return '';
        const q = `${P}.bullets.${String(i)}`;
        return `<div class="d-bul"><i>•</i><div>${b.lead ? `<b${E(x, `${q}.lead`)}>${esc(b.lead)}</b> ` : ''}<span${E(x, `${q}.text`, { ml: true })}>${esc(b.text)}</span></div></div>`;
      })
      .join('');
  else if (s.text) body = `<div class="d-text"${E(x, `${P}.text`, { ml: true })}>${esc(s.text)}</div>`;
  const note = s.noteVisible && s.note ? `<div class="d-note"${E(x, `${P}.note`, { ml: true })}>${esc(s.note)}</div>` : '';
  const ttl = s.title ? `<div class="d-ct"${E(x, `${P}.title`)}>${esc(s.title)}</div>` : '';
  const all =
    x.edit && s.style === 'kv' && vis(s.kv).length > 1
      ? `<button type="button" class="cp cpall" data-copyall="${esc(P)}" title="Copy all ${esc(s.title || 'details')}">${ICON_CP}Copy all</button>`
      : '';
  return `<div class="d-card${s.fill ? ' fill' : ''}">${all ? `<div class="d-cthead">${ttl || '<span></span>'}${all}</div>` : ttl}${body}${note}</div>`;
}

function hSign(x: RenderCtx, s: SignaturesSection, inCol: boolean, P: string): string {
  const b = vis(s.blocks);
  if (!b.length) return '';
  return `<div class="d-sigs" style="grid-template-columns:${inCol ? '1fr' : `repeat(${String(b.length)},1fr)`}">${b
    .map((it) => {
      const q = `${P}.blocks.${String(s.blocks.indexOf(it))}`;
      const img = it.image ? safeImg(it.image.src) : '';
      return `<div class="d-sig"><div${E(x, `${q}.above`)}>${esc(it.above)}</div><div class="box"${
        x.edit ? ` data-sigimg="${esc(q)}.image" title="Click to add a signature image" role="button" tabindex="0"` : ''
      }>${img ? `<img src="${img}" alt="">` : ''}</div><div class="lab"${E(x, `${q}.below`)}>${esc(it.below)}</div></div>`;
    })
    .join('')}</div>`;
}

function hSection(x: RenderCtx, s: DocSection, inCol: boolean): string {
  const P = `sections.${String(x.doc.sections.indexOf(s))}`;
  let h = '';
  switch (s.type) {
    case 'header':
      h = hHeader(x, s, P);
      break;
    case 'parties':
      h = hParties(x, s, P);
      break;
    case 'items':
      h = hItems(x, s, P);
      break;
    case 'totals':
      h = hTotals(x, s, P);
      break;
    case 'card':
      h = hCard(x, s, P);
      break;
    case 'signatures':
      h = hSign(x, s, inCol, P);
      break;
    case 'footer':
      h = s.text ? `<div class="d-foot"${E(x, `${P}.text`, { ml: true })}>${esc(s.text)}</div>` : '';
      break;
  }
  return h ? `<div class="d-sec" data-sec="${esc(s.id)}">${h}</div>` : '';
}

export function docStyle(doc: InvoiceDoc): string {
  const t = doc.theme;
  return `--d-accent:${t.accent};--d-onaccent:${t.onAccent};--d-badge:${t.badge};--d-onbadge:${readableOn(t.badge)};--d-head:${t.heading};--d-body:${t.body};--d-muted:${t.muted};--d-border:${t.border};--d-fill:${t.fill};--r:${String(t.radius)}px;--k:${String(t.scale / 100)};--d-font:${FONT_CSS[t.font]}`;
}

export function docHTML(x: RenderCtx): string {
  const inner = groups(x.doc)
    .map((g) =>
      'full' in g
        ? hSection(x, g.full, false)
        : `<div class="d-two"><div class="d-col">${g.left.map((s) => hSection(x, s, true)).join('')}</div><div class="d-col">${g.right.map((s) => hSection(x, s, true)).join('')}</div></div>`,
    )
    .join('');
  return `<div class="doc${x.edit ? ' interactive' : ''}" style="${esc(docStyle(x.doc))}">${
    inner || '<div class="d-empty">Every section is hidden. Turn one on or add a section in the Content tab.</div>'
  }</div>`;
}
