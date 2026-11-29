import { expect, test, type Page } from '@playwright/test';
import {
  API_URL,
  appSession,
  expectAccessible,
  staffBrowser,
  uniqueEmail,
  waitForMail,
} from './helpers';

test.describe.configure({ mode: 'serial' });

/**
 * Turns complimentary access on through the ops API (as „Einstellungen“ does), so every API process
 * reloads its settings at once. Global, but only grants for this run's addresses are affected.
 */
async function enable(page: Page) {
  const csrf = (await page.context().cookies()).find((c) => c.name.endsWith('ps_ops_csrf'))!.value;
  const list = (await (await page.request.get('/ops/v1/settings')).json()) as {
    settings: { key: string; value: unknown; version: number }[];
  };
  const s = list.settings.find((x) => x.key === 'complimentary.enabled');
  if (s?.value === true) return;
  const res = await page.request.put('/ops/v1/settings/complimentary.enabled', {
    headers: { 'x-csrf-token': csrf },
    data: { value: true, version: s?.version ?? 0, reason: 'E2E Gratiszugang' },
  });
  expect(res.status(), await res.text()).toBe(200);
}

test('staff grant complimentary access; the person gets it by signing in, staff end it', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const admin = await staffBrowser(browser, 'gratis', ['admin', 'superadmin']);
  await enable(admin);
  const email = uniqueEmail('gratis');
  const esc = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  await admin.goto('/gratiszugang');
  await admin.waitForLoadState('networkidle');
  await expect(admin.getByRole('heading', { level: 1, name: 'Gratiszugang' })).toBeVisible();
  await expectAccessible(admin);

  const form = admin.getByRole('form', { name: 'Gratiszugang vergeben' });
  await form.getByLabel('E-Mail-Adresse').fill(email.toUpperCase());
  await form.getByLabel('Kategorie').selectOption({ label: 'Influencer' });
  await form.getByLabel('Interne Notiz').fill('Kooperation E2E');
  // Without the person's consent the button stays off (§ 7 UWG).
  await expect(form.getByRole('button', { name: 'Gratiszugang vergeben' })).toBeDisabled();
  await form.getByLabel('Die Person ist einverstanden', { exact: false }).check();
  await form.getByRole('button', { name: 'Gratiszugang vergeben' }).click();
  await expect(admin.getByText(`Gratiszugang für ${email} vergeben.`)).toBeVisible();

  const row = admin.getByTestId('grant').filter({ hasText: email });
  await expect(row).toContainText('Eingeladen');
  await expect(row).toContainText('Influencer');
  await expect(row).toContainText('Unbefristet');
  await expect(row).toContainText('noch kein Konto');

  // The invitation went out in the ParkShield layout; staff can send it again.
  const invite = await waitForMail(request, email, 'complimentary_invite');
  expect(invite.subject).toBe('Ihr kostenloser Zugang zu ParkShield');
  expect(invite.text).toContain('0,00 €');
  await expect(row).toContainText('Einladung gesendet am');
  await row
    .getByRole('button', { name: new RegExp(`^Einladung erneut senden\\s?: ${esc}$`) })
    .click();
  await expect(admin.getByText(`Einladung an ${email} erneut gesendet.`)).toBeVisible();
  await expect(row).toContainText('2 Mal');
  await expect(row).toContainText('Kooperation E2E');

  // The same address twice: refused.
  await form.getByLabel('E-Mail-Adresse').fill(email);
  await form.getByLabel('Die Person ist einverstanden', { exact: false }).check();
  await form.getByRole('button', { name: 'Gratiszugang vergeben' }).click();
  await expect(
    admin.getByText('Für diese Adresse gibt es schon einen offenen Gratiszugang.'),
  ).toBeVisible();

  // The person signs in with the invited address in the app: the plan is there without payment.
  const app = await appSession(request, email);
  await waitForMail(request, email, 'complimentary_active');
  const sub = await request.get(`${API_URL}/v1/billing/subscription`, { headers: app.headers });
  expect((await sub.json()).subscription).toMatchObject({
    provider: 'complimentary',
    unifiedStatus: 'ACTIVE',
    complimentary: { until: null },
  });

  // Filter and search show it as active, with an account and the free decal still open.
  const filter = admin.getByRole('form', { name: 'Filter' });
  await filter.getByLabel('Status', { exact: true }).selectOption({ label: 'Aktiv' });
  await filter.getByLabel('E-Mail-Adresse suchen').fill(email.split('@')[0]!);
  await filter.getByRole('button', { name: 'Anzeigen' }).click();
  await expect(row).toContainText('Aktiv');
  await expect(row).toContainText('Konto vorhanden');
  await expect(row).toContainText('Gratis-Aufkleber offen');
  await expect(admin.getByTestId('grant')).toHaveCount(1);

  // Ending it removes the access at once; it can be reactivated.
  await row.getByRole('button', { name: new RegExp(`^Beenden\\s?: ${esc}$`) }).click();
  await expect(admin.getByText(`Gratiszugang für ${email} beendet.`)).toBeVisible();
  const after = await request.get(`${API_URL}/v1/billing/subscription`, { headers: app.headers });
  expect((await after.json()).subscription).toBeNull();

  await filter.getByLabel('Status', { exact: true }).selectOption({ label: 'Beendet' });
  await filter.getByRole('button', { name: 'Anzeigen' }).click();
  await row.getByRole('button', { name: new RegExp(`^Wieder aktivieren\\s?: ${esc}$`) }).click();
  await expect(admin.getByText(`Gratiszugang für ${email} wieder aktiviert.`)).toBeVisible();
  const back = await request.get(`${API_URL}/v1/billing/subscription`, { headers: app.headers });
  expect((await back.json()).subscription.provider).toBe('complimentary');

  // The dashboard counts free access apart from paying plans.
  await admin.goto('/');
  await expect(admin.getByText('Gratiszugänge', { exact: true })).toBeVisible();
  await expect(admin.getByText('Zahlende Abos', { exact: true })).toBeVisible();
  await admin.context().close();
});

test('without the permission there is no menu entry and no list', async ({ browser }) => {
  const support = await staffBrowser(browser, 'gratis-support', ['support']);
  await support.goto('/');
  await expect(support.getByRole('link', { name: 'Gratiszugang' })).toHaveCount(0);
  await support.goto('/gratiszugang');
  await expect(
    support.getByText('Dafür fehlt Ihnen die Berechtigung', { exact: false }),
  ).toBeVisible();
  await expect(support.getByTestId('grant')).toHaveCount(0);
  await support.context().close();
});
