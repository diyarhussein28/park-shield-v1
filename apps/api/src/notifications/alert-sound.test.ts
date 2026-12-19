import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FieldCrypto } from '../core/crypto';
import { CRYPTO } from '../core/tokens';
import { DEV_CAPTCHA_SOLUTION } from '../providers/captcha';
import {
  appPushes,
  createHarness,
  registerAppDevice,
  resetState,
  subscribe,
  type Harness,
} from '../test/harness';
import { DispatchService } from './dispatch.service';

/** Our own alert sound reaches only app builds that bundle it (design 2026-12-15 §B). */
let h: Harness;
let crypto: FieldCrypto;

beforeAll(async () => {
  h = await createHarness();
  crypto = h.app.get<FieldCrypto>(CRYPTO);
});
afterAll(() => h.close());
beforeEach(() => resetState(h));

const OWNER = 'owner@example.de';

async function alertTo(appVersion: string) {
  const s = await subscribe(h, OWNER);
  const v = (
    await h.app.inject({
      method: 'POST',
      url: '/v1/vehicles',
      headers: s.headers,
      payload: { nickname: 'Der Blaue', plate: 'K-AB 1234' },
    })
  ).json();
  const t = await h.db
    .selectFrom('qr_tokens')
    .select('code_enc')
    .where('id', '=', v.decal.tokenId)
    .executeTakeFirstOrThrow();
  await registerAppDevice(h, OWNER, 'fcm-token-phone-0000000001', appVersion);
  const res = await h.app.inject({
    method: 'POST',
    url: `/v1/scan/${crypto.decrypt(t.code_enc)}/alerts`,
    remoteAddress: '198.51.100.7',
    payload: { captcha: DEV_CAPTCHA_SOLUTION, lang: 'de', type: 'lights_on' },
  });
  expect(res.statusCode, res.body).toBe(201);
  const { alertId } = res.json() as { alertId: string };
  await h.app.get(DispatchService).dispatch(alertId);
  const push = (await appPushes(h)).find((p) => p.body.message.data.alertId === alertId);
  expect(push).toBeDefined();
  const m = push!.body.message;
  // The fake sender keeps the exact FCM body; the Android part is typed loosely in the harness.
  return { ...m, android: m.android as { notification: Record<string, unknown> } };
}

describe('the alert push and our sound', () => {
  it('app 1.4.0: channel alerts_v2 and ps_alert', async () => {
    const m = await alertTo('1.4.0');
    expect(m.android.notification.channel_id).toBe('alerts_v2');
    expect(m.android.notification.sound).toBe('ps_alert');
    expect(m.apns.payload.aps.sound).toBe('ps_alert.wav');
  });

  it('app 1.6.0: the chime (channel alerts_v3, ps_alarm), owner request 2026-12-19', async () => {
    const m = await alertTo('1.6.0');
    expect(m.android.notification.channel_id).toBe('alerts_v3');
    expect(m.android.notification.sound).toBe('ps_alarm');
    expect(m.apns.payload.aps.sound).toBe('ps_alarm.wav');
  });

  it('app 1.5.0 keeps the 1.4.0 sound (its build has no chime file)', async () => {
    const m = await alertTo('1.5.0');
    expect(m.android.notification.channel_id).toBe('alerts_v2');
    expect(m.apns.payload.aps.sound).toBe('ps_alert.wav');
  });

  it('app 1.3.0: the channel alerts and the default sound', async () => {
    const m = await alertTo('1.3.0');
    expect(m.android.notification.channel_id).toBe('alerts');
    expect(m.apns.payload.aps.sound).toBe('default');
  });
});
