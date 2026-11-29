import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, mailbox, resetState, smsInbox, type Harness } from '../test/harness';

/** App Review login (2026-11-30): a fixed code for one address and one number, nothing is sent. */
const REVIEW = {
  REVIEW_LOGIN_EMAIL: 'Review@Example.de',
  REVIEW_LOGIN_CODE: '482916',
  REVIEW_LOGIN_PHONE: '+4915112345678',
};

let h: Harness;
beforeAll(async () => {
  h = await createHarness(REVIEW);
});
afterAll(() => h.close());
beforeEach(() => resetState(h));

const request = (email: string) =>
  h.app.inject({ method: 'POST', url: '/v1/auth/email/request', payload: { email, locale: 'en' } });
const verify = (email: string, code: string) =>
  h.app.inject({
    method: 'POST',
    url: '/v1/auth/email/verify-code',
    payload: { email, code, platform: 'ios' },
  });

async function reviewSession() {
  expect((await request('review@example.de')).statusCode).toBe(202);
  const res = await verify('review@example.de', REVIEW.REVIEW_LOGIN_CODE);
  expect(res.statusCode).toBe(200);
  return { authorization: `Bearer ${res.json().token as string}` };
}

describe('App Review login', () => {
  it('the review address signs in with the fixed code and gets no e-mail', async () => {
    await reviewSession();
    expect((await mailbox(h)).filter((m) => m.to === 'review@example.de')).toHaveLength(0);
  });

  it('a wrong code still counts and expires the request after 5 tries', async () => {
    await request('review@example.de');
    for (let i = 0; i < 4; i++)
      expect((await verify('review@example.de', '000000')).json()).toEqual({
        error: 'code_invalid',
      });
    expect((await verify('review@example.de', '000000')).json()).toEqual({ error: 'code_expired' });
    expect((await verify('review@example.de', REVIEW.REVIEW_LOGIN_CODE)).statusCode).toBe(400);
  });

  it('every other address is unchanged: an e-mail with a random code, the fixed code fails', async () => {
    await request('kim@example.de');
    expect((await mailbox(h)).some((m) => m.to === 'kim@example.de')).toBe(true);
    expect((await verify('kim@example.de', REVIEW.REVIEW_LOGIN_CODE)).statusCode).toBe(400);
  });

  it('the review account confirms only the configured number, with the fixed code and no SMS', async () => {
    const headers = await reviewSession();
    const other = await h.app.inject({
      method: 'POST',
      url: '/v1/channels/phone',
      headers,
      payload: { phone: '0151 99999999', channels: ['sms'], consent: true },
    });
    expect(other.json()).toEqual({ error: 'phone_invalid' });
    const start = await h.app.inject({
      method: 'POST',
      url: '/v1/channels/phone',
      headers,
      payload: { phone: '0151 12345678', channels: ['sms'], consent: true },
    });
    expect(start.statusCode).toBe(200);
    const ok = await h.app.inject({
      method: 'POST',
      url: '/v1/channels/phone/verify',
      headers,
      payload: { code: REVIEW.REVIEW_LOGIN_CODE },
    });
    expect(ok.json()).toEqual({ channels: ['sms'] });
    expect(await smsInbox(h)).toHaveLength(0);
  });
});
