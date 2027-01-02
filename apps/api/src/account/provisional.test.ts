import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SessionService } from '../auth/session.service';
import {
  createHarness,
  provisionalSession,
  resetState,
  setSetting,
  type Harness,
} from '../test/harness';

/**
 * Pay first (design 2026-12-20, §5.1, §5.3, §5.4, §6.4): the kill switch `signup.pay_first`, the provisional
 * account a store purchase starts from, the `secure` state the app gates on, and the abuse limits around both.
 */
let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.close());
beforeEach(async () => {
  await resetState(h);
  await sql`TRUNCATE funnel_counts`.execute(h.db);
});

const create = (
  payload: object = { platform: 'android', locale: 'en' },
  remoteAddress = '198.51.100.20',
) => h.app.inject({ method: 'POST', url: '/v1/account/provisional', payload, remoteAddress });

const userCount = async () =>
  Number(
    (
      await h.db
        .selectFrom('users')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .executeTakeFirstOrThrow()
    ).n,
  );

const profileOf = async (authorization: string) => {
  const res = await h.app.inject({
    method: 'GET',
    url: '/v1/me/profile',
    headers: { authorization },
  });
  expect(res.statusCode).toBe(200);
  return res.json();
};

async function verifiedSession(email: string) {
  const user = await h.db
    .insertInto('users')
    .values({ email, email_verified_at: new Date() })
    .returning('id')
    .executeTakeFirstOrThrow();
  const s = await h.app.get(SessionService).create(user.id, 'ParkShield App (iOS)');
  return { userId: user.id, authorization: `Bearer ${s.token}` };
}

