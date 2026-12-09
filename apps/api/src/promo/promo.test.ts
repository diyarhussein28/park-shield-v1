import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sha256, type FieldCrypto } from '../core/crypto';
import { CRYPTO, LOGGER } from '../core/tokens';
import { APP_STORE_CODES } from '../providers/ports';
import type { FakeAppStoreCodes } from '../providers/app-store-connect';
import { appSignIn, createHarness, resetState, setSetting, type Harness } from '../test/harness';
import { AppleCodesService } from './apple-codes.service';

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
    INSERT INTO promo_redemptions (subscription_id, platform, term, tier_pct, match)
    SELECT id, 'ios', ${term}, ${pct}, 'unattributed' FROM s`.execute(h.db);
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
