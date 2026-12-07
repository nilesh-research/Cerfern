import { describe, expect, it } from 'vitest';
import { safeNext } from '@/lib/admin/safe-next';

describe('safeNext (post-login redirect)', () => {
  it.each([
    ['/admin/leads?status=new', '/admin/leads?status=new'],
    ['/admin', '/admin'],
  ])('keeps in-app admin path %s', (input, out) => {
    expect(safeNext(input)).toBe(out);
  });
  it.each([
    null,
    '',
    'https://evil.example/admin',
    '//evil.example/admin',
    '/\\evil.example',
    '/admin\\@evil.example',
    '/services',
    '/admin/login?next=/x',
    'javascript:alert(1)',
  ])('rejects %s', (input) => {
    expect(safeNext(input)).toBe('/admin');
  });
});
