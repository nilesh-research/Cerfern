import { expect, test } from '@playwright/test';
import { expectAccessible } from './helpers';

test.describe('portfolio', () => {
  test('each project is its own section with its own screenshots', async ({ page }) => {
    await page.goto('/portfolio');
    const cards = page.locator('.cz-pf-card');
    await expect(cards).toHaveCount(5);
    const section = page.locator('.cz-pf').first();
    const strip = section.getByRole('list', { name: /screenshots$/ });
    const cover = section.locator('.cz-pf-media img');
    const before = await cover.getAttribute('src');
    const second = strip.getByRole('button', { name: /^Show image 2 of/ });
    await second.click();
    await expect(second).toHaveAttribute('aria-pressed', 'true');
    await expect(cover).not.toHaveAttribute('src', before ?? '');
    // Other sections keep their own selection.
    await expect(
      page
        .locator('.cz-pf')
        .nth(1)
        .getByRole('button', { name: /^Show image 1 of/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    // The "+N" tile opens the gallery at the first screenshot that did not fit in the strip.
    const more = page.getByRole('button', { name: /^View all \d+ images of / }).first();
    const total = Number(/View all (\d+)/.exec((await more.textContent()) ?? '')?.[1]);
    await more.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.cz-pfm-counter')).toHaveText(`6 / ${String(total)}`);
    // A bottom drawer covering 75% of the viewport; it slides away on Escape and the URL is cleaned up.
    const vp = page.viewportSize();
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        return box && vp ? [Math.round(box.y + box.height - vp.height), Math.round((box.height / vp.height) * 100)] : null;
      })
      .toEqual([0, 75]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(/project=/);
  });

  test('"View project details" opens that project in a shareable popup; Escape and Back close it', async ({ page }) => {
    await page.goto('/portfolio');
    const section = page.locator('.cz-pf').nth(1);
    const title = (await section.locator('.cz-pf-title').textContent()) ?? '';
    await section.getByRole('link', { name: 'View project details' }).click();
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    await expect(page).toHaveURL(/\?project=[a-f0-9]{24}/);
    await expect(dialog.getByText('2 of 5')).toBeVisible();
    // Scrolling the details expands the drawer from 75% to full screen; it keeps scrolling inside.
    const vp = page.viewportSize();
    const height = async () => {
      const box = await dialog.boundingBox();
      return box && vp ? Math.round((box.height / vp.height) * 100) : null;
    };
    await expect.poll(height).toBe(75);
    await dialog.locator('.cz-pfm-body').evaluate((el) => {
      el.scrollTo(0, 120);
    });
    await expect.poll(height).toBe(100);
    await expect.poll(() => dialog.locator('.cz-pfm-body').evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expectAccessible(page);
    const shared = page.url();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(/project=/);
    // Back closes the popup too (opening it added a history entry).
    await section.getByRole('link', { name: 'View project details' }).click();
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(/project=/);
    // A shared link reopens the same project, and closing it keeps the visitor on the page.
    await page.goto(shared);
    await expect(page.getByRole('dialog', { name: title })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page).toHaveURL(/\/portfolio$/);
  });

  test('reviews show ratings and accept one helpful vote', async ({ page }) => {
    await page.goto('/portfolio');
    const first = page.locator('.cz-rv-item').first();
    await expect(first.getByRole('img', { name: /Rated \d out of 5/ })).toBeVisible();
    const yes = first.getByRole('button', { name: 'Yes' });
    await yes.click();
    await expect(first.getByRole('status')).toHaveText(/Thanks/);
    await expect(yes).toBeDisabled();
    await page.reload();
    await expect(page.locator('.cz-rv-item').first().getByRole('button', { name: 'Yes' })).toBeDisabled();
  });
});
