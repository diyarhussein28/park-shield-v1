import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEMO_CODE, DEMO_VEHICLE_ID } from '@parkshield/shared';
import { DEV_CAPTCHA_SOLUTION } from '../providers/captcha';
import { APP_PUSH, type AppPushSender } from '../providers/ports';
import { DemoService } from './demo.service';
import {
  appPushes,
  appSignIn,
  createHarness,
  resetState,
  setSetting,
  type Harness,
} from '../test/harness';

/**
 * The read-only demo (design 2026-12-18): a visitor without an account sends a real alert from the real
 * scanner page to his own phone. Demo sessions and demo alerts live in Valkey for one hour; nothing is
 * written to the alert tables.
 */
let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.close());
beforeEach(async () => {
  await resetState(h);
});

const PUSH_TOKEN = 'fcm-demo-token-' + 'x'.repeat(60);

const startSession = (ip = '203.0.113.7', token = PUSH_TOKEN) =>
  h.app.inject({
    method: 'POST',
    url: '/v1/app/demo/session',
    remoteAddress: ip,
    payload: { pushToken: token, platform: 'ios', appVersion: '1.5.0', lang: 'de' },
  });

const session = async () => {
  const res = await startSession();
  expect(res.statusCode).toBe(201);
  return res.json() as { sessionId: string; scanUrl: string; expiresAt: string };
};

const send = (demoSession: string | undefined, type = 'blocking', ip = '198.51.100.9') =>
  h.app.inject({
    method: 'POST',
    url: `/v1/scan/${DEMO_CODE}/alerts`,
    remoteAddress: ip,
    payload: { captcha: DEV_CAPTCHA_SOLUTION, lang: 'de', type, demoSession },
  });

const owner = (sessionId: string, method: 'GET' | 'POST', url: string, payload?: object) =>
  h.app.inject({ method, url, headers: { 'x-demo-session': sessionId }, payload });

describe('demo sessions', () => {
  it('creates a session and answers the scan url with the session in the fragment', async () => {
    const s = await session();
    expect(s.scanUrl).toBe(`${h.env.SCANNER_BASE_URL}/s/${DEMO_CODE}#d=${s.sessionId}`);
    const ttl = new Date(s.expiresAt).getTime() - Date.now();
    expect(ttl).toBeGreaterThan(3590_000);
    expect(ttl).toBeLessThanOrEqual(3600_000);
    const keys = await h.valkey.keys('demo:*');
    expect(keys.length).toBe(1);
    const raw = await h.valkey.getBuffer(keys[0]!);
    expect(raw!.toString('latin1')).not.toContain(PUSH_TOKEN);
    expect(raw!.toString('latin1')).not.toContain(s.sessionId);
    expect(await h.valkey.ttl(keys[0]!)).toBeGreaterThan(3590);
  });

  it('rejects a missing or odd push token', async () => {
    for (const token of ['', 'x', 'a b c'.repeat(100)]) {
      expect((await startSession('203.0.113.7', token)).statusCode).toBe(400);
    }
  });

  it('limits sessions per network', async () => {
    for (let i = 0; i < 10; i++) expect((await startSession('203.0.113.50')).statusCode).toBe(201);
    expect((await startSession('203.0.113.50')).statusCode).toBe(429);
  });

  it('says whether the demo is on (public), and the kill switch stops new sessions', async () => {
    expect((await h.app.inject({ url: '/v1/app/demo/status' })).json()).toEqual({ enabled: true });
    await setSetting(h, 'demo.enabled', false);
    expect((await h.app.inject({ url: '/v1/app/demo/status' })).json()).toEqual({ enabled: false });
    const res = await startSession();
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: 'demo_off' });
  });
});

