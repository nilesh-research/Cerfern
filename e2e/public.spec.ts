import { expect, test } from '@playwright/test';
import { expectAccessible, PUBLIC_PAGES } from './helpers';

for (const path of PUBLIC_PAGES) {
  test.describe(`public page ${path}`, () => {
    test('renders with SEO essentials', async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.locator('h1')).toHaveCount(1);
      const title = await page.title();
      expect(title.length).toBeGreaterThan(5);
      expect(title.length).toBeLessThanOrEqual(70);
      const description = await page.locator('meta[name="description"]').getAttribute('content');
      expect(description?.length ?? 0).toBeGreaterThan(30);
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical).toMatch(/^https?:\/\//);
      await expect(page.locator('meta[property="og:image"]')).toHaveCount(1);
      for (const ld of await page.locator('script[type="application/ld+json"]').allTextContents()) {
        expect(() => JSON.parse(ld) as unknown).not.toThrow();
      }
      // Every image has alt text (empty alt is allowed only for decorative images).
      expect(await page.locator('img:not([alt])').count()).toBe(0);
    });

    test('meets WCAG 2.2 AA (axe)', async ({ page }) => {
      await page.goto(path);
      await expectAccessible(page);
    });
  });
}

test('security headers and CSP nonce are present on HTML', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("script-src 'self' 'nonce-");
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBeTruthy();
});

test('robots.txt and sitemap.xml are served and consistent', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /admin');
  expect(robots).toMatch(/Sitemap: https?:\/\/.+\/sitemap\.xml/);
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('<urlset');
  expect(sitemap).not.toContain('/admin');
});

test('unknown routes return a real 404 with noindex', async ({ page }) => {
  const res = await page.goto('/this-page-does-not-exist');
  expect(res?.status()).toBe(404);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
});

test('contact form validates in the browser before submitting', async ({ page }) => {
  await page.goto('/contact');
  await page
    .getByRole('button', { name: /send|book|submit|schedule/i })
    .first()
    .click();
  await expect(page.locator('[role="alert"], .cz-field-error').first()).toBeVisible();
});

test('keyboard users can skip to content and open the mobile menu', async ({ page, isMobile }) => {
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  if (isMobile) {
    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(page.getByRole('navigation', { name: 'Mobile' })).toBeVisible();
  }
});
