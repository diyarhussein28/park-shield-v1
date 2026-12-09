import { createHash } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectAccessible, sql, staffBrowser } from './helpers';

// Store coupons, ops pages (2026-12-09, docs/superpowers/specs/2026-12-09-store-coupons-design.md §11).
test.describe('Gutscheine in Ops', () => {
  test.skip(({ isMobile }) => isMobile, 'ops pages are tested on desktop');
  // Both tests touch the global tier switches.
  test.describe.configure({ mode: 'serial' });

  test('finance creates a store coupon, reads its figures, deactivates it and sees the tiers', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    await sql(`DELETE FROM promo_codes WHERE code = 'E2E25' AND channel = 'store'`);
    const finance = await staffBrowser(browser, 'finanz', ['finance']);
    try {
      await finance.goto('/gutscheine');
      await finance.waitForLoadState('networkidle');
      await expect(finance.getByRole('heading', { level: 1, name: 'Gutscheine' })).toBeVisible();
      await expectAccessible(finance);

      // Create: own code, 25 % tier, both terms.
      const form = finance.getByRole('form', { name: 'Neuer Store-Gutschein' });
      await form.getByLabel('Zufälligen Gutscheincode erzeugen').uncheck();
      await form.getByLabel('Eigener Gutscheincode').fill('E2E25');
      await form.getByLabel('Höchstens so oft einlösbar').fill('50');
      await expectAccessible(finance);
      await form.getByRole('button', { name: 'Store-Gutschein anlegen' }).click();
      await expect(finance.getByText('Store-Gutschein E2E25 angelegt.')).toBeVisible();

      const list = finance.getByRole('list', { name: 'Store-Gutscheine' });
      const row = list.getByRole('listitem').filter({ hasText: 'E2E25' });
      await expect(row).toContainText('25 % Rabatt auf Jahresabo + Lifetime');
      await expect(row).toContainText('0 von 50 eingelöst');
      // Filters narrow the list.
      await finance.getByLabel('Code suchen').fill('zzz-none');
      await expect(row).toHaveCount(0);
      await finance.getByLabel('Code suchen').fill('e2e25');
      await expect(row).toHaveCount(1);

      // Tier panel: year 25 and lifetime 25 are on.
      const panel = finance.getByRole('list', { name: 'Rabattstufen' });
      for (const name of ['25 % · Jahresabo', '25 % · Lifetime'])
        await expect(panel.getByRole('listitem').filter({ hasText: name })).toContainText('an');

      // Detail: figures at 0, campaign link and QR code.
      await row.getByRole('link', { name: /^Öffnen/ }).click();
      await expect(
        finance.getByRole('heading', { level: 1, name: 'Gutschein E2E25' }),
      ).toBeVisible();
      await finance.waitForLoadState('networkidle');
      await expect(finance.locator('[data-stat="opsPromo.statRedemptions"]')).toHaveText('0');
      await expect(finance.getByText('https://park-shield.de/g/E2E25')).toBeVisible();
      await expect(
        finance.getByRole('img', { name: /QR-Code zum Kampagnen-Link E2E25/ }),
      ).toBeVisible();
      await expect(finance.getByRole('link', { name: 'Einlösungen als CSV' })).toHaveAttribute(
        'href',
        /\/redemptions\.csv$/,
      );
      await expectAccessible(finance);

      // Edit: a limit below the redemptions is refused by the API; a valid change is saved.
      const edit = finance.getByRole('form', { name: 'Bearbeiten' });
      await edit.getByLabel('Kampagne').fill('E2E Kampagne');
      await edit.getByRole('button', { name: 'Änderungen speichern' }).click();
      await expect(finance.getByText('Änderungen gespeichert.')).toBeVisible();
      const [saved] = await sql(`SELECT campaign FROM promo_codes WHERE code = 'E2E25'`);
      expect(saved.campaign).toBe('E2E Kampagne');

      // Deactivate, then activate again.
      await finance.getByRole('button', { name: 'Beenden' }).click();
      await expect(finance.getByText('Gutschein E2E25 beendet.')).toBeVisible();
      await expect(finance.getByText('inaktiv', { exact: true })).toBeVisible();
      await finance.getByRole('button', { name: 'Aktivieren' }).click();
      await expect(finance.getByText('Gutschein E2E25 aktiviert.')).toBeVisible();
      await finance.getByRole('button', { name: 'Beenden' }).click();
      await expect(finance.getByText('inaktiv', { exact: true })).toBeVisible();

      // Back on the list the coupon shows as inactive; „Inaktiv“ filter finds it.
      await finance.getByRole('link', { name: 'Alle Gutscheine' }).first().click();
      await finance.waitForLoadState('networkidle');
      await finance.getByLabel('Status').selectOption('inactive');
      await expect(
        finance
          .getByRole('list', { name: 'Store-Gutscheine' })
          .getByRole('listitem')
          .filter({ hasText: 'E2E25' }),
      ).toContainText('inaktiv');
    } finally {
      await sql(`DELETE FROM promo_codes WHERE code = 'E2E25' AND channel = 'store'`);
    }
  });

  test('a tier is switched off and on, and the sandbox code is entered in the test environment', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const tiers = await sql(`SELECT term, pct, enabled FROM promo_tiers ORDER BY term, pct`);
    const finance = await staffBrowser(browser, 'finanz', ['finance']);
    try {
      await finance.goto('/gutscheine');
      await finance.waitForLoadState('networkidle');
      const card = finance
        .getByRole('list', { name: 'Rabattstufen' })
        .getByRole('listitem')
        .filter({ hasText: '75 % · Lifetime' });
      const toggle = card.getByLabel('Stufe 75 % Lifetime anbieten');
      const before = await toggle.isChecked();
      await toggle.click();
      await expect(finance.getByText('Stufe gespeichert.')).toBeVisible();
      const [row] = await sql(
        `SELECT enabled FROM promo_tiers WHERE term = 'lifetime' AND pct = 75`,
      );
      expect(row.enabled).toBe(!before);

      await card.getByLabel('Sandbox-Code eintragen', { exact: true }).fill('E2ESANDBOX75');
      await card.getByRole('button', { name: 'Sandbox-Code speichern' }).click();
      await expect(finance.getByText('Sandbox-Code gespeichert.')).toBeVisible();
      // The same code twice is refused with a German message.
      await card.getByLabel('Sandbox-Code eintragen', { exact: true }).fill('E2ESANDBOX75');
      await card.getByRole('button', { name: 'Sandbox-Code speichern' }).click();
      await expect(finance.getByText('Diesen Apple-Code gibt es schon.')).toBeVisible();

      // „Code ersetzen“ asks first.
      await card.getByRole('button', { name: /^Code ersetzen/ }).click();
      await expect(card.getByText(/jetzt ersetzen\?/)).toBeVisible();
      await card.getByRole('button', { name: 'Abbrechen' }).click();
      await expect(card.getByText(/jetzt ersetzen\?/)).toHaveCount(0);
      await expectAccessible(finance);
    } finally {
      await sql(
        `DELETE FROM promo_store_codes WHERE apple_code_id LIKE 'manual:%' AND code_hash = decode($1, 'hex')`,
        [createHash('sha256').update('E2ESANDBOX75').digest('hex')],
      );
      for (const t of tiers)
        await sql(`UPDATE promo_tiers SET enabled = $3 WHERE term = $1 AND pct = $2`, [
          t.term,
          t.pct,
          t.enabled,
        ]);
    }
  });
});
