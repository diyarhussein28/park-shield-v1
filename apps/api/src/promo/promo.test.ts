import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sha256, type FieldCrypto } from '../core/crypto';
import { CRYPTO, LOGGER } from '../core/tokens';
import { APP_STORE_CODES, STORE_BILLING, type StoreSubscriber } from '../providers/ports';
import type { FakeAppStoreCodes } from '../providers/app-store-connect';
import {
  appSignIn,
  createHarness,
  mailbox,
  resetState,
  setSetting,
  type Harness,
} from '../test/harness';
import { loadEnv } from '../config/env';
import { createLogger } from '../core/logger';
import type { FakeStore } from '../providers/revenuecat';
import {
  DEV_WEBHOOK_AUTH,
  purchaseOf,
  STORE_SYNC_TOPIC,
  StoreSyncService,
  type RcEvent,
  type SyncHint,
} from '../billing/store-sync.service';
import { OutboxService, type OutboxHandler } from '../worker/outbox.service';
import { AppleCodesService } from './apple-codes.service';
import {
  PROMO_MATCH_TOPIC,
  PROMO_REFUND_TOPIC,
  PromoMatchService,
  type PromoMatchPayload,
} from './promo-match.service';

let h: Harness;
let apple: AppleCodesService;
let fake: FakeAppStoreCodes;

beforeAll(async () => {
  h = await createHarness();
  apple = h.app.get(AppleCodesService);
  fake = h.app.get<FakeAppStoreCodes>(APP_STORE_CODES);
});
afterAll(() => h.close());

/** Same rows as the seed of 20261218000000_store_coupons.sql (the harness reset empties promo_tiers). */
async function seedTiers(only?: { term: string; pct: number }[]) {
  const all = [
    ['year', 25, 'subscription', 'Coupon 25 Annual', 1499, 1999, 'coupon-25', 'ps-coupon-25', null],
    [
      'lifetime',
      25,
      'iap',
      'Coupon 25 Lifetime',
      2249,
      null,
      null,
      null,
      'parkshield_lifetime_c25',
    ],
  ] as const;
  for (const [term, pct, type, name, price, renewal, offer, tag, product] of all) {
    if (only && !only.some((o) => o.term === term && o.pct === pct)) continue;
    await h.db
      .insertInto('promo_tiers')
      .values({
        term,
        pct,
        enabled: true,
        apple_offer_type: type,
        apple_offer_name: name,
        price_cents: price,
        renewal_cents: renewal,
        play_offer_id: offer,
        play_option_tag: tag,
        play_product_id: product,
      })
      .execute();
  }
}

/** n iOS redemptions of a tier (each needs its own expired subscription row). */
async function redemptions(n: number, term: string, pct: number) {
  const u = await h.db
    .insertInto('users')
    .values({ email: `r${Math.random().toString(36).slice(2)}@example.test` })
    .returning('id')
    .executeTakeFirstOrThrow();
  await sql`
    WITH s AS (
      INSERT INTO subscriptions (user_id, plan, status)
      SELECT ${u.id}, 'standard', 'expired' FROM generate_series(1, ${n}::int)
      RETURNING id)
    INSERT INTO promo_redemptions
      (subscription_id, platform, term, tier_pct, match, provider, store_transaction_id)
    SELECT id, 'ios', ${term}, ${pct}, 'unattributed', 'app_store', 't-' || id FROM s`.execute(
    h.db,
  );
}

beforeEach(async () => {
  await resetState(h);
  await setSetting(h, 'promo.store_enabled', true);
  await seedTiers();
});

const codes = () =>
  h.db.selectFrom('promo_store_codes').selectAll().orderBy('created_at').execute();

