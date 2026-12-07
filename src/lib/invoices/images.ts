import { INVOICE_IMAGE_MAX, type InvoiceImage } from '@cerfern/shared';

/* Logos and signatures are embedded in the document as data: URIs so PDF and Word exports are self-contained.
   They are downscaled here first; transparent PNGs stay PNG, large photos fall back to JPEG. */

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve(img);
    };
    img.onerror = () => {
      reject(new Error('That image could not be read. Try a PNG or JPG.'));
    };
    img.src = src;
  });
}

function encode(img: HTMLImageElement, max: number): InvoiceImage {
  for (let limit = max; limit >= 120; limit = Math.round(limit * 0.75)) {
    const k = Math.min(1, limit / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    if (!g) break;
    g.drawImage(img, 0, 0, c.width, c.height);
    const png = c.toDataURL('image/png');
    if (png.length <= INVOICE_IMAGE_MAX * 0.9) return { src: png, w: c.width, h: c.height };
    // JPEG has no transparency: paint white underneath so transparent areas don't turn black.
    g.globalCompositeOperation = 'destination-over';
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    const jpg = c.toDataURL('image/jpeg', 0.86);
    if (jpg.length <= INVOICE_IMAGE_MAX * 0.9) return { src: jpg, w: c.width, h: c.height };
  }
  throw new Error('That image is too large. Try a smaller file.');
}

export async function fileToInvoiceImage(file: File, max = 800): Promise<InvoiceImage> {
  if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Use a PNG, JPG or WebP image.');
  const url = URL.createObjectURL(file);
  try {
    return encode(await loadImage(url), max);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Same-origin image (e.g. the site logo under /brand or /media) as an embedded image, or null if unavailable. */
export async function urlToInvoiceImage(path: string, max = 600): Promise<InvoiceImage | null> {
  if (!path.startsWith('/') || path.startsWith('//')) return null;
  try {
    const res = await fetch(path, { credentials: 'same-origin' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith('image/') || blob.type === 'image/svg+xml') return null;
    const url = URL.createObjectURL(blob);
    try {
      return encode(await loadImage(url), max);
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

/** Raw bytes of an embedded image (for the Word export). */
export function dataUrlBytes(src: string): Uint8Array {
  const b64 = src.slice(src.indexOf(',') + 1);
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
export const dataUrlType = (src: string): 'png' | 'jpg' => (src.startsWith('data:image/jpeg') ? 'jpg' : 'png');
