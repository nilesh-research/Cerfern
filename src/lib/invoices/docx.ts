import {
  amountWords,
  boundText,
  money,
  num,
  readableOn,
  rowAmount,
  type BoundFields,
  type CardSection,
  type DocKv,
  type DocSection,
  type HeaderSection,
  type InvoiceDoc,
  type InvoiceImage,
  type ItemsSection,
  type PartiesSection,
  type SignaturesSection,
  type TotalsSection,
} from '@cerfern/shared';
import type * as DocxNs from 'docx';
import type {
  IParagraphOptions,
  Paragraph as ParagraphT,
  ParagraphChild,
  Table as TableT,
  TableCell as TableCellT,
  TableRow as TableRowT,
} from 'docx';
import { interTtf } from './fonts';
import { dataUrlBytes, dataUrlType } from './images';
import { colW, groups, itemCols, LOGO_SIZE, totalRows, VALUE_FONT_CSS, vis } from './render';

/* Word (.docx) export: the same layout rebuilt from tables, with rounded corners drawn as tiny images and Inter
   embedded so the file looks the same on any computer. Loaded on demand. */

type Docx = typeof DocxNs;
/** Block-level content allowed in table cells and the page body. */
type FileChild = ParagraphT | TableT;
type Align = (typeof DocxNs.AlignmentType)[keyof typeof DocxNs.AlignmentType];

const cornerCache = new Map<string, Uint8Array>();
function cornerPng(fill: string, stroke: string, rpx: number, pos: 'tl' | 'tr' | 'bl' | 'br'): Uint8Array {
  const key = [fill, stroke, rpx, pos].join('_');
  const hit = cornerCache.get(key);
  if (hit) return hit;
  const s = 8;
  const R = rpx * s;
  const sw = Math.max(1, Math.round(0.667 * s));
  const c = document.createElement('canvas');
  c.width = R;
  c.height = R;
  const g = c.getContext('2d');
  if (g) {
    const cx = pos[1] === 'l' ? R : 0;
    const cy = pos[0] === 't' ? R : 0;
    g.fillStyle = `#${stroke}`;
    g.beginPath();
    g.arc(cx, cy, R, 0, Math.PI * 2);
    g.fill();
    if (stroke !== fill) {
      g.fillStyle = `#${fill}`;
      g.beginPath();
      g.arc(cx, cy, R - sw, 0, Math.PI * 2);
      g.fill();
    }
  }
  const bytes = dataUrlBytes(c.toDataURL('image/png'));
  cornerCache.set(key, bytes);
  return bytes;
}

interface Band {
  fill: string;
  stroke: string;
  children: FileChild[];
  pad?: { t?: number; b?: number; l?: number; r?: number };
}
interface CellOpts {
  borders?: Record<'top' | 'bottom' | 'left' | 'right', { style: 'none' | 'single'; size: number; color: string }>;
  fill?: string;
  v?: 'top' | 'center';
  mt?: number;
  mb?: number;
  ml?: number;
  mr?: number;
  span?: number;
}

