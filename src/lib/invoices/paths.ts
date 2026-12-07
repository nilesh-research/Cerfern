/* Dot-path access into the invoice document ("sections.3.rows.0.name"), used by the studio's form bindings and
   click-to-edit preview. Paths only ever come from markup the studio generated itself. */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor']);

function child(o: unknown, k: string): unknown {
  if (FORBIDDEN.has(k)) return undefined;
  if (Array.isArray(o)) return o[Number(k)] as unknown;
  if (isObj(o)) return o[k];
  return undefined;
}

export function getPath(root: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>(child, root);
}

export function setPath(root: unknown, path: string, value: unknown): void {
  const keys = path.split('.');
  const last = keys.pop();
  if (last === undefined || FORBIDDEN.has(last)) return;
  const parent = keys.reduce<unknown>(child, root);
  if (Array.isArray(parent)) parent[Number(last)] = value;
  else if (isObj(parent)) parent[last] = value;
}

export function getArray(root: unknown, path: string): unknown[] {
  const v = getPath(root, path);
  return Array.isArray(v) ? v : [];
}

export function getString(root: unknown, path: string): string {
  const v = getPath(root, path);
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}
