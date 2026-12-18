import { expect, test } from '@playwright/test';
import {
  API_URL,
  appSession,
  payPlan,
  SAMPLE_PROFILE,
  smsCodeFor,
  uniqueEmail,
  uniqueMobile,
} from './helpers';

/**
 * E-mail-only sign-up (owner decision 2026-12-18): a new account can pay with nothing but its e-mail
 * address; name, address and the mobile number stay optional and are still validated when given.
 */
test('a new account pays with only its e-mail; profile and mobile number stay optional', async ({
  request,
}) => {
  const email = uniqueEmail('profil');
  const app = await appSession(request, email);
  const { immediateStart, terms } = (await (
    await request.get(`${API_URL}/v1/legal/checkout-texts?locale=de`)
  ).json()) as { immediateStart: { version: number }; terms: { version: number } };

  const me = (await (
    await request.get(`${API_URL}/v1/me/profile`, { headers: app.headers })
  ).json()) as { complete: boolean; newAccount: boolean; phoneVerified: boolean };
  expect(me).toMatchObject({ complete: false, newAccount: true, phoneVerified: false });
  const checkout = await request.post(`${API_URL}/v1/billing/checkout`, {
    headers: app.headers,
    data: {
      immediateStart: true,
      immediateStartVersion: immediateStart.version,
      termsVersion: terms.version,
    },
  });
  expect(checkout.status(), await checkout.text()).toBe(200);

  // Optional data is still checked when it is given.
  const badPostcode = await request.put(`${API_URL}/v1/me/profile`, {
    headers: app.headers,
    data: { ...SAMPLE_PROFILE, postalCode: '5066' },
  });
  expect(badPostcode.status()).toBe(400);
  const landline = await request.post(`${API_URL}/v1/channels/phone`, {
    headers: app.headers,
    data: { phone: '0221 1234567', channels: ['sms'], consent: true },
  });
  expect(landline.status()).toBe(400);
  expect(await landline.json()).toMatchObject({ error: 'phone_not_mobile' });

  const phone = uniqueMobile();
  const start = await request.post(`${API_URL}/v1/channels/phone`, {
    headers: app.headers,
    data: { phone, channels: ['sms'], consent: true },
  });
  expect(start.status(), await start.text()).toBe(200);
  const verified = await request.post(`${API_URL}/v1/channels/phone/verify`, {
    headers: app.headers,
    data: { code: await smsCodeFor(request, phone) },
  });
  expect(verified.status()).toBe(200);
  await payPlan(request, { email, ...app, phone });
});
