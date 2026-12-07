import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DashboardSkeleton, FormPageSkeleton, MediaPageSkeleton, TablePageSkeleton } from '@/components/admin/skeletons';

describe('route skeletons', () => {
  it.each([
    ['dashboard', <DashboardSkeleton key="d" />, 'Loading dashboard'],
    ['table', <TablePageSkeleton key="t" label="Loading leads" cols={5} tabs />, 'Loading leads'],
    ['form', <FormPageSkeleton key="f" label="Loading settings" />, 'Loading settings'],
    ['media', <MediaPageSkeleton key="m" />, 'Loading media library'],
  ])('%s skeleton is announced as busy and hides decorative shapes', (_n, el, label) => {
    const { container } = render(el);
    const status = screen.getByRole('status', { name: label });
    expect(status.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelectorAll('.skel').length).toBeGreaterThan(3);
    for (const s of container.querySelectorAll('.skel')) expect(s.getAttribute('aria-hidden')).toBe('true');
  });
});