function builder(D: Docx, doc: InvoiceDoc, fields: BoundFields) {
  const {
    Paragraph,
    TextRun,
    ImageRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    BorderStyle,
    ShadingType,
    AlignmentType,
    VerticalAlignTable,
    TableLayoutType,
    HeightRule,
  } = D;
  const T = doc.theme;
  const k = T.scale / 100;
  const hx = (c: string) => c.replace('#', '').toUpperCase();
  const A = hx(T.accent);
  const ON = hx(T.onAccent);
  const BAD = hx(T.badge);
  const HEAD = hx(T.heading);
  const BODY = hx(T.body);
  const MUT = hx(T.muted);
  const LINE = hx(T.border);
  const FILL = hx(T.fill);
  const WHITE = 'FFFFFF';
  const FONT = T.font;
  const RAD = Math.round(T.radius);
  const cur = doc.currency;
  const sz = (pt: number) => Math.max(2, Math.round(pt * 2 * k));
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const noB = { top: none, bottom: none, left: none, right: none };
  const bl = (c: string) => ({ style: BorderStyle.SINGLE, size: 4, color: c });

  const r = (t: unknown, o: { font?: string; pt?: number; bold?: boolean; color?: string } = {}) =>
    new TextRun({
      text: typeof t === 'string' ? t : typeof t === 'number' ? String(t) : '',
      font: o.font ?? FONT,
      size: sz(o.pt ?? 8.5),
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- false positive: TextRun also accepts a string, so the rule matches String.prototype.bold
      bold: Boolean(o.bold),
      color: o.color ?? BODY,
    });
  const p = (
    runs: ParagraphChild | ParagraphChild[] | '',
    o: { align?: Align; keepNext?: boolean; before?: number; after?: number; line?: number } = {},
  ) =>
    new Paragraph({
      children: runs === '' ? [] : Array.isArray(runs) ? runs : [runs],
      alignment: o.align,
      keepNext: o.keepNext,
      spacing: { before: o.before ?? 0, after: o.after ?? 40, line: o.line ?? 250 },
    } satisfies IParagraphOptions);
  const cell = (children: FileChild[], width: number, o: CellOpts = {}): TableCellT =>
    new TableCell({
      children: children.length ? children : [p('')],
      width: { size: Math.round(width), type: WidthType.DXA },
      borders: o.borders ?? noB,
      shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
      verticalAlign: o.v === 'center' ? VerticalAlignTable.CENTER : VerticalAlignTable.TOP,
      margins: { top: o.mt ?? 60, bottom: o.mb ?? 60, left: o.ml ?? 100, right: o.mr ?? 100 },
      columnSpan: o.span,
    });
  const fixW = (ws: number[]) => ws.map((x) => Math.max(60, Math.round(x)));
  const tbl = (rows: TableRowT[], widths: number[], o: { align?: Align } = {}) => {
    const w = fixW(widths);
    return new Table({
      rows,
      alignment: o.align,
      columnWidths: w,
      width: { size: w.reduce((a, b) => a + b, 0), type: WidthType.DXA },
      layout: TableLayoutType.FIXED,
      borders: { ...noB, insideHorizontal: none, insideVertical: none },
    });
  };
  const spacer = (h: number) => new Paragraph({ children: [], spacing: { before: 0, after: 0, line: h, lineRule: 'exact' } });
  const tiny = () =>
    new Paragraph({
      children: [new TextRun({ text: '', size: 2 })],
      spacing: { before: 0, after: 0, line: 20, lineRule: 'exact' },
    });
  const corner = (fill: string, stroke: string, rpx: number, pos: 'tl' | 'tr' | 'bl' | 'br') =>
    new TableCell({
      width: { size: rpx * 15, type: WidthType.DXA },
      borders: noB,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      children: [
        new Paragraph({
          spacing: { before: 0, after: 0, line: 240, lineRule: 'auto' },
          children: [
            new ImageRun({ type: 'png', data: cornerPng(fill, stroke, rpx, pos), transformation: { width: rpx, height: rpx } }),
          ],
        }),
      ],
    });
  /** A box with rounded corners made of 1-3 stacked bands (e.g. table header + body). */
  function roundBox(width: number, bands: Band[], radius = RAD): FileChild {
    if (radius < 2) {
      const rows = bands.map((b, i) => {
        const pd = b.pad ?? {};
        return new TableRow({
          children: [
            cell(b.children, width, {
              fill: b.fill,
              mt: pd.t ?? 140,
              mb: pd.b ?? 140,
              ml: pd.l ?? 220,
              mr: pd.r ?? 220,
              borders: {
                top: i === 0 ? bl(b.stroke) : none,
                bottom: i === bands.length - 1 ? bl(b.stroke) : none,
                left: bl(b.stroke),
                right: bl(b.stroke),
              },
            }),
          ],
        });
      });
      return tbl(rows, [width]);
    }
    const R = radius * 15;
    const inner = width - 2 * R;
    const f = bands[0];
    const l = bands[bands.length - 1];
    if (!f || !l) return p('');
    const edge = (b: Band, side: 'left' | 'right') =>
      new TableCell({
        width: { size: R, type: WidthType.DXA },
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        children: [tiny()],
        borders: { ...noB, [side]: bl(b.stroke) },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: b.fill },
      });
    const hEdge = (b: Band, side: 'top' | 'bottom') =>
      new TableCell({
        width: { size: inner, type: WidthType.DXA },
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        children: [tiny()],
        borders: { ...noB, left: bl(b.fill), right: bl(b.fill), [side]: bl(b.stroke) },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: b.fill },
      });
    const rows = [
      new TableRow({
        height: { value: R, rule: HeightRule.EXACT },
        children: [corner(f.fill, f.stroke, radius, 'tl'), hEdge(f, 'top'), corner(f.fill, f.stroke, radius, 'tr')],
      }),
    ];
    for (const b of bands) {
      const pd = b.pad ?? {};
      rows.push(
        new TableRow({
          children: [
            edge(b, 'left'),
            new TableCell({
              width: { size: inner, type: WidthType.DXA },
              borders: { ...noB, left: bl(b.fill), right: bl(b.fill) },
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: b.fill },
              margins: { top: pd.t ?? 40, bottom: pd.b ?? 40, left: pd.l ?? 220 - R, right: pd.r ?? 220 - R },
              children: b.children,
            }),
            edge(b, 'right'),
          ],
        }),
      );
    }
    rows.push(
      new TableRow({
        height: { value: R, rule: HeightRule.EXACT },
        children: [corner(l.fill, l.stroke, radius, 'bl'), hEdge(l, 'bottom'), corner(l.fill, l.stroke, radius, 'br')],
      }),
    );
    return tbl(rows, [R, inner, R]);
  }
  const boxInner = (w: number) => w - 440;
  const card = (w: number, children: FileChild[], fill: boolean) =>
    roundBox(w, [{ fill: fill ? FILL : WHITE, stroke: LINE, children }]);
  const cardTitle = (t: string) => p(r(t, { pt: 8, bold: true, color: A }), { after: 80 });
  const kvRows = (rows: [string, string][], w: number, kw: number, vo: { bold?: boolean; font?: string } = {}) =>
    tbl(
      rows.map(
        ([a, b]) =>
          new TableRow({
            children: [
              cell([p(r(a, { pt: 8, color: MUT }), { after: 0 })], kw, { ml: 0, mr: 80, mt: 20, mb: 20 }),
              cell([p(r(b, { pt: 8, bold: vo.bold !== false, color: HEAD, font: vo.font }), { after: 0 })], w - kw, {
                ml: 0,
                mr: 0,
                mt: 20,
                mb: 20,
              }),
            ],
          }),
      ),
      [kw, w - kw],
    );
  const imgRun = (im: InvoiceImage, maxW: number, maxH: number) => {
    const k2 = Math.min(maxW / im.w, maxH / im.h, 1);
    return new ImageRun({
      type: dataUrlType(im.src),
      data: dataUrlBytes(im.src),
      transformation: { width: Math.round(im.w * k2), height: Math.round(im.h * k2) },
    });
  };
  const kvText = (x: DocKv) => (x.bind ? boundText(x.bind, fields) : x.value);

  function xHeader(s: HeaderSection, w: number): FileChild[] {
    const sh = s.show;
    const L: FileChild[] = [];
    const LL = s.logo.position !== 'right';
    const RA = LL ? AlignmentType.RIGHT : undefined;
    const lw = Math.round(w * 0.6);
    const rw = w - lw;
    if ((sh.title && s.title) || (sh.badge && s.badge)) {
      const tcells: TableCellT[] = [];
      const tws: number[] = [];
      if (sh.title && s.title) {
        const tw = Math.min(lw - 200, Math.round(s.title.length * sz(20) * 6.6 + 240));
        tcells.push(
          cell([p(r(s.title, { pt: 20, bold: true, color: HEAD }), { after: 0, line: 240 })], tw, {
            ml: 0,
            mt: 0,
            mb: 0,
            v: 'center',
          }),
        );
        tws.push(tw);
      }
      if (sh.badge && s.badge) {
        const bw = Math.min(3000, Math.round(s.badge.length * sz(7.5) * 6.2 + 420));
        const pill = roundBox(
          bw,
          [
            {
              fill: BAD,
              stroke: BAD,
              pad: { t: 0, b: 0, l: 40, r: 40 },
              children: [
                p(r(s.badge, { pt: 7.5, bold: true, color: hx(readableOn(T.badge)) }), {
                  after: 0,
                  align: AlignmentType.CENTER,
                  line: 240,
                }),
              ],
            },
          ],
          RAD < 2 ? 0 : Math.max(3, Math.round(RAD * 0.5)),
        );
        tcells.push(cell([pill], bw + 120, { ml: 120, mr: 0, mt: 0, mb: 0, v: 'center' }));
        tws.push(bw + 120);
      }
      L.push(tbl([new TableRow({ children: tcells })], tws, { align: RA }));
    }
    if (sh.subtitle && s.subtitle) L.push(p(r(s.subtitle, { color: MUT }), { before: 40, after: 60, align: RA }));
    const m = vis(s.meta);
    if (sh.meta && m.length) {
      if (!LL)
        L.push(
          kvRows(
            m.map((x) => [x.label, kvText(x)]),
            Math.min(lw, 5200),
            1700,
          ),
        );
      else {
        const kw = Math.round(Math.max(...m.map((x) => x.label.length)) * sz(8) * 5.3 + 440);
        const vw = Math.round(Math.max(...m.map((x) => kvText(x).length)) * sz(8) * 6.1 + 120);
        const tw = Math.min(lw, kw + vw);
        const k1 = Math.min(kw, tw - 600);
        L.push(
          tbl(
            m.map(
              (x) =>
                new TableRow({
                  children: [
                    cell([p(r(x.label, { pt: 8, color: MUT }), { after: 0 })], k1, { ml: 0, mr: 80, mt: 20, mb: 20 }),
                    cell(
                      [p(r(kvText(x), { pt: 8, bold: true, color: HEAD }), { after: 0, align: AlignmentType.RIGHT })],
                      tw - k1,
                      {
                        ml: 0,
                        mr: 0,
                        mt: 20,
                        mb: 20,
                      },
                    ),
                  ],
                }),
            ),
            [k1, tw - k1],
            { align: AlignmentType.RIGHT },
          ),
        );
      }
    }
    const R: FileChild[] = [];
    let logoCell: TableCellT | null = null;
    let lwid = 0;
    if (sh.logo) {
      const LS = LOGO_SIZE(s.logo);
      const hasTxt = (sh.brand && s.brand) || (sh.tagline && s.tagline);
      const im = s.logo.mode === 'image' ? s.logo.image : null;
      if (im) {
        const maxWpx = Math.min(LS * 3, 280, Math.floor((rw - (hasTxt ? 2300 : 60)) / 15));
        const k2 = Math.min(maxWpx / im.w, LS / im.h, 1);
        lwid = Math.round(im.w * k2) * 15 + 60;
        logoCell = cell([new Paragraph({ children: [imgRun(im, maxWpx, LS)], spacing: { before: 0, after: 0 } })], lwid, {
          ml: 0,
          mr: 0,
          mt: 0,
          mb: 0,
          v: 'center',
        });
      } else if (s.logo.mode !== 'image' && s.logo.initials) {
        const bx = Math.round(LS * 0.8) * 15;
        const pad = Math.round((40 * LS) / 52);
        lwid = bx;
        logoCell = cell(
          [
            roundBox(
              bx,
              [
                {
                  fill: HEAD,
                  stroke: HEAD,
                  pad: { t: pad, b: pad, l: 0, r: 0 },
                  children: [
                    p(r(s.logo.initials, { pt: +((12 * LS) / 52).toFixed(1), bold: true, color: WHITE }), {
                      after: 0,
                      align: AlignmentType.CENTER,
                    }),
                  ],
                },
              ],
              RAD < 2 ? 0 : Math.max(3, Math.round(RAD * 0.6)),
            ),
          ],
          lwid,
          { ml: 0, mr: 0, mt: 0, mb: 0, v: 'center' },
        );
      }
    }
    const txt: FileChild[] = [];
    if (sh.brand && s.brand) txt.push(p(r(s.brand, { pt: 11.5, bold: true, color: HEAD }), { after: 0 }));
    if (sh.tagline && s.tagline) txt.push(p(r(s.tagline, { pt: 7, color: MUT }), { after: 0 }));
    if (logoCell || txt.length) {
      const cells: TableCellT[] = [];
      const ws: number[] = [];
      if (logoCell) {
        cells.push(logoCell);
        ws.push(lwid);
      }
      if (txt.length) {
        cells.push(cell(txt, rw - lwid - 40, { ml: 140, mt: 0, mb: 0, v: 'center' }));
        ws.push(rw - lwid - 40);
      }
      R.push(tbl([new TableRow({ children: cells })], ws));
    }
    const lines = sh.biz ? vis(s.biz) : [];
    lines.forEach((l, i) => {
      const runs: ParagraphChild[] = [];
      if (l.label) runs.push(r(`${l.label}  `, { pt: 7.5, color: MUT }));
      l.value.split('\n').forEach((t, j) => {
        if (j) runs.push(new TextRun({ break: 1 }));
        runs.push(r(t, { pt: 7.5, color: HEAD }));
      });
      R.push(p(runs, { before: i === 0 && R.length ? 120 : 0, after: 20 }));
    });
    const cL = cell(L, lw, { ml: 0, mt: 0, mb: 0 });
    const cR = cell(R, rw, { ml: 0, mr: 0, mt: 40, mb: 0 });
    return LL ? [tbl([new TableRow({ children: [cR, cL] })], [rw, lw])] : [tbl([new TableRow({ children: [cL, cR] })], [lw, rw])];
  }
  function xParties(s: PartiesSection, w: number): FileChild[] {
    const cs = vis(s.cards);
    if (!cs.length) return [];
    const gap = 300;
    const cw = Math.floor((w - gap * (cs.length - 1)) / cs.length);
    const cells: TableCellT[] = [];
    const ws: number[] = [];
    cs.forEach((c, i) => {
      const ch: FileChild[] = [];
      if (c.title) ch.push(cardTitle(c.title));
      const name = c.bind ? boundText(c.bind, fields) : c.name;
      if (name) ch.push(p(r(name, { pt: 12.5, bold: true, color: HEAD }), { after: 60 }));
      for (const l of vis(c.lines))
        ch.push(
          l.label
            ? p([r(`${l.label}   `, { pt: 8, color: MUT }), r(l.value, { pt: 8, bold: true, color: HEAD })], { after: 30 })
            : p(r(l.value), { after: 50 }),
        );
      if (i) {
        cells.push(cell([p('')], gap, { ml: 0, mr: 0 }));
        ws.push(gap);
      }
      cells.push(cell([card(cw, ch, c.fill)], cw, { ml: 0, mr: 0, mt: 0, mb: 0 }));
      ws.push(cw);
    });
    return [tbl([new TableRow({ children: cells })], ws)];
  }
  function xItems(s: ItemsSection, w: number): FileChild[] {
    const cols = itemCols(s);
    if (!cols.length) return [];
    const R = RAD < 2 ? 0 : RAD * 15;
    const inner = w - 2 * R;
    const ws = fixW(cols.map((c) => (colW(c.key, s) / 100) * inner));
    const diff = inner - ws.reduce((a, b) => a + b, 0);
    ws[ws.length - 1] = (ws[ws.length - 1] ?? 0) + diff;
    const right = (key: string) => key === 'qty' || key === 'rate' || key === 'amount';
    const al = (key: string) => (right(key) ? AlignmentType.RIGHT : AlignmentType.LEFT);
    const pad = (i: number) => ({ ml: i === 0 && R ? 0 : 100, mr: i === cols.length - 1 && R ? 0 : 100 });
    const head = tbl(
      [
        new TableRow({
          children: cols.map((c, i) =>
            cell([p(r(c.label, { pt: 8, bold: true, color: ON }), { after: 0, align: al(c.key) })], ws[i] ?? 0, {
              ...pad(i),
              mt: R ? 0 : 100,
              mb: 80,
              fill: R ? undefined : A,
            }),
          ),
        }),
      ],
      ws,
    );
    const rows = vis(s.rows);
    const showDescBelow = s.descBelow && vis(s.columns).some((x) => x.key === 'desc');
    const body = rows.map((row, ri) => {
      const last = ri === rows.length - 1;
      const bd = last ? noB : { ...noB, bottom: bl(LINE) };
      return new TableRow({
        cantSplit: true,
        children: cols.map((c, i) => {
          const o: CellOpts = { ...pad(i), borders: bd, mt: 90, mb: 90 };
          let ch: FileChild[];
          switch (c.key) {
            case 'index':
              ch = [p(r(String(ri + 1).padStart(2, '0'), { bold: true, color: HEAD }), { after: 0 })];
              break;
            case 'item':
              ch = [p(r(row.name, { bold: true, color: HEAD }), { after: 0 })];
              if (showDescBelow && row.desc) ch.push(p(r(row.desc, { pt: 8 }), { before: 30, after: 0 }));
              break;
            case 'desc':
              ch = [p(r(row.desc, { pt: 8 }), { after: 0 })];
              break;
            case 'code':
              ch = [p(r(row.code), { after: 0 })];
              break;
            case 'qty':
              ch = [p(r(row.qty), { after: 0, align: al(c.key) })];
              break;
            case 'rate': {
              const n = num(row.rate);
              ch = [p(r(n == null ? row.rate : money(n, cur)), { after: 0, align: al(c.key) })];
              break;
            }
            case 'amount': {
              const a = rowAmount(row, cur);
              ch = [p(r(a.text, { pt: a.soft ? 8 : 8.5, color: a.soft ? MUT : BODY }), { after: 0, align: al(c.key) })];
              break;
            }
          }
          return cell(ch, ws[i] ?? 0, o);
        }),
      });
    });
    const bodyT: FileChild = body.length
      ? tbl(body, ws)
      : p(r('No items yet', { color: MUT }), { align: AlignmentType.CENTER, before: 100, after: 100 });
    if (!R)
      return [
        tbl(
          [
            new TableRow({
              tableHeader: true,
              children: [
                cell([head], w, { ml: 0, mr: 0, mt: 0, mb: 0, borders: { top: bl(A), left: bl(A), right: bl(A), bottom: none } }),
              ],
            }),
            new TableRow({
              children: [
                cell([bodyT], w, {
                  ml: 0,
                  mr: 0,
                  mt: 0,
                  mb: 0,
                  borders: { top: none, left: bl(LINE), right: bl(LINE), bottom: bl(LINE) },
                }),
              ],
            }),
          ],
          [w],
        ),
      ];
    return [
      roundBox(w, [
        { fill: A, stroke: A, pad: { t: 0, b: 0, l: 0, r: 0 }, children: [head] },
        { fill: WHITE, stroke: LINE, pad: { t: 0, b: 0, l: 0, r: 0 }, children: [bodyT] },
      ]),
    ];
  }
  function xTotals(t: TotalsSection, w: number): FileChild[] {
    const { rows, total } = totalRows(doc, t);
    const out: FileChild[] = [];
    const iw = t.card ? boxInner(w) : w;
    const kw = Math.round(iw * 0.5);
    const trs = rows.map(
      ([a, b]) =>
        new TableRow({
          children: [
            cell([p(r(a, { color: MUT }), { after: 0 })], kw, { ml: 0, mt: 50, mb: 50 }),
            cell([p(r(b, { color: HEAD }), { after: 0, align: AlignmentType.RIGHT })], iw - kw, { mr: 0, mt: 50, mb: 50 }),
          ],
        }),
    );
    if (t.total.visible) {
      const tt = {
        top: rows.length ? { style: BorderStyle.SINGLE, size: 10, color: HEAD } : none,
        bottom: none,
        left: none,
        right: none,
      };
      trs.push(
        new TableRow({
          children: [
            cell([p(r(t.total.label, { pt: 13, bold: true, color: HEAD }), { after: 0 })], kw, {
              ml: 0,
              mt: rows.length ? 120 : 40,
              mb: 40,
              borders: tt,
            }),
            cell(
              [p(r(money(total, cur), { pt: 13, bold: true, color: HEAD }), { after: 0, align: AlignmentType.RIGHT })],
              iw - kw,
              {
                mr: 0,
                mt: rows.length ? 120 : 40,
                mb: 40,
                borders: tt,
              },
            ),
          ],
        }),
      );
    }
    if (trs.length) {
      const tb = tbl(trs, [kw, iw - kw]);
      out.push(t.card ? card(w, [tb], false) : tb);
    }
    if (t.words.visible) {
      out.push(p(r(t.words.label, { pt: 7.5, color: MUT }), { before: 140, after: 20 }));
      out.push(p(r(amountWords(total, cur), { pt: 9.5, bold: true, color: HEAD }), { after: 40 }));
    }
    return out;
  }
  function xCard(s: CardSection, w: number): FileChild[] {
    const ch: FileChild[] = [];
    if (s.title) ch.push(cardTitle(s.title));
    const iw = boxInner(w);
    if (s.style === 'kv') {
      const rr = vis(s.kv);
      const f = s.valueFont ? VALUE_FONT_CSS[s.valueFont] : undefined;
      if (rr.length)
        ch.push(
          kvRows(
            rr.map((x) => [x.label, x.value]),
            iw,
            Math.round(iw * 0.38),
            { font: f?.word, bold: s.valueBold },
          ),
        );
    } else if (s.style === 'bullets')
      for (const b of vis(s.bullets))
        ch.push(
          p(
            [
              r('•  ', { pt: 8, bold: true, color: A }),
              ...(b.lead ? [r(`${b.lead} `, { pt: 8, bold: true, color: HEAD })] : []),
              r(b.text, { pt: 8 }),
            ],
            {
              after: 60,
            },
          ),
        );
    else if (s.text) for (const l of s.text.split(/\n/)) ch.push(p(r(l, { pt: 8 }), { after: 40 }));
    if (s.noteVisible && s.note) ch.push(p(r(s.note, { pt: 7.5, color: MUT }), { before: 80, after: 0 }));
    return [card(w, ch, s.fill)];
  }
  function sigBlock(b: SignaturesSection['blocks'][number], w: number): FileChild[] {
    const inner = b.image
      ? [p(imgRun(b.image, Math.min(240, (w / 15) * 0.8), 40), { after: 0, align: AlignmentType.CENTER })]
      : [p('', { after: 0, line: 420 })];
    return [
      p(r(b.above, { pt: 8, color: HEAD }), { align: AlignmentType.CENTER, after: 70, keepNext: true }),
      roundBox(w, [{ fill: FILL, stroke: LINE, children: inner, pad: { t: 40, b: 40 } }]),
      p(r(b.below, { pt: 8, color: MUT }), { align: AlignmentType.CENTER, before: 60, after: 0 }),
    ];
  }
  function xSign(s: SignaturesSection, w: number, inCol: boolean): FileChild[] {
    const b = vis(s.blocks);
    if (!b.length) return [];
    if (inCol) {
      const out: FileChild[] = [];
      b.forEach((x, i) => {
        if (i) out.push(spacer(160));
        out.push(...sigBlock(x, w));
      });
      return out;
    }
    const gap = 300;
    const cw = Math.floor((w - gap * (b.length - 1)) / b.length);
    const cells: TableCellT[] = [];
    const ws: number[] = [];
    b.forEach((x, i) => {
      if (i) {
        cells.push(cell([p('')], gap, { ml: 0, mr: 0 }));
        ws.push(gap);
      }
      cells.push(cell(sigBlock(x, cw), cw, { ml: 0, mr: 0, mt: 0, mb: 0 }));
      ws.push(cw);
    });
    return [tbl([new TableRow({ children: cells })], ws)];
  }
  function xSection(s: DocSection, w: number, inCol: boolean): FileChild[] {
    switch (s.type) {
      case 'header':
        return xHeader(s, w);
      case 'parties':
        return xParties(s, w);
      case 'items':
        return xItems(s, w);
      case 'totals':
        return xTotals(s, w);
      case 'card':
        return xCard(s, w);
      case 'signatures':
        return xSign(s, w, inCol);
      case 'footer':
        return s.text
          ? s.text.split(/\n/).map((l) => p(r(l, { pt: 7.5, color: MUT }), { align: AlignmentType.CENTER, after: 20 }))
          : [];
    }
  }

  const W = 11906 - 1440;
  const children: FileChild[] = [];
  groups(doc).forEach((g, gi) => {
    if (gi) children.push(spacer(200));
    if ('full' in g) {
      children.push(...xSection(g.full, W, false));
      return;
    }
    const LW = Math.round(W * 0.535);
    const GAP = 300;
    const RW = W - LW - GAP;
    const col = (arr: DocSection[], w: number) => {
      const out: FileChild[] = [];
      for (const s of arr) {
        const x = xSection(s, w, true);
        if (!x.length) continue;
        if (out.length) out.push(spacer(180));
        out.push(...x);
      }
      return out;
    };
    children.push(
      tbl(
        [
          new TableRow({
            children: [
              cell(col(g.left, LW), LW, { ml: 0, mr: 0, mt: 0, mb: 0 }),
              cell([p('')], GAP, { ml: 0, mr: 0 }),
              cell(col(g.right, RW), RW, { ml: 0, mr: 0, mt: 0, mb: 0 }),
            ],
          }),
        ],
        [LW, GAP, RW],
      ),
    );
  });
  if (!children.length) children.push(p(''));
  return new D.Document({
    creator: 'Cerfern admin',
    title: doc.fileName,
    styles: { default: { document: { run: { font: FONT, size: sz(8.5) } } } },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 620, bottom: 500, left: 720, right: 720 } } },
        children,
      },
    ],
  });
}

