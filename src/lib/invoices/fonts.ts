/* Fonts used by the invoice document, served from /invoice-fonts (licences alongside).
   Inter is needed as TrueType bytes too: the PDF text layer and the Word file embed it. */

const BASE = '/invoice-fonts';
const FACES: { family: string; weight: string; file: string }[] = [
  { family: 'Inter', weight: '400', file: 'Inter-Regular.ttf' },
  { family: 'Inter', weight: '700', file: 'Inter-Bold.ttf' },
  { family: 'IS Typewriter', weight: '400', file: 'courier-prime-400.woff2' },
  { family: 'IS Typewriter', weight: '700', file: 'courier-prime-700.woff2' },
  { family: 'IS Old Typewriter', weight: '400', file: 'special-elite-400.woff2' },
  { family: 'IS Mono', weight: '400', file: 'ibm-plex-mono-400.woff2' },
  { family: 'IS Mono', weight: '700', file: 'ibm-plex-mono-700.woff2' },
];

const bytesCache = new Map<string, Promise<ArrayBuffer>>();
function fontBytes(file: string): Promise<ArrayBuffer> {
  let p = bytesCache.get(file);
  if (!p) {
    p = fetch(`${BASE}/${file}`, { credentials: 'same-origin' }).then((r) => {
      if (!r.ok) throw new Error(`Font ${file} could not be loaded`);
      return r.arrayBuffer();
    });
    bytesCache.set(file, p);
    p.catch(() => bytesCache.delete(file));
  }
  return p;
}

const loaded = new WeakSet<FontFaceSet>();
/** Registers the document fonts in a document (the page, or html2canvas's cloned frame). */
export async function loadDocFonts(doc: Document = document): Promise<void> {
  // `fonts` / FontFace are missing in non-browser environments (tests); the CSS fallback stack applies there.
  const set = (doc as Partial<Document>).fonts;
  const FF = doc.defaultView?.FontFace ?? (typeof FontFace === 'undefined' ? undefined : FontFace);
  if (!set || !FF || loaded.has(set)) return;
  await Promise.all(
    FACES.map(async (f) => {
      try {
        const face = new FF(f.family, (await fontBytes(f.file)).slice(0), { weight: f.weight });
        set.add(face);
        await face.load();
      } catch {
        /* a missing optional face falls back to the CSS stack */
      }
    }),
  );
  loaded.add(set);
}

export async function interTtf(): Promise<{ regular: Uint8Array; bold: Uint8Array }> {
  const [r, b] = await Promise.all([fontBytes('Inter-Regular.ttf'), fontBytes('Inter-Bold.ttf')]);
  return { regular: new Uint8Array(r.slice(0)), bold: new Uint8Array(b.slice(0)) };
}

export function bytesToBase64(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}
