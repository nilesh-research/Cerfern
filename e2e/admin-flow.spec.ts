import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { expectAccessible } from './helpers';

/**
 * Full admin journey against a seeded stack. CI creates the admin with `pnpm admin:create`
 * (ADMIN_EMAIL / ADMIN_PASSWORD), so the first sign-in must go through the forced password change.
 */
const EMAIL = process.env.ADMIN_EMAIL ?? '';
const TEMP = process.env.ADMIN_PASSWORD ?? '';
const NEXT = process.env.E2E_NEW_PASSWORD ?? 'e2e correct horse battery staple 42';

test.describe.configure({ mode: 'serial' });
test.skip(!EMAIL || !TEMP, 'ADMIN_EMAIL / ADMIN_PASSWORD not set');

async function signIn(page: Page, password: string) {
  await page.goto('/admin/login');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('unauthenticated visitors are sent to sign-in', async ({ page }) => {
  await page.goto('/admin/leads');
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fleads/);
  await expectAccessible(page);
});

test('wrong password shows a generic error', async ({ page }) => {
  await signIn(page, 'definitely-not-the-password');
  // Next.js' route announcer is also role=alert, so target the form's alert specifically.
  await expect(page.locator('.auth-alert')).toContainText(/incorrect|invalid/i);
});

test('first sign-in forces a password change', async ({ page }) => {
  await signIn(page, TEMP);
  await expect(page).toHaveURL(/\/admin\/account\?forced=1/);
  await page.getByLabel('Current password').fill(TEMP);
  await page.getByLabel('New password', { exact: true }).fill(NEXT);
  await page.getByLabel('Confirm new password').fill(NEXT);
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page).toHaveURL(/\/admin$/);
});

test('dashboard, tables and editors work and are accessible', async ({ page }) => {
  await signIn(page, NEXT);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expectAccessible(page);

  // Create a FAQ, find it with search, hide it optimistically, then delete it.
  await page.goto('/admin/faqs');
  await page.getByRole('button', { name: 'Add FAQ' }).click();
  await page.getByLabel('Question').fill('E2E: is this a test question?');
  await page.getByLabel(/^Answer/).fill('Yes - created by the end-to-end suite.');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText('FAQ created')).toBeVisible();
  await page.getByRole('searchbox', { name: /Search faqs/i }).fill('E2E: is this');
  await expect(page).toHaveURL(/q=E2E/);
  const row = page.getByRole('row', { name: /E2E: is this a test question/ });
  await row.getByRole('button', { name: /Live - click to hide/ }).click();
  await expect(row.getByRole('button', { name: /Hidden - click to show/ })).toBeVisible();
  await row.click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('dialog', { name: 'Are you sure?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Deleted')).toBeVisible();

  // Page editor validation + unsaved-changes guard.
  await page.goto('/admin/pages/home');
  await page.getByLabel('Headline', { exact: true }).fill('An unsaved draft headline');
  await page.getByRole('link', { name: 'Services', exact: true }).first().click();
  await expect(page.getByRole('dialog', { name: 'Are you sure?' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expectAccessible(page);

  // Keyboard-only reorder.
  await page.goto('/admin/services');
  await page.getByRole('button', { name: 'Reorder' }).click();
  await page
    .getByRole('button', { name: /Move .* down/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Save order' }).click();
  await expect(page.getByText('Order saved')).toBeVisible();

  // Command palette.
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('Leads');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/admin\/leads/);
  await expectAccessible(page);
});

test('invoices: write a quotation, convert it to an invoice and download PDF and Word', async ({ page }) => {
  const client = `E2E Travels ${String(Date.now())}`;
  await signIn(page, NEXT);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.goto('/admin/invoices');
  await expect(page.getByRole('heading', { name: 'Invoices & quotations' })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('link', { name: 'New quotation' }).first().click();
  const sheet = page.locator('.inv-sheet');
  await expect(sheet.locator('.doc')).toBeVisible();
  await page.getByLabel('Client', { exact: true }).fill(client);
  await expect(sheet).toContainText(client);
  // Panel editing: a rate on the first row updates the totals and the amount in words.
  await page.locator('.inv-gname', { hasText: 'Items table' }).click();
  const rate = page.locator('input[data-bind="sections.2.rows.0.rate"]');
  await rate.fill('25000');
  await rate.blur();
  await expect(sheet).toContainText('Twenty-Five Thousand');
  // Click-to-edit on the page itself.
  await sheet.locator('[data-e="sections.0.badge"]').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Valid 14 days');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Unsaved changes')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/invoices\/[a-f0-9]{24}$/);
  await expect(page.getByRole('heading', { name: /^Quotation QT-\d{4}-\d{4}$/ })).toBeVisible();
  await expect(sheet).toContainText('Valid 14 days');

  const pdf = page.waitForEvent('download');
  await page.getByRole('button', { name: 'PDF' }).click();
  expect((await pdf).suggestedFilename()).toMatch(/^Quotation_QT-\d{4}-\d{4}\.pdf$/);
  const word = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Word' }).click();
  expect((await word).suggestedFilename()).toMatch(/\.docx$/);

  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Convert to invoice' }).click();
  await expect(page.getByRole('heading', { name: /^Invoice INV-\d{4}-\d{4}$/ })).toBeVisible();
  await expect(sheet).toContainText('Billed To');
  await expect(sheet).toContainText(client);
  await expect(page.getByRole('link', { name: /Created from a quotation/ })).toBeVisible();

  await page.goto(`/admin/invoices?q=${encodeURIComponent(client)}`);
  await expect(page.getByRole('row', { name: new RegExp(`QT-\\d{4}-\\d{4}.*${client}.*accepted`, 'i') })).toBeVisible();
  await expect(page.getByRole('row', { name: new RegExp(`INV-\\d{4}-\\d{4}.*${client}.*draft`, 'i') })).toBeVisible();
});

test('media uploads are stored in the database and served from /media', async ({ page, request }) => {
  await signIn(page, NEXT);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.goto('/admin/media');
  const png = await sharp({ create: { width: 1000, height: 600, channels: 3, background: '#2f6f5e' } })
    .png()
    .toBuffer();
  await page.setInputFiles('#up-file', { name: 'e2e-upload.png', mimeType: 'image/png', buffer: png });
  await page.getByLabel('Alt text').fill('E2E uploaded image');
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  await expect(page.getByText('Image uploaded')).toBeVisible();
  const src = await page.locator('img[src^="/media/"]').first().getAttribute('src');
  expect(src).toMatch(/^\/media\/media\/[0-9a-f-]+(-\d+)?\.webp$/);
  const res = await request.get(src ?? '');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('image/webp');
  expect(res.headers()['cache-control']).toContain('immutable');
});

test('sign out ends the session', async ({ page }) => {
  await signIn(page, NEXT);
  await page.getByRole('button', { name: /Administrator/ }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login/);
});
