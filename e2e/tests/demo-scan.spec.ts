import { expect, test, type APIRequestContext } from '@playwright/test';
import { API_URL, appPushesTo, expectAccessible, scannerPage } from './helpers';

/**
 * The read-only demo (design 2026-12-18): „Aufkleber testen“ in the app opens the real scanner page of
 * the demo car, `/s/DEMO#d=<session>`. Sending there reaches the visitor's phone by push, and his reply
 * shows on the page as for a real alert. Without a session (someone scanned the demo QR from a screen)
 * the page explains instead of sending.
 */
const startSession = async (request: APIRequestContext) => {
  const pushToken = `fcm-demo-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const res = await request.post(`${API_URL}/v1/app/demo/session`, {
    data: { pushToken, platform: 'android', appVersion: '1.5.0', lang: 'de' },
  });
  expect(res.status()).toBe(201);
  const body = (await res.json()) as { sessionId: string; scanUrl: string };
  return { ...body, pushToken };
};

test('the demo page looks like the scanner page with a demo note', async ({ browser }) => {
  const { ctx, page } = await scannerPage(browser, '/s/DEMO');
  await page.waitForLoadState('networkidle');
  await expect(
    page.getByText('Demo – Ihre Test-Warnung geht an das Handy mit der ParkShield-Demo.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Licht brennt noch/ })).toBeVisible();
  await expect(page.getByText('Testmodus')).toHaveCount(0);
  await expectAccessible(page);
  await ctx.close();
});

test('without a session it explains instead of sending', async ({ browser }) => {
  const { ctx, page } = await scannerPage(browser, '/s/DEMO');
  await page.waitForLoadState('networkidle');
  await expect(
    page.getByText(
      'Öffnen Sie die Demo in der ParkShield-App und tippen Sie dort auf „Aufkleber testen“.',
    ),
  ).toBeVisible();
  await expect(page.locator('#go')).toBeHidden();
  await ctx.close();
});

test('with a session it sends to the phone and shows the reply live', async ({
  browser,
  request,
}) => {
  const s = await startSession(request);
  const url = new URL(s.scanUrl);
  const { ctx, page } = await scannerPage(browser, `/s/DEMO${url.hash}`);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#go')).toBeVisible();
  await page.getByRole('button', { name: /Licht brennt noch/ }).click();
  await page.locator('#go').click();
  await expect(page.locator('#status')).toBeVisible();

  let demoAlertId = '';
  await expect
    .poll(async () => {
      const [push] = await appPushesTo(request, s.pushToken);
      demoAlertId = push?.body.message.data.demoAlertId ?? '';
      return push?.body.message.data.kind;
    })
    .toBe('demo');

  const ack = await request.post(`${API_URL}/v1/app/demo/alerts/${demoAlertId}/ack`, {
    headers: { 'x-demo-session': s.sessionId },
    data: { reply: 'coming' },
  });
  expect(ack.status()).toBe(200);
  await expect(page.getByText('Der Fahrzeughalter ist unterwegs.')).toBeVisible({
    timeout: 20_000,
  });
  await ctx.close();
});

test('the demo page offers no own message and no report link', async ({ browser, request }) => {
  const s = await startSession(request);
  const { ctx, page } = await scannerPage(browser, `/s/DEMO${new URL(s.scanUrl).hash}`);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#go')).toBeVisible();
  await expect(page.locator('#custom-open')).toBeHidden();
  await expect(page.locator('#report-open')).toBeHidden();
  await ctx.close();
});

test('an expired session explains instead of a generic error', async ({ browser }) => {
  const { ctx, page } = await scannerPage(browser, `/s/DEMO#d=${'e'.repeat(40)}`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: /Licht brennt noch/ }).click();
  await page.locator('#go').click();
  await expect(page.locator('#error')).toHaveText(
    'Öffnen Sie die Demo in der ParkShield-App und tippen Sie dort auf „Aufkleber testen“.',
  );
  await ctx.close();
});