describe('apple codes', () => {
  it('sweep creates one code per enabled tier', async () => {
    await apple.sweep();
    const rows = await codes();
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.number_of_codes === 1000)).toBe(true);
    expect(rows[0]!.quarter).toMatch(/^\d{4}-Q[1-4]$/);
    expect(fake.codes().filter((c) => c.active)).toHaveLength(2);
    expect(await apple.currentCode('year', 25)).toMatch(/^PSA25[0-9A-Z]{10}$/);
    expect(await apple.currentCode('lifetime', 25)).toMatch(/^PSL25/);
  });

  it('sweep is idempotent', async () => {
    await apple.sweep();
    await apple.sweep();
    expect(await codes()).toHaveLength(2);
  });

  it('tops up at 80 %', async () => {
    await apple.sweep();
    const first = await apple.currentCode('year', 25);
    await redemptions(800, 'year', 25);
    await apple.sweep();
    const year = (await codes()).filter((r) => r.term === 'year');
    expect(year).toHaveLength(2);
    expect(await apple.currentCode('year', 25)).not.toBe(first);
  });

  it('respects the quarterly quota', async () => {
    await h.db.deleteFrom('promo_tiers').where('term', '=', 'lifetime').execute();
    await setSetting(h, 'promo.apple_quota_per_quarter', 1500);
    await apple.sweep();
    await redemptions(800, 'year', 25);
    await apple.sweep();
    const year = await codes();
    expect(year.map((r) => r.number_of_codes)).toEqual([1000, 500]);

    // 1200 quota with 1000 used: 200 left, no batch fits.
    await h.db.deleteFrom('promo_store_codes').execute();
    await setSetting(h, 'promo.apple_quota_per_quarter', 1200);
    await apple.sweep();
    await redemptions(800, 'year', 25);
    const warn = vi.spyOn(h.app.get(LOGGER), 'warn');
    await apple.sweep();
    expect(await codes()).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith({ term: 'year', pct: 25 }, 'promo apple quota exhausted');
  });

  it('does nothing when switched off', async () => {
    await setSetting(h, 'promo.store_enabled', false);
    await apple.sweep();
    expect(await codes()).toHaveLength(0);
    expect(fake.codes().filter((c) => c.active).length).toBe(fake.codes().length);
  });

  it('replace deactivates the old code at Apple and creates a new one', async () => {
    await apple.sweep();
    const old = (await codes()).find((r) => r.term === 'year')!;
    const staff = await h.db
      .insertInto('users')
      .values({ email: 'staff@example.test', kind: 'staff' })
      .returning('id')
      .executeTakeFirstOrThrow();
    await apple.replace('year', 25, staff.id);
    const year = (await codes()).filter((r) => r.term === 'year');
    expect(year).toHaveLength(2);
    const was = year.find((r) => r.id === old.id)!;
    expect(was.active).toBe(false);
    expect(was.replaced_at).not.toBeNull();
    expect(fake.codes().find((c) => c.id === old.apple_code_id)!.active).toBe(false);
    expect(await apple.currentCode('year', 25)).not.toBeNull();
    const audit = await h.db
      .selectFrom('audit_logs')
      .select('meta')
      .where('action', '=', 'promo.apple_code_replace')
      .where('actor_id', '=', staff.id)
      .execute();
    expect(audit).toHaveLength(1);
  });

  it('stores the plain code only encrypted and hashed', async () => {
    await apple.sweep();
    const plain = (await apple.currentCode('year', 25))!;
    const row = (await codes()).find((r) => r.term === 'year')!;
    expect(row.code_enc.includes(Buffer.from(plain))).toBe(false);
    expect(h.app.get<FieldCrypto>(CRYPTO).decrypt(row.code_enc)).toBe(plain);
    expect(Buffer.compare(row.code_hash, sha256(plain))).toBe(0);
  });

  it('a manual sandbox code wins and is used once', async () => {
    const crypto = h.app.get<FieldCrypto>(CRYPTO);
    await h.db
      .insertInto('promo_store_codes')
      .values({
        term: 'year',
        pct: 25,
        apple_code_id: 'manual:1',
        code_enc: crypto.encrypt('SANDBOX25'),
        code_hash: sha256('SANDBOX25'),
        number_of_codes: 1,
        quarter: '2026-Q4',
        expires_at: new Date(Date.now() + 30 * 86_400_000),
      })
      .execute();
    expect(await apple.currentCode('year', 25)).toBe('SANDBOX25');
    await apple.sweep();
    expect((await codes()).filter((r) => r.term === 'year')).toHaveLength(1);
    await redemptions(1, 'year', 25);
    await apple.sweep();
    const manual = (await codes()).find((r) => r.apple_code_id === 'manual:1')!;
    expect(manual.active).toBe(false);
    // The same sweep that retires it hands the tier back to the automation.
    expect(await apple.currentCode('year', 25)).toMatch(/^PSA25/);
  });

  it('status reports the tier panel numbers', async () => {
    await apple.sweep();
    const s = (await apple.status()).find((t) => t.term === 'year' && t.pct === 25)!;
    expect(s).toMatchObject({ enabled: true, activeCodes: 1, numberOfCodes: 1000, used: 0 });
    expect(s.quarterUsed).toBe(2000);
  });
});

// ---------------------------------------------------------------------------------------------- check
interface CouponSeed {
  code?: string;
  pct?: number;
  terms?: string[];
  max?: number;
  active?: boolean;
  from?: Date | null;
  until?: Date | null;
  newOnly?: boolean;
  channel?: 'store' | 'stripe';
}