describe('the demo scanner page', () => {
  it('shows the demo car with the normal problem buttons', async () => {
    const res = await h.app.inject({ url: `/v1/scan/${DEMO_CODE}` });
    expect(res.statusCode).toBe(200);
    const d = res.json() as Record<string, unknown> & { alertTypes: { code: string }[] };
    expect(d.demo).toBe(true);
    expect(d.demoOff).toBe(false);
    expect(d.testMode).toBe(false);
    expect(d.nickname).toBe('Mein Auto');
    expect(d.alertTypes.map((t) => t.code)).toContain('blocking');
    // lower case and dashes resolve too, like real codes
    expect((await h.app.inject({ url: '/v1/scan/demo' })).statusCode).toBe(200);
  });

  it('sending pushes the real alert text to the session phone and writes no alert', async () => {
    const s = await session();
    const res = await send(s.sessionId);
    expect(res.statusCode).toBe(201);
    const created = res.json() as { result: string; alertId: string; statusToken: string };
    expect(created.result).toBe('sent');
    const [push] = await appPushes(h);
    expect(push!.body.message.token).toBe(PUSH_TOKEN);
    expect(push!.body.message.notification).toEqual({
      title: 'ParkShield',
      body: 'Neue Warnung zu Ihrem Fahrzeug. Tippen Sie für Details.',
    });
    expect(push!.body.message.data).toEqual({ kind: 'demo', demoAlertId: created.alertId });
    expect(JSON.stringify(push!.body.message.apns.payload.aps)).not.toContain('badge');
    const count = await h.db
      .selectFrom('alerts')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .executeTakeFirstOrThrow();
    expect(Number(count.n)).toBe(0);
  });

  it('without a valid session the demo page cannot send', async () => {
    for (const id of [undefined, 'made-up-session-id-' + 'y'.repeat(30)]) {
      const res = await send(id);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ error: 'demo_no_session' });
    }
    expect(await appPushes(h)).toEqual([]);
  });

  it('when the push cannot be delivered it says so and keeps no alert', async () => {
    const res0 = await startSession('203.0.113.9', 'invalid-token-' + 'z'.repeat(40));
    const s = res0.json() as { sessionId: string };
    const res = await send(s.sessionId);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: 'demo_push_failed' });
    const list = (await owner(s.sessionId, 'GET', '/v1/app/demo/alerts')).json() as {
      alerts: unknown[];
    };
    expect(list.alerts).toEqual([]);
  });

  it('a push that fails for a network reason is tried once more (2026-12-20: one connect timeout)', async () => {
    const push = h.app.get<AppPushSender>(APP_PUSH);
    const spy = vi.spyOn(push, 'send').mockRejectedValueOnce(new Error('connect timeout'));
    try {
      const s = await session();
      const res = await send(s.sessionId);
      expect(res.statusCode).toBe(201);
      expect(spy).toHaveBeenCalledTimes(2);
      expect(await appPushes(h)).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('a push to a token the phone no longer has is not tried again', async () => {
    const push = h.app.get<AppPushSender>(APP_PUSH);
    const spy = vi.spyOn(push, 'send');
    try {
      const res0 = await startSession('203.0.113.10', 'invalid-token-' + 'q'.repeat(40));
      const res = await send((res0.json() as { sessionId: string }).sessionId);
      expect(res.statusCode).toBe(409);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it('a Valkey outage never breaks the status of a real alert', async () => {
    const spy = vi
      .spyOn(h.app.get(DemoService), 'status')
      .mockRejectedValue(new Error('valkey down'));
    const res = await h.app.inject({
      url: '/v1/alerts/3f1e6a3c-1b2d-4c5e-8f90-1a2b3c4d5e6f/status',
      headers: { 'x-status-token': 'x'.repeat(30) },
    });
    spy.mockRestore();
    expect(res.statusCode).toBe(404);
  });

  it('limits demo alerts per session', async () => {
    const s = await session();
    for (let i = 0; i < 5; i++) expect((await send(s.sessionId)).statusCode).toBe(201);
    expect((await send(s.sessionId)).statusCode).toBe(429);
  });
});

describe('the owner side of a demo alert', () => {
  it('lists and shows only the session own demo alerts, and the reply reaches the scanner status', async () => {
    const s = await session();
    const created = (await send(s.sessionId, 'lights_on')).json() as {
      alertId: string;
      statusToken: string;
    };

    const list = (await owner(s.sessionId, 'GET', '/v1/app/demo/alerts')).json() as {
      alerts: { id: string; isTest: boolean; vehicle: { id: string } }[];
      unseenCount: number;
    };
    expect(list.alerts.map((a) => a.id)).toEqual([created.alertId]);
    expect(list.alerts[0]!.isTest).toBe(false);
    expect(list.alerts[0]!.vehicle.id).toBe(DEMO_VEHICLE_ID);
    expect(list.unseenCount).toBe(1);

    const detail = await owner(s.sessionId, 'GET', `/v1/app/demo/alerts/${created.alertId}`);
    expect(detail.statusCode).toBe(200);
    expect(detail.json()).toMatchObject({
      id: created.alertId,
      type: { code: 'lights_on' },
      isTest: false,
      reply: null,
      chat: null,
    });

    const seen = await owner(s.sessionId, 'POST', `/v1/app/demo/alerts/${created.alertId}/seen`);
    expect(seen.json()).toMatchObject({ unseenCount: 0 });

    const status = () =>
      h.app.inject({
        url: `/v1/alerts/${created.alertId}/status`,
        headers: { 'x-status-token': created.statusToken },
      });
    expect((await status()).json()).toMatchObject({ ownerReply: null, isTest: false });

    const ack = await owner(s.sessionId, 'POST', `/v1/app/demo/alerts/${created.alertId}/ack`, {
      reply: 'coming',
    });
    expect(ack.statusCode).toBe(200);
    expect(ack.json()).toEqual({ reply: 'coming', escalating: false });
    expect((await status()).json()).toMatchObject({
      status: 'acknowledged',
      ownerReply: 'coming',
      acknowledgedBy: 'owner',
    });
    // a second answer is refused like a real one
    expect(
      (
        await owner(s.sessionId, 'POST', `/v1/app/demo/alerts/${created.alertId}/ack`, {
          reply: 'not_nearby',
        })
      ).statusCode,
    ).toBe(409);
  });

  it('another session, a wrong status token and the real routes never see a demo alert', async () => {
    const a = await session();
    const b = (await startSession('203.0.113.8', PUSH_TOKEN + 'b')).json() as { sessionId: string };
    const created = (await send(a.sessionId)).json() as { alertId: string };
    expect(
      (await owner(b.sessionId, 'GET', `/v1/app/demo/alerts/${created.alertId}`)).statusCode,
    ).toBe(404);
    expect(
      (await owner(b.sessionId, 'POST', `/v1/app/demo/alerts/${created.alertId}/ack`, {}))
        .statusCode,
    ).toBe(404);
    expect(
      ((await owner(b.sessionId, 'GET', '/v1/app/demo/alerts')).json() as { alerts: [] }).alerts,
    ).toEqual([]);
    expect((await owner('nope', 'GET', '/v1/app/demo/alerts')).statusCode).toBe(404);
    const wrong = await h.app.inject({
      url: `/v1/alerts/${created.alertId}/status`,
      headers: { 'x-status-token': 'wrong' },
    });
    expect(wrong.statusCode).toBe(404);
    const auth = await appSignIn(h, 'owner@example.com');
    const real = await h.app.inject({
      url: `/v1/app/alerts/${created.alertId}`,
      headers: auth,
    });
    expect(real.statusCode).toBe(404);
  });
});

describe('the demo sticker', () => {
  it('is the real decal design with the demo code, public and cacheable', async () => {
    const res = await h.app.inject({ url: '/v1/demo/decal.svg' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('image/svg+xml');
    expect(res.headers['cache-control']).toContain('public');
    expect(res.body).toContain('<svg');
    expect(res.body).toContain(`/s/${DEMO_CODE}`);
  });
});
