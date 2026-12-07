import type { BoundFields, InvoiceDoc } from '@cerfern/shared';
import { bytesToBase64, interTtf, loadDocFonts } from './fonts';
import { docHTML } from './render';

/* PDF export. The page is a high-resolution picture of the document (exactly what the preview shows); on top of
   it an invisible copy of every line of text is placed at the same spot, so the text can be selected, searched
   and copied (account numbers, for example). Loaded on demand. */

interface PdfLike {
  getFontList(): Record<string, unknown>;
  addFileToVFS(name: string, b64: string): void;
  addFont(file: string, family: string, style: string): void;
  setPage(n: number): void;
  setFont(family: string, style: string): void;
  setFontSize(n: number): void;
  getTextWidth(t: string): number;
  text(t: string, x: number, y: number, o: { renderingMode: 'invisible'; charSpace: number }): void;
  setProperties(p: { title: string; creator?: string }): void;
  internal: {
    pageSize: { getWidth(): number; getHeight(): number };
    getNumberOfPages(): number;
    scaleFactor: number;
  };
}
interface Worker {
  set(o: Record<string, unknown>): Worker;
  from(el: HTMLElement): Worker;
  toContainer(): Worker;
  toPdf(): Worker;
  then(fn: (this: { prop: { container: HTMLElement } }) => void): Worker;
  get(key: 'pdf', cb: (pdf: PdfLike) => void): Worker;
  outputPdf(type: 'blob'): Promise<Blob>;
}
type Html2Pdf = () => Worker;

interface TextLine {
  text: string;
  top: number;
  left: number;
  right: number;
  h: number;
  fs: number;
  bold: boolean;
  sp: boolean;
}
function collectText(container: HTMLElement): { items: TextLine[]; width: number } {
  const root = container.querySelector('.doc') ?? container;
  const base = container.getBoundingClientRect();
  const out: TextLine[] = [];
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!(n instanceof Text) || !n.parentElement) continue;
    const txt = n.data;
    if (!txt.trim()) continue;
    const st = getComputedStyle(n.parentElement);
    if (st.visibility === 'hidden' || st.display === 'none') continue;
    const fs = parseFloat(st.fontSize) || 11;
    const bold = (parseInt(st.fontWeight, 10) || 400) >= 600;
    let line: TextLine | null = null;
    const re = /\S+\s*/g;
    for (let m = re.exec(txt); m; m = re.exec(txt)) {
      const word = m[0].replace(/\s+$/, '');
      const rg = document.createRange();
      rg.setStart(n, m.index);
      rg.setEnd(n, m.index + word.length);
      const rs = rg.getClientRects();
      const a = rs[0];
      const b = rs[rs.length - 1];
      if (!a || !b) continue;
      const top = a.top - base.top;
      const left = a.left - base.left;
      const right = b.right - base.left;
      if (line && Math.abs(line.top - top) < Math.max(2, a.height * 0.4)) {
        line.text += (line.sp ? ' ' : '') + word;
        line.right = right;
      } else {
        if (line) out.push(line);
        line = { text: word, top, left, right, h: a.height, fs, bold, sp: false };
      }
      line.sp = /\s$/.test(m[0]);
    }
    if (line) out.push(line);
  }
  return { items: out, width: base.width };
}

function addTextLayer(
  pdf: PdfLike,
  data: { items: TextLine[]; width: number },
  fonts: { regular: string; bold: string },
  title: string,
): void {
  try {
    if (!data.items.length) return;
    if (!pdf.getFontList().ISText) {
      pdf.addFileToVFS('ISText-Regular.ttf', fonts.regular);
      pdf.addFont('ISText-Regular.ttf', 'ISText', 'normal');
      pdf.addFileToVFS('ISText-Bold.ttf', fonts.bold);
      pdf.addFont('ISText-Bold.ttf', 'ISText', 'bold');
    }
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    const f = pw / data.width;
    const pageCss = ph / f;
    const nPages = pdf.internal.getNumberOfPages();
    const sf = pdf.internal.scaleFactor;
    for (const it of data.items) {
      const pg = Math.floor((it.top + it.h / 2) / pageCss);
      if (pg < 0 || pg >= nPages) continue;
      pdf.setPage(pg + 1);
      pdf.setFont('ISText', it.bold ? 'bold' : 'normal');
      pdf.setFontSize(it.fs * f * sf);
      const w = (it.right - it.left) * f;
      const nat = pdf.getTextWidth(it.text);
      const cs = it.text.length > 1 ? (w - nat) / it.text.length : 0;
      const y = (it.top - pg * pageCss + it.h * 0.5) * f + it.fs * f * 0.35;
      pdf.text(it.text, it.left * f, y, { renderingMode: 'invisible', charSpace: cs });
    }
    pdf.setProperties({ title, creator: 'Cerfern admin' });
  } catch {
    /* the picture-only PDF is still valid without the searchable text layer */
  }
}

export async function buildPdf(doc: InvoiceDoc, fields: BoundFields): Promise<Blob> {
  const [{ default: html2pdfModule }, ttf] = await Promise.all([import('html2pdf.js'), interTtf(), loadDocFonts()]);
  const html2pdf = html2pdfModule as unknown as Html2Pdf;
  const fonts = { regular: bytesToBase64(ttf.regular), bold: bytesToBase64(ttf.bold) };
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px';
  host.setAttribute('aria-hidden', 'true');
  host.innerHTML = docHTML({ doc, fields, edit: false });
  const el = host.firstElementChild;
  if (!(el instanceof HTMLElement)) throw new Error('Nothing to export');
  el.classList.add('export');
  el.querySelectorAll('.d-card,.d-sig,.d-items tr,.d-words,.d-head').forEach((x) => {
    x.classList.add('avoid');
  });
  document.body.appendChild(host);
  try {
    await document.fonts.ready;
    let text: { items: TextLine[]; width: number } = { items: [], width: 794 };
    return await html2pdf()
      .set({
        margin: 0,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: {
          scale: 2,
          backgroundColor: '#ffffff',
          logging: false,
          onclone: (cloned: Document) => loadDocFonts(cloned).then(() => cloned.fonts.ready),
        },
        jsPDF: { unit: 'px', format: [794, 1123], orientation: 'portrait', hotfixes: ['px_scaling'] },
        pagebreak: { mode: ['css', 'legacy'], avoid: '.avoid' },
      })
      .from(el)
      .toContainer()
      .then(function () {
        text = collectText(this.prop.container);
      })
      .toPdf()
      .get('pdf', (pdf) => {
        addTextLayer(pdf, text, fonts, doc.fileName || 'Document');
      })
      .outputPdf('blob');
  } finally {
    host.remove();
  }
}
