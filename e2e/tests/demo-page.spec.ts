import { expect, test } from '@playwright/test';
import { expectAccessible } from './helpers';

/**
 * The QR code of the in-app demo sticker leads to /demo (2026-12-18): it says that it is a demo, that
 * nobody was notified, how ParkShield works, and links the stores. Never indexed.
 */
test('the demo sticker page explains the demo and is accessible', async ({ page }) => {
  await page.goto('/demo');
  await page.waitForLoadState('networkidle');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Das ist ein Demo-Aufkleber' }),
  ).toBeVisible();
  await expect(page.getByText('Es wurde niemand benachrichtigt.')).toBeVisible();
  await expect(page.getByText('Code scannen – ohne App und ohne Konto.')).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expectAccessible(page);
});
