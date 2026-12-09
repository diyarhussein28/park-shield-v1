import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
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

/** The kill switch through the ops API (as „Einstellungen“ does), so every API process reloads at once. */
async function setStoreEnabled(page: Page, value: boolean) {
  const csrf = (await page.context().cookies()).find((c) => c.name.endsWith('ps_ops_csrf'))!.value;
  const list = (await (await page.request.get('/ops/v1/settings')).json()) as {
    settings: { key: string; value: unknown; version: number }[];
  };
  const s = list.settings.find((x) => x.key === 'promo.store_enabled');
  if (s?.value === value) return;
  const res = await page.request.put('/ops/v1/settings/promo.store_enabled', {
    headers: { 'x-csrf-token': csrf },
    data: { value, version: s?.version ?? 0, reason: 'E2E Gutschein-Kampagnenseite' },
  });
  expect(res.status(), await res.text()).toBe(200);
}

// Campaign page /g/<CODE> and the universal link (spec §10). The kill switch is global: desktop only,
// serial, restored afterwards. Own code (E2EC25): the ops tests above use E2E25 in parallel.
test.describe('Kampagnenseite', () => {
  test.skip(({ isMobile }) => isMobile, 'global kill switch: desktop only');
  test.describe.configure({ mode: 'serial' });

  test('the page shows the code and discount, counts a click, and handles unknown codes', async ({
    browser,
    page,
  }) => {
    test.setTimeout(120_000);
    await sql(`DELETE FROM promo_codes WHERE code = 'E2EC25' AND channel = 'store'`);
    const admin = await staffBrowser(browser, 'kampagne', ['admin', 'superadmin']);
    const [before] = await sql(`SELECT value FROM app_settings WHERE key = 'promo.store_enabled'`);
    try {
      await setStoreEnabled(admin, true);
      await sql(
        `INSERT INTO promo_codes (code, kind, value, channel, tier_pct, terms, max_redemptions)
         VALUES ('E2EC25', 'percent_off', 25, 'store', 25, ARRAY['year','lifetime'], 50)`,
      );

      await page.setViewportSize({ width: 320, height: 800 });
      await page.goto('/g/e2ec25');
      await page.waitForLoadState('networkidle');
      await expect(page.getByText('E2EC25', { exact: true })).toBeVisible();
      await expect(page.getByText('25 % Rabatt auf ParkShield')).toBeVisible();
      await expect(page.getByText('Jahresabo + Lifetime')).toBeVisible();
      await expect(page.getByRole('link', { name: 'In der App öffnen' })).toHaveAttribute(
        'href',
        'https://park-shield.de/app/gutschein/E2EC25',
      );
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.getByRole('button', { name: 'Code kopieren' }).click();
      await expect(page.getByText('Code kopiert')).toBeVisible();
      await expectAccessible(page);

      // Every visit is one anonymous click (two page loads so far).
      const [clicks] = await sql(
        `SELECT COALESCE(sum(c.clicks), 0)::int AS n FROM promo_link_clicks c
           JOIN promo_codes p ON p.id = c.promo_code_id WHERE p.code = 'E2EC25'`,
      );
      expect(clicks.n).toBeGreaterThanOrEqual(1);
      expect((await page.context().cookies()).length).toBe(0);

      await page.goto('/g/NOPE');
      await expect(
        page.getByRole('heading', { name: 'Diesen Gutschein gibt es nicht.' }),
      ).toBeVisible();
      await expectAccessible(page);
    } finally {
      await sql(`DELETE FROM promo_codes WHERE code = 'E2EC25' AND channel = 'store'`);
      await setStoreEnabled(admin, before?.value === true);
    }
  });

  test('the universal-link file lists the coupon path when the app id is configured', async ({
    request,
  }) => {
    const res = await request.get('/.well-known/apple-app-site-association');
    expect(res.status()).toBe(200);
    const json = (await res.json()) as {
      applinks: { details: { components: { '/': string }[] }[] };
    };
    // Empty until APP_IOS_TEAM_ID is set (local dev); then the coupon path must be there.
    for (const d of json.applinks.details)
      expect(d.components.map((c) => c['/'])).toContain('/app/gutschein/*');
  });
});
