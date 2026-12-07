import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** WCAG 2.2 AA scan; fails on any violation. */
export async function expectAccessible(page: Page, exclude: string[] = []): Promise<void> {
  // Scroll-reveal fades are transient states; audit the settled page (the site honours reduced motion).
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100);
  // Let any running fade-in transition settle, so contrast is measured on final colours.
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']);
  for (const sel of exclude) builder = builder.exclude(sel);
  const { violations } = await builder.analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

export const PUBLIC_PAGES = ['/', '/services', '/portfolio', '/culture', '/contact', '/privacy', '/privacy/recruitment'] as const;