describe('pay first: sign-up mode and provisional accounts', () => {
  it('reports the switch, off by default', async () => {
    const off = await h.app.inject({ method: 'GET', url: '/v1/app/signup-mode' });
    expect(off.statusCode).toBe(200);
    expect(off.json()).toEqual({
      payFirst: false,
      couponsEnabled: false,
      monthlyEnabled: false,
      trialEnabled: false,
    });
    await setSetting(h, 'signup.pay_first', true);
    const on = await h.app.inject({ method: 'GET', url: '/v1/app/signup-mode' });
    expect(on.json()).toMatchObject({ payFirst: true, couponsEnabled: false });
    // Plan decision 5: the coupon field has no session to read /v1/app/config with.
    await setSetting(h, 'promo.store_enabled', true);
    const coupons = await h.app.inject({ method: 'GET', url: '/v1/app/signup-mode' });
    expect(coupons.json()).toMatchObject({ payFirst: true, couponsEnabled: true });
    // The welcome slides name the free trial before anyone has a session (2027-01-02).
    await setSetting(h, 'plans.monthly_enabled', true);
    await setSetting(h, 'trial.enabled', true);
    const trial = await h.app.inject({ method: 'GET', url: '/v1/app/signup-mode' });
    expect(trial.json()).toMatchObject({ monthlyEnabled: true, trialEnabled: true });
  });

  it('creates nothing while the switch is off', async () => {
    const before = await userCount();
    // The switch answers before any limit: refused calls never use up the network's quota.
    await setSetting(h, 'ratelimit.account_provisional.ip', { max: 1, windowSeconds: 3600 });
    for (let i = 0; i < 3; i++) {
      const res = await create();
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ error: 'pay_first_off' });
    }
    expect(await userCount()).toBe(before);
    await setSetting(h, 'signup.pay_first', true);
    expect((await create()).statusCode).toBe(200);
  });

  it('creates a provisional account with a working session', async () => {
    await setSetting(h, 'signup.pay_first', true);
    const res = await create({ platform: 'android', locale: 'en' });
    expect(res.statusCode).toBe(200);
    const body = res.json<{ token: string; expiresAt: string; userId: string }>();
    expect(Object.keys(body).sort()).toEqual(['expiresAt', 'token', 'userId']);
    expect(body.token).toMatch(/^[A-Za-z0-9_-]{20,100}$/);
    expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now());

    const row = await h.db
      .selectFrom('users')
      .select(['email', 'provisional_at', 'preferred_lang', 'customer_no', 'kind', 'status'])
      .where('id', '=', body.userId)
      .executeTakeFirstOrThrow();
    expect(row.email).toBeNull();
    expect(row.provisional_at).toBeInstanceOf(Date);
    expect(row).toMatchObject({ preferred_lang: 'en', kind: 'customer', status: 'active' });
    expect(row.customer_no).toMatch(/^PS-\d{4}-\d{6}$/);

    const me = await h.app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { authorization: `Bearer ${body.token}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ id: body.userId, email: null, provisional: true });

    const session = await h.db
      .selectFrom('sessions')
      .select('user_agent')
      .where('user_id', '=', body.userId)
      .executeTakeFirstOrThrow();
    expect(session.user_agent).toBe('ParkShield App (Android)');

    const ios = await create({ platform: 'ios', locale: 'de' });
    const iosSession = await h.db
      .selectFrom('sessions')
      .innerJoin('users', 'users.id', 'sessions.user_id')
      .select(['sessions.user_agent', 'users.preferred_lang'])
      .where('sessions.user_id', '=', ios.json().userId)
      .executeTakeFirstOrThrow();
    expect(iosSession).toEqual({ user_agent: 'ParkShield App (iOS)', preferred_lang: 'de' });
  });

  it('refuses a body without a known platform or locale and creates nothing', async () => {
    await setSetting(h, 'signup.pay_first', true);
    const before = await userCount();
    for (const bad of [
      {},
      { platform: 'web', locale: 'de' },
      { platform: 'ios', locale: 'fr' },
      { locale: 'de' },
    ]) {
      expect((await create(bad)).statusCode, JSON.stringify(bad)).toBe(400);
    }
    expect(await userCount()).toBe(before);
  });

  it('limits per network and globally', async () => {
    await setSetting(h, 'signup.pay_first', true);
    for (let i = 0; i < 10; i++) expect((await create()).statusCode).toBe(200);
    const eleventh = await create();
    expect(eleventh.statusCode).toBe(429);
    expect(eleventh.json()).toMatchObject({
      error: 'rate_limited',
      limit: 'account_provisional.ip',
    });

    await h.valkey.flushdb();
    await setSetting(h, 'ratelimit.account_provisional.global', { max: 2, windowSeconds: 3600 });
    const before = await userCount();
    expect((await create(undefined, '203.0.113.31')).statusCode).toBe(200);
    expect((await create(undefined, '192.0.2.32')).statusCode).toBe(200);
    const third = await create(undefined, '198.18.0.33');
    expect(third.statusCode).toBe(429);
    expect(third.json()).toMatchObject({
      error: 'rate_limited',
      limit: 'account_provisional.global',
    });
    expect(await userCount()).toBe(before + 2);
  });

  it('the profile says provisional and secure', async () => {
    const p = await provisionalSession(h);
    expect(await profileOf(p.authorization)).toMatchObject({
      provisional: true,
      email: null,
      secure: 'none',
      newAccount: true,
    });

    // Any contract row counts, even an ended one: a payment happened, so the confirmation is owed.
    await h.db
      .insertInto('subscriptions')
      .values({ user_id: p.userId, plan: 'standard', status: 'expired', provider: 'app_store' })
      .execute();
    expect(await profileOf(p.authorization)).toMatchObject({
      provisional: true,
      email: null,
      secure: 'required',
      newAccount: false,
    });

    const a = await verifiedSession('owner-a@example.de');
    expect(await profileOf(a.authorization)).toMatchObject({
      provisional: false,
      email: 'owner-a@example.de',
      secure: 'none',
    });

    // E3: A joined a provisional purchase whose store transfer is not done yet.
    const merged = await provisionalSession(h);
    await h.db
      .updateTable('users')
      .set({ merged_into: a.userId })
      .where('id', '=', merged.userId)
      .execute();
    expect((await profileOf(a.authorization)).secure).toBe('none');
    await h.db
      .insertInto('subscriptions')
      .values({
        user_id: merged.userId,
        plan: 'standard',
        status: 'active',
        provider: 'play_store',
      })
      .execute();
    expect(await profileOf(a.authorization)).toMatchObject({
      provisional: false,
      secure: 'move_purchase',
    });

    // Another verified account is not affected by A's merge.
    const b = await verifiedSession('owner-b@example.de');
    expect((await profileOf(b.authorization)).secure).toBe('none');
  });

  it('move_purchase only while the merged contract can still be re-owned (live or paused; final review F6)', async () => {
    const a = await verifiedSession('owner-move@example.de');
    const merged = await provisionalSession(h);
    await h.db
      .updateTable('users')
      .set({ merged_into: a.userId })
      .where('id', '=', merged.userId)
      .execute();
    const row = await h.db
      .insertInto('subscriptions')
      .values({
        user_id: merged.userId,
        plan: 'standard',
        status: 'active',
        provider: 'app_store',
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const set = (values: {
      status: 'active' | 'past_due' | 'expired' | 'withdrawn' | 'incomplete';
      paused_until?: Date | null;
      refunded_at?: Date | null;
    }) => h.db.updateTable('subscriptions').set(values).where('id', '=', row.id).execute();
    const secure = async () => (await profileOf(a.authorization)).secure;

    expect(await secure()).toBe('move_purchase');
    await set({ status: 'past_due' });
    expect(await secure()).toBe('move_purchase');
    // A Google Play pause: re-owned when it resumes, so the banner stays.
    await set({ status: 'expired', paused_until: new Date(Date.now() + 7 * 86_400_000) });
    expect(await secure()).toBe('move_purchase');
    // Ended, refunded or withdrawn: never re-owned, so no banner on every start.
    await set({ status: 'expired', paused_until: null });
    expect(await secure()).toBe('none');
    await set({ status: 'expired', paused_until: new Date(Date.now() - 86_400_000) });
    expect(await secure()).toBe('none');
    await set({
      status: 'expired',
      paused_until: new Date(Date.now() + 86_400_000),
      refunded_at: new Date(),
    });
    expect(await secure()).toBe('none');
    await set({ status: 'withdrawn', paused_until: null, refunded_at: null });
    expect(await secure()).toBe('none');
  });

  it('a provisional coupon check also counts per network', async () => {
    await setSetting(h, 'promo.store_enabled', true);
    await setSetting(h, 'ratelimit.promo.public_ip', { max: 2, windowSeconds: 3600 });
    const check = (authorization: string) =>
      h.app.inject({
        method: 'POST',
        url: '/v1/billing/promo/check',
        headers: { authorization },
        payload: { code: 'NOPE2026', platform: 'ios' },
        remoteAddress: '198.51.100.40',
      });
    for (let i = 0; i < 2; i++) {
      const p = await provisionalSession(h);
      expect((await check(p.authorization)).statusCode).not.toBe(429);
    }
    const third = await check((await provisionalSession(h)).authorization);
    expect(third.statusCode).toBe(429);
    expect(third.json()).toMatchObject({ error: 'rate_limited', limit: 'promo.public_ip' });

    // Verified accounts keep today's limits: the per-network count is for provisional sessions only.
    const a = await verifiedSession('coupon@example.de');
    const verified = await check(a.authorization);
    expect(verified.statusCode).not.toBe(429);
  });

  it('accepts the new funnel steps', async () => {
    const steps = [
      'paywall_signin_tap',
      'secure_view',
      'secure_code_sent',
      'secure_done',
      'secure_existing',
      'restore_tap',
    ];
    for (const step of steps) {
      const res = await h.app.inject({
        method: 'POST',
        url: '/v1/app/funnel',
        payload: { step, platform: 'ios', appVersion: '1.7.0' },
      });
      expect(res.statusCode, step).toBe(204);
    }
    const rows = await h.db
      .selectFrom('funnel_counts')
      .select(['step', 'count'])
      .orderBy('step')
      .execute();
    expect(rows).toEqual([...steps].sort().map((step) => ({ step, count: 1 })));
  });
});