async function coupon(o: CouponSeed = {}) {
  return h.db
    .insertInto('promo_codes')
    .values({
      code: o.code ?? 'ALEX25',
      kind: 'percent_off',
      value: o.pct ?? 25,
      channel: o.channel ?? 'store',
      tier_pct: o.pct ?? 25,
      terms: o.terms ?? ['year', 'lifetime'],
      max_redemptions: o.max ?? 100,
      is_active: o.active ?? true,
      valid_from: o.from ?? null,
      valid_until: o.until ?? null,
      new_customers_only: o.newOnly ?? false,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
}

let n = 0;
async function user() {
  const email = `c${++n}-${Math.random().toString(36).slice(2)}@example.test`;
  const auth = await appSignIn(h, email);
  const u = await h.db
    .selectFrom('users')
    .select('id')
    .where('email', '=', email)
    .executeTakeFirstOrThrow();
  return { id: u.id, headers: auth };
}

const check = (u: { headers: { authorization: string } }, code = 'ALEX25', platform = 'android') =>
  h.app.inject({
    method: 'POST',
    url: '/v1/billing/promo/check',
    headers: u.headers,
    payload: { code, platform },
  });

const reservations = (userId?: string) => {
  let q = h.db.selectFrom('promo_reservations').selectAll().orderBy('term');
  if (userId) q = q.where('user_id', '=', userId);
  return q.execute();
};

describe('check', () => {
  it('app config reports couponsEnabled from the kill switch', async () => {
    const u = await user();
    const get = () => h.app.inject({ method: 'GET', url: '/v1/app/config', headers: u.headers });
    expect((await get()).json().couponsEnabled).toBe(true);
    await setSetting(h, 'promo.store_enabled', false);
    expect((await get()).json().couponsEnabled).toBe(false);
  });

  it('returns the Android offer for a valid coupon', async () => {
    await coupon();
    const u = await user();
    const r = await check(u, ' alex 25 ');
    expect(r.statusCode).toBe(200);
    const b = r.json();
    expect(b.code).toBe('ALEX25');
    expect(b.pct).toBe(25);
    expect(new Date(b.reservedUntil).getTime()).toBeGreaterThan(Date.now() + 25 * 60_000);
    expect(b.offers).toEqual([
      {
        term: 'year',
        priceCents: 1499,
        renewalCents: 1999,
        platform: 'android',
        android: { kind: 'option', tag: 'ps-coupon-25' },
      },
      {
        term: 'lifetime',
        priceCents: 2249,
        renewalCents: null,
        platform: 'android',
        android: { kind: 'product', productId: 'parkshield_lifetime_c25' },
      },
    ]);
    const rows = await reservations(u.id);
    expect(rows.map((x) => [x.term, x.status, x.platform])).toEqual([
      ['lifetime', 'reserved', 'android'],
      ['year', 'reserved', 'android'],
    ]);
  });

  it('returns the Apple code on iOS', async () => {
    await coupon();
    await apple.sweep();
    const u = await user();
    const r = await check(u, 'ALEX25', 'ios');
    expect(r.statusCode).toBe(200);
    const year = r.json().offers.find((o: { term: string }) => o.term === 'year');
    expect(year.ios.appleCode).toBe(await apple.currentCode('year', 25));
    expect(year.platform).toBe('ios');
  });

  it('answers every error', async () => {
    await setSetting(h, 'ratelimit.promo.check_user', { max: 100, windowSeconds: 3600 });
    const u = await user();
    const err = async (code = 'ALEX25', platform = 'android') => {
      const r = await check(u, code, platform);
      expect(r.statusCode).toBe(409);
      return r.json().error;
    };
    expect(await err('NOPE')).toBe('promo_invalid');
    await coupon({ code: 'OLDSTRIPE', channel: 'stripe' });
    expect(await err('OLDSTRIPE')).toBe('promo_invalid');
    await coupon({ code: 'OFF', active: false });
    expect(await err('OFF')).toBe('promo_inactive');
    await coupon({ code: 'SOON', from: new Date(Date.now() + 86_400_000) });
    expect(await err('SOON')).toBe('promo_not_yet_valid');
    await coupon({ code: 'GONE', until: new Date(Date.now() - 1000) });
    expect(await err('GONE')).toBe('promo_expired');
    await coupon({ code: 'USED' });
    const used = await h.db
      .selectFrom('promo_codes')
      .select('id')
      .where('code', '=', 'USED')
      .executeTakeFirstOrThrow();
    const sub = await h.db
      .insertInto('subscriptions')
      .values({ user_id: u.id, plan: 'standard', status: 'expired', provider: 'app_store' })
      .returning('id')
      .executeTakeFirstOrThrow();
    await h.db
      .insertInto('promo_redemptions')
      .values({
        promo_code_id: used.id,
        subscription_id: sub.id,
        user_id: u.id,
        match: 'reservation',
        provider: 'app_store',
        store_transaction_id: 'used-1',
      })
      .execute();
    expect(await err('USED')).toBe('promo_used');
    await coupon({ code: 'NEWONLY', newOnly: true });
    expect(await err('NEWONLY')).toBe('promo_not_new_customer');
    await coupon({ code: 'FULL', max: 1 });
    const other = await user();
    expect((await check(other, 'FULL')).statusCode).toBe(200);
    expect(await err('FULL')).toBe('promo_exhausted');
    // no Apple code was created yet: iOS has nothing to offer
    expect(await err('ALEX25', 'ios')).toBe('promo_invalid');
    await coupon();
    expect(await err('ALEX25', 'ios')).toBe('promo_unavailable');
    await setSetting(h, 'promo.store_enabled', false);
    expect(await err('ALEX25')).toBe('promo_unavailable');
  });

  it('refuses a customer with a live subscription', async () => {
    await coupon();
    const u = await user();
    await h.db
      .insertInto('subscriptions')
      .values({ user_id: u.id, plan: 'standard', status: 'active', provider: 'app_store' })
      .execute();
    const r = await check(u);
    expect(r.statusCode).toBe(409);
    expect(r.json().error).toBe('already_subscribed');
  });

  it('the last slot goes to one user only', async () => {
    await coupon({ max: 1 });
    const [a, b] = [await user(), await user()];
    const res = await Promise.all([check(a), check(b)]);
    expect(res.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    expect(res.find((r) => r.statusCode === 409)!.json().error).toBe('promo_exhausted');
  });

  it('parallel iOS checks beyond the pool size never exhaust the database pool', async () => {
    // Review C1: the Apple code was read on a second pool connection while the coupon row was locked;
    // more parallel checks than pool connections (10) froze every request of the process.
    await setSetting(h, 'ratelimit.promo.check_user', { max: 100, windowSeconds: 3600 });
    await coupon();
    await apple.sweep();
    const users = [];
    for (let i = 0; i < 14; i++) users.push(await user());
    const res = await Promise.all(users.map((u) => check(u, 'ALEX25', 'ios')));
    expect(res.map((r) => r.statusCode)).toEqual(users.map(() => 200));
    expect(res.every((r) => r.json().offers.length === 2)).toBe(true);
    // The pool is free again: a plain request still answers.
    expect((await check(users[0]!, 'ALEX25', 'ios')).statusCode).toBe(200);
  }, 30_000);

  it('retention deletes reservations after 90 days', async () => {
    await coupon();
    const [a, b] = [await user(), await user()];
    await check(a);
    await check(b);
    await sql`UPDATE promo_reservations SET created_at = now() - interval '91 days'
      WHERE user_id = ${a.id}`.execute(h.db);
    await sql`SELECT run_retention()`.execute(h.db);
    expect(await reservations(a.id)).toHaveLength(0);
    expect(await reservations(b.id)).toHaveLength(2);
  });

  it('re-checking the same coupon keeps one reservation and does not count itself', async () => {
    await coupon({ max: 1 });
    const u = await user();
    const first = await check(u);
    expect(first.body).toContain('ALEX25');
    expect((await check(u)).statusCode).toBe(200);
    expect(await reservations(u.id)).toHaveLength(2); // year + lifetime, not four
  });

  it('checking another coupon releases the first', async () => {
    await coupon();
    await coupon({ code: 'BOB50', pct: 50 });
    await seedTiers50();
    const u = await user();
    await check(u);
    await check(u, 'BOB50');
    const rows = await reservations(u.id);
    const live = rows.filter((r) => r.status === 'reserved');
    expect(live).toHaveLength(1); // BOB50 has only an Annual tier
    expect(rows.filter((r) => r.status === 'released')).toHaveLength(2);
  });

  it('release frees the reservation and can be repeated', async () => {
    await coupon();
    const u = await user();
    await check(u);
    for (let i = 0; i < 2; i++) {
      const r = await h.app.inject({
        method: 'POST',
        url: '/v1/billing/promo/release',
        headers: u.headers,
        payload: { code: 'alex25' },
      });
      expect(r.statusCode).toBe(200);
      expect(r.json()).toEqual({ ok: true });
    }
    expect((await reservations(u.id)).every((r) => r.status === 'released')).toBe(true);
  });

  it('public lookup counts a click and hides inactive coupons', async () => {
    const c = await coupon();
    await coupon({ code: 'OFF', active: false });
    const get = (code: string) => h.app.inject({ method: 'GET', url: `/v1/promo/public/${code}` });
    const r = await get('alex25');
    expect(r.statusCode).toBe(200);
    expect(r.json()).toEqual({ code: 'ALEX25', pct: 25, terms: ['year', 'lifetime'] });
    await get('ALEX25');
    const clicks = await h.db
      .selectFrom('promo_link_clicks')
      .selectAll()
      .where('promo_code_id', '=', c.id)
      .execute();
    expect(clicks).toHaveLength(1);
    expect(clicks[0]!.clicks).toBe(2);
    const off = await get('OFF');
    expect(off.statusCode).toBe(404);
    expect(off.json()).toEqual({ error: 'promo_invalid' });
    expect((await get('NOPE')).statusCode).toBe(404);
  });

  it('limits checks to 10 per hour and user', async () => {
    const u = await user();
    for (let i = 0; i < 10; i++) expect((await check(u, 'NOPE')).statusCode).toBe(409);
    expect((await check(u, 'NOPE')).statusCode).toBe(429);
  });
});

async function seedTiers50() {
  await h.db
    .insertInto('promo_tiers')
    .values({
      term: 'year',
      pct: 50,
      enabled: true,
      apple_offer_type: 'subscription',
      apple_offer_name: 'Coupon 50 Annual',
      price_cents: 999,
      renewal_cents: 1999,
      play_offer_id: 'coupon-50',
      play_option_tag: 'ps-coupon-50',
    })
    .execute();
}

// ---------------------------------------------------------------------------------------------- match
const DAY = 86_400_000;
const store = () => h.app.get<FakeStore>(STORE_BILLING);
const matcher = () => h.app.get(PromoMatchService);

/** A worker's outbox with the store and coupon topics, wired as in worker.bootstrap.ts. */
function worker(topics: string[] = [STORE_SYNC_TOPIC, PROMO_MATCH_TOPIC, PROMO_REFUND_TOPIC]) {
  const env = loadEnv();
  const w = new OutboxService(h.db, createLogger(env), env);
  const sync = h.app.get(StoreSyncService);
  const handlers: Record<string, OutboxHandler> = {
    [STORE_SYNC_TOPIC]: async (p) => {
      await sync.sync(String(p.userId), p.hint as SyncHint | undefined);
    },
    [PROMO_MATCH_TOPIC]: async (p) => {
      await matcher().match(p as unknown as PromoMatchPayload);
    },
    [PROMO_REFUND_TOPIC]: (p) => matcher().refund(String(p.subscriptionId)),
  };
  for (const t of topics) w.register(t, handlers[t]!);
  // Jobs queued by a handler (promo.match after store.sync) run in the next round, as in the worker's poll.
  return {
    async drain() {
      let total = 0;
      for (let n = await w.drain(); n > 0; n = await w.drain()) total += n;
      return total;
    },
  };
}

const webhook = (event: Record<string, unknown>) =>
  h.app.inject({
    method: 'POST',
    url: '/v1/webhooks/revenuecat',
    headers: { authorization: DEV_WEBHOOK_AUTH },
    payload: { api_version: '1.0', event },
  });

// RevenueCat reports the same original purchase date for every event of one purchase.
let start = new Date();
const subscriber = (userId: string, over: Partial<StoreSubscriber> = {}): StoreSubscriber => {
  return {
    appUserId: userId,
    store: 'play_store',
    productId: 'parkshield_yearly',
    transactionId: 'GPA.1234',
    originalPurchaseAt: start,
    periodStart: start,
    periodEnd: new Date(start.getTime() + 365 * DAY),
    willRenew: true,
    billingIssueAt: null,
    refundedAt: null,
    managementUrl: null,
    sandbox: true,
    priceCents: 1499,
    ...over,
  };
};

let ev = 0;
/** The real webhook fields observed in the PoC (docs/handover.md §75b/§75c). */
const androidAnnual = (userId: string, over: Record<string, unknown> = {}) => ({
  id: `ev-${++ev}`,
  type: 'INITIAL_PURCHASE',
  app_user_id: userId,
  store: 'PLAY_STORE',
  environment: 'SANDBOX',
  product_id: 'parkshield_yearly:yearly',
  offer_code: 'coupon-25',
  period_type: 'INTRO',
  price: 16.28,
  price_in_purchased_currency: 14.99,
  currency: 'EUR',
  purchased_at_ms: Date.now(),
  original_transaction_id: `GPA.${ev}`,
  ...over,
});

async function partnerCoupon(pct = 20) {
  const p = await h.db
    .insertInto('partners')
    .values({ name: 'Alex', kind: 'other', commission_pct: String(pct) })
    .returning('id')
    .executeTakeFirstOrThrow();
  const c = await coupon();
  await h.db.updateTable('promo_codes').set({ partner_id: p.id }).where('id', '=', c.id).execute();
  return c;
}

const redemptionRows = () =>
  h.db.selectFrom('promo_redemptions').selectAll().orderBy('redeemed_at').execute();
const subOf = (userId: string) =>
  h.db
    .selectFrom('subscriptions')
    .selectAll()
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();

/** A webhook purchase with a fake subscriber, synced and matched by the worker. */
async function buy(
  u: { id: string },
  event: Record<string, unknown>,
  sub: Partial<StoreSubscriber> = {},
) {
  await store().set(u.id, subscriber(u.id, sub));
  expect((await webhook(event)).statusCode).toBe(200);
  await worker().drain();
}

describe('match', () => {
  beforeEach(() => {
    start = new Date(Date.now() - 1000);
  });

  it('matches an Android Annual coupon purchase to the reservation', async () => {
    const c = await partnerCoupon(20);
    const u = await user();
    expect((await check(u)).statusCode).toBe(200);
    await buy(u, androidAnnual(u.id));
    const [r, ...more] = await redemptionRows();
    expect(more).toHaveLength(0);
    expect(r).toMatchObject({
      match: 'reservation',
      promo_code_id: c.id,
      user_id: u.id,
      term: 'year',
      platform: 'android',
      tier_pct: 25,
      provider: 'play_store',
      amount_cents: 1499,
      currency: 'EUR',
      proceeds_cents: 1071,
      commission_cents: 214,
      refunded_at: null,
    });
    expect(r!.subscription_id).toBe((await subOf(u.id)).id);
    const rs = await reservations(u.id);
    expect(rs.map((x) => [x.term, x.status])).toEqual([
      ['lifetime', 'reserved'],
      ['year', 'purchased'],
    ]);
    // The contract confirmation names the first-year price and the renewal price (PAngV).
    const mail = (await mailbox(h)).find((m) => m.tag === 'contract_confirmation')!;
    expect(mail.text).toMatch(
      /Preis: 14,99\s€ im ersten Jahr inkl\. MwSt\., danach 19,99\s€ pro Jahr/,
    );
  });

  it('matches an iOS purchase by the offer name', async () => {
    await coupon();
    await apple.sweep();
    const u = await user();
    expect((await check(u, 'ALEX25', 'ios')).statusCode).toBe(200);
    await buy(
      u,
      androidAnnual(u.id, {
        store: 'APP_STORE',
        product_id: 'parkshield_yearly',
        offer_code: 'Coupon 25 Annual',
        period_type: 'NORMAL',
        original_transaction_id: '2000000999',
      }),
      { store: 'app_store' },
    );
    expect(await redemptionRows()).toMatchObject([
      { match: 'reservation', platform: 'ios', term: 'year', tier_pct: 25, commission_cents: 0 },
    ]);
  });

  it('matches a Lifetime product purchase', async () => {
    await coupon();
    const u = await user();
    expect((await check(u)).statusCode).toBe(200);
    await buy(
      u,
      androidAnnual(u.id, {
        type: 'NON_RENEWING_PURCHASE',
        product_id: 'parkshield_lifetime_c25',
        offer_code: null,
        price_in_purchased_currency: 21.99,
      }),
      { productId: 'parkshield_lifetime_c25', lifetime: true, priceCents: 2199 },
    );
    expect(await redemptionRows()).toMatchObject([
      { match: 'reservation', term: 'lifetime', platform: 'android', amount_cents: 2199 },
    ]);
    expect((await reservations(u.id)).find((r) => r.term === 'lifetime')!.status).toBe('purchased');
  });

  it('matches a pending purchase after the reservation expired', async () => {
    await coupon();
    const u = await user();
    await check(u);
    // Reserved 2 h ago, expired 90 min ago; Play's pending payment completed 1 h ago (grace 24 h).
    await sql`UPDATE promo_reservations SET created_at = now() - interval '2 hours',
      expires_at = now() - interval '90 minutes'`.execute(h.db);
    await buy(u, androidAnnual(u.id, { purchased_at_ms: Date.now() - 3_600_000 }));
    expect((await redemptionRows())[0]!.match).toBe('reservation');
  });

  it('does not match after the grace period', async () => {
    await coupon();
    const u = await user();
    await check(u);
    await sql`UPDATE promo_reservations SET created_at = now() - interval '3 days',
      expires_at = now() - interval '3 days' + interval '30 minutes'`.execute(h.db);
    await buy(u, androidAnnual(u.id));
    expect(await redemptionRows()).toMatchObject([
      { match: 'unattributed', promo_code_id: null, commission_cents: 0 },
    ]);
    expect((await reservations(u.id)).every((r) => r.status === 'reserved')).toBe(true);
  });

  it('stores a discounted purchase without reservation as unattributed', async () => {
    const u = await user();
    await store().set(u.id, subscriber(u.id));
    await webhook(androidAnnual(u.id));
    await worker([STORE_SYNC_TOPIC]).drain();
    const before = await subOf(u.id);
    expect(before.status).toBe('active');
    await worker().drain();
    expect(await redemptionRows()).toMatchObject([
      {
        match: 'unattributed',
        promo_code_id: null,
        term: 'year',
        platform: 'android',
        amount_cents: 1499,
        proceeds_cents: 1071,
        commission_cents: 0,
      },
    ]);
    expect(await subOf(u.id)).toEqual(before);
  });

  it('ignores normal purchases, renewals and transfers', async () => {
    const u = await user();
    await buy(u, androidAnnual(u.id, { offer_code: null, price_in_purchased_currency: 19.99 }), {
      priceCents: 1999,
    });
    // A normal renewal at 19,99 € reports no offer code (PoC §14).
    await webhook(androidAnnual(u.id, { type: 'RENEWAL', offer_code: null }));
    await webhook({ id: 'tr-1', type: 'TRANSFER', transferred_to: [u.id], store: 'PLAY_STORE' });
    await worker().drain();
    expect(await redemptionRows()).toHaveLength(0);
    const queued = await h.db
      .selectFrom('outbox_events')
      .select('topic')
      .where('topic', '=', PROMO_MATCH_TOPIC)
      .execute();
    expect(queued).toHaveLength(1); // the first purchase only; renewal and transfer queue nothing
    // A full-price contract confirmation is unchanged.
    const mail = (await mailbox(h)).find((m) => m.tag === 'contract_confirmation')!;
    expect(mail.text).toMatch(/Preis: 19,99\s€ \/ Jahr \(inkl\. 19 % MwSt\.\)/);
    expect(mail.text).not.toContain('im ersten Jahr');
  });

  it('is idempotent', async () => {
    await coupon();
    const u = await user();
    await check(u);
    const e = androidAnnual(u.id);
    await buy(u, e);
    await buy(u, e); // replayed webhook: stored once
    // The same purchase synced again (the app's own sync, a retried job) queues match again.
    await h.app.get(StoreSyncService).sync(u.id, {
      eventId: 'again',
      type: 'INITIAL_PURCHASE',
      originalTransactionId: String(e.original_transaction_id),
      purchase: purchaseOf(e as unknown as RcEvent)!,
    });
    await worker().drain();
    const payload = {
      subscriptionId: (await subOf(u.id)).id,
      userId: u.id,
      ...purchaseOf(e as unknown as RcEvent)!,
    };
    expect(await matcher().match(payload)).toBe('skipped');
    expect(await redemptionRows()).toHaveLength(1);
  });

  it('refund marks the redemption refunded', async () => {
    await coupon();
    const u = await user();
    await check(u);
    await buy(u, androidAnnual(u.id));
    await buy(
      u,
      { id: 'rf-1', type: 'CANCELLATION', cancel_reason: 'CUSTOMER_SUPPORT', app_user_id: u.id },
      { refundedAt: new Date() },
    );
    const [r] = await redemptionRows();
    expect(r!.refunded_at).not.toBeNull();
    // A second refund event keeps the first time.
    const first = r!.refunded_at!.getTime();
    await matcher().refund(r!.subscription_id);
    expect((await redemptionRows())[0]!.refunded_at!.getTime()).toBe(first);
  });

  it('refund before match marks the later redemption refunded', async () => {
    await coupon();
    const u = await user();
    await check(u);
    await store().set(u.id, subscriber(u.id));
    await webhook(androidAnnual(u.id));
    await worker([STORE_SYNC_TOPIC]).drain();
    await store().set(u.id, subscriber(u.id, { refundedAt: new Date() }));
    await webhook({
      id: 'rf-2',
      type: 'CANCELLATION',
      cancel_reason: 'CUSTOMER_SUPPORT',
      app_user_id: u.id,
    });
    await worker([STORE_SYNC_TOPIC, PROMO_REFUND_TOPIC]).drain();
    expect(await redemptionRows()).toHaveLength(0);
    await worker().drain();
    const [r] = await redemptionRows();
    expect(r).toMatchObject({ match: 'reservation' });
    expect(r!.refunded_at).not.toBeNull();
  });

  it('a failing match never fails the sync', async () => {
    await coupon();
    const u = await user();
    await check(u);
    const spy = vi.spyOn(matcher(), 'match').mockRejectedValue(new Error('boom'));
    try {
      const e = androidAnnual(u.id);
      await buy(u, e);
      const hook = await h.db
        .selectFrom('billing_webhook_events')
        .select('processed_at')
        .where('event_id', '=', String(e.id))
        .executeTakeFirstOrThrow();
      expect(hook.processed_at).not.toBeNull();
      expect((await subOf(u.id)).status).toBe('active');
      const rows = await h.db
        .selectFrom('outbox_events')
        .select(['topic', 'processed_at', 'attempts'])
        .where('topic', 'in', [STORE_SYNC_TOPIC, PROMO_MATCH_TOPIC])
        .orderBy('id')
        .execute();
      expect(rows).toMatchObject([
        { topic: STORE_SYNC_TOPIC, attempts: 0 },
        { topic: PROMO_MATCH_TOPIC, processed_at: null, attempts: 1 },
      ]);
      expect(rows[0]!.processed_at).not.toBeNull();
      expect(spy).toHaveBeenCalledOnce();
    } finally {
      spy.mockRestore();
    }
    expect(await redemptionRows()).toHaveLength(0);
  });

  it('logs one leak alert per day', async () => {
    await setSetting(h, 'promo.leak_alert_count', 2);
    const warn = vi.spyOn(h.app.get(LOGGER), 'warn');
    try {
      for (let i = 0; i < 3; i++) {
        const u = await h.db
          .insertInto('users')
          .values({ email: `leak${i}@example.test` })
          .returning('id')
          .executeTakeFirstOrThrow();
        const s = await h.db
          .insertInto('subscriptions')
          .values({
            user_id: u.id,
            plan: 'standard',
            status: 'active',
            provider: 'app_store',
            store_product_id: 'parkshield_yearly',
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        const r = await matcher().match({
          subscriptionId: s.id,
          userId: u.id,
          store: 'app_store',
          productId: 'parkshield_yearly',
          offerCode: 'Coupon 25 Annual',
          amount: 14.99,
          currency: 'EUR',
          purchasedAt: new Date().toISOString(),
        });
        expect(r).toBe('unattributed');
      }
      const alerts = warn.mock.calls.filter((c) => c[1] === 'promo leak alert');
      expect(alerts).toEqual([
        [{ term: 'year', pct: 25, platform: 'ios', count: 2 }, 'promo leak alert'],
      ]);
    } finally {
      warn.mockRestore();
    }
  });

  it('attributes an Apple purchase that reports the custom code by its hash (review I3)', async () => {
    await coupon();
    await apple.sweep();
    const u = await user();
    expect((await check(u, 'ALEX25', 'ios')).statusCode).toBe(200);
    const code = (await apple.currentCode('year', 25))!;
    await buy(
      u,
      androidAnnual(u.id, {
        store: 'APP_STORE',
        product_id: 'parkshield_yearly',
        offer_code: code.toLowerCase(),
        original_transaction_id: '2000000555',
      }),
      { store: 'app_store' },
    );
    expect(await redemptionRows()).toMatchObject([
      { match: 'reservation', platform: 'ios', term: 'year', tier_pct: 25 },
    ]);
  });

  it('stores an Apple purchase with an unknown offer code unattributed, never skips it', async () => {
    const warn = vi.spyOn(h.app.get(LOGGER), 'warn');
    try {
      const u = await user();
      await buy(
        u,
        androidAnnual(u.id, {
          store: 'APP_STORE',
          product_id: 'parkshield_yearly',
          offer_code: 'PSAUNKNOWN123',
          original_transaction_id: '2000000556',
        }),
        { store: 'app_store' },
      );
      expect(await redemptionRows()).toMatchObject([
        {
          match: 'unattributed',
          platform: 'ios',
          term: 'year',
          tier_pct: null,
          promo_code_id: null,
        },
      ]);
      const logged = JSON.stringify(warn.mock.calls);
      expect(logged).toContain('unknown Apple offer code');
      expect(logged).not.toContain('PSAUNKNOWN123');
    } finally {
      warn.mockRestore();
    }
  });

  it('a lapsed customer buying again with a coupon (RENEWAL with an offer code) is a second redemption', async () => {
    // Ruling 4 / review I4: Apple keeps the original transaction, RevenueCat reports RENEWAL on the old row.
    await coupon();
    const bob = await coupon({ code: 'BOB25' });
    await apple.sweep();
    const u = await user();
    const ios = (over: Record<string, unknown> = {}) =>
      androidAnnual(u.id, {
        store: 'APP_STORE',
        product_id: 'parkshield_yearly',
        offer_code: 'Coupon 25 Annual',
        period_type: 'NORMAL',
        original_transaction_id: '2000000777',
        transaction_id: '2000000777',
        ...over,
      });
    expect((await check(u, 'ALEX25', 'ios')).statusCode).toBe(200);
    await buy(u, ios(), { store: 'app_store', transactionId: '2000000777' });
    // The year ends without renewal.
    await buy(
      u,
      { id: `exp-${++ev}`, type: 'EXPIRATION', app_user_id: u.id, store: 'APP_STORE' },
      {
        store: 'app_store',
        transactionId: '2000000777',
        periodEnd: new Date(Date.now() - 1000),
        willRenew: false,
      },
    );
    expect((await subOf(u.id)).status).toBe('expired');

    expect((await check(u, 'BOB25', 'ios')).statusCode).toBe(200);
    const again = ios({ type: 'RENEWAL', transaction_id: '2000000888' });
    const renewed = {
      store: 'app_store' as const,
      transactionId: '2000000888',
      periodStart: new Date(),
    };
    await buy(u, again, renewed);
    await buy(u, again, renewed); // replayed webhook
    const rows = await redemptionRows();
    expect(rows.map((r) => [r.match, r.store_transaction_id])).toEqual([
      ['reservation', '2000000777'],
      ['reservation', '2000000888'],
    ]);
    expect(rows[1]!.subscription_id).toBe(rows[0]!.subscription_id);
    expect(rows[1]!.promo_code_id).toBe(bob.id);
    expect((await subOf(u.id)).status).toBe('active');

    // A refund of the new purchase marks only the newest redemption.
    await buy(
      u,
      {
        id: 'rf-lapsed',
        type: 'CANCELLATION',
        cancel_reason: 'CUSTOMER_SUPPORT',
        app_user_id: u.id,
      },
      { ...renewed, refundedAt: new Date() },
    );
    const after = await redemptionRows();
    expect(after[0]!.refunded_at).toBeNull();
    expect(after[1]!.refunded_at).not.toBeNull();
  });

  it('a renewal with an offer code but without a reservation is not a coupon purchase', async () => {
    const u = await user();
    await buy(u, androidAnnual(u.id, { offer_code: null, price_in_purchased_currency: 19.99 }), {
      priceCents: 1999,
    });
    await buy(u, androidAnnual(u.id, { type: 'RENEWAL', transaction_id: 'GPA.renew' }));
    expect(await redemptionRows()).toHaveLength(0);
  });

  it('never books a coupon on another product of the account', async () => {
    const u = await user();
    // The account owns Lifetime; Apple still sold an Annual offer code and RevenueCat names Lifetime.
    await buy(
      u,
      androidAnnual(u.id, {
        store: 'APP_STORE',
        product_id: 'parkshield_yearly',
        offer_code: 'Coupon 25 Annual',
      }),
      { store: 'app_store', productId: 'parkshield_lifetime', lifetime: true, priceCents: 2999 },
    );
    expect(await redemptionRows()).toHaveLength(0);
    expect((await subOf(u.id)).status).toBe('active');
  });
});