/* ---------- font embedding (Word's obfuscated .odttf) ---------- */
function guid(): string {
  const h = [...crypto.getRandomValues(new Uint8Array(16))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function obfuscate(bytes: Uint8Array, key: string): Uint8Array<ArrayBuffer> {
  const kb = (key.replace(/-/g, '').match(/../g) ?? []).map((x) => parseInt(x, 16)).reverse();
  const out = new Uint8Array(bytes);
  for (let i = 0; i < 32; i++) out[i] = (out[i] ?? 0) ^ (kb[i % 16] ?? 0);
  return out;
}

async function postProcess(blob: Blob, embedInter: boolean): Promise<Blob> {
  const { unzipSync, zipSync, strFromU8, strToU8 } = await import('fflate');
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  const read = (n: string) => {
    const f = files[n];
    return f ? strFromU8(f) : '';
  };
  // Images inside table cells otherwise inherit a 10pt line height and push the corners apart.
  files['word/document.xml'] = strToU8(
    read('word/document.xml').replace(/<w:r>(<w:drawing>)/g, '<w:r><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr>$1'),
  );
  if (embedInter) {
    const ttf = await interTtf();
    const kr = guid();
    const kb = guid();
    files['word/fonts/InterRegular.odttf'] = obfuscate(ttf.regular, kr);
    files['word/fonts/InterBold.odttf'] = obfuscate(ttf.bold, kb);
    let ft = read('word/fontTable.xml');
    if (!/<\/w:fonts>/.test(ft)) ft = ft.replace(/(<w:fonts[^>]*?)\/>/, '$1></w:fonts>');
    if (!/xmlns:r=/.test(ft))
      ft = ft.replace('<w:fonts ', '<w:fonts xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
    ft = ft.replace(
      '</w:fonts>',
      `<w:font w:name="Inter"><w:charset w:val="00"/><w:family w:val="swiss"/><w:pitch w:val="variable"/><w:embedRegular r:id="rIdInterR" w:fontKey="{${kr}}"/><w:embedBold r:id="rIdInterB" w:fontKey="{${kb}}"/></w:font></w:fonts>`,
    );
    files['word/fontTable.xml'] = strToU8(ft);
    const rp = 'word/_rels/fontTable.xml.rels';
    const T = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/font';
    let rels =
      read(rp) ||
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>';
    if (!/<\/Relationships>/.test(rels)) rels = rels.replace(/(<Relationships[^>]*?)\/>/, '$1></Relationships>');
    rels = rels.replace(
      '</Relationships>',
      `<Relationship Id="rIdInterR" Type="${T}" Target="fonts/InterRegular.odttf"/><Relationship Id="rIdInterB" Type="${T}" Target="fonts/InterBold.odttf"/></Relationships>`,
    );
    files[rp] = strToU8(rels);
    let ct = read('[Content_Types].xml');
    if (!/Extension="odttf"/.test(ct))
      ct = ct.replace(
        '<Default ',
        '<Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/><Default ',
      );
    files['[Content_Types].xml'] = strToU8(ct);
    let st = read('word/settings.xml');
    if (!/embedTrueTypeFonts/.test(st))
      st = /<w:displayBackgroundShape\/>/.test(st)
        ? st.replace('<w:displayBackgroundShape/>', '<w:displayBackgroundShape/><w:embedTrueTypeFonts/>')
        : st.replace(/(<w:settings[^>]*>)/, '$1<w:embedTrueTypeFonts/>');
    files['word/settings.xml'] = strToU8(st);
  }
  const zipped = zipSync(files, { level: 6 });
  return new Blob([zipped.slice()], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

export async function buildDocx(doc: InvoiceDoc, fields: BoundFields): Promise<Blob> {
  const D = await import('docx');
  const d = builder(D, doc, fields);
  const blob = await D.Packer.toBlob(d);
  return postProcess(blob, doc.theme.font === 'Inter');
}
