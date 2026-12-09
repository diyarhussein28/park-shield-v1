import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { sha256, type FieldCrypto } from '../core/crypto';
import { CRYPTO, LOGGER } from '../core/tokens';
import { APP_STORE_CODES } from '../providers/ports';
import type { FakeAppStoreCodes } from '../providers/app-store-connect';
import { createHarness, resetState, setSetting, type Harness } from '../test/harness';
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
    ['year', 25, 'subscription', 'Coupon 25 Annual', 1499, 1999],
    ['lifetime', 25, 'iap', 'Coupon 25 Lifetime', 2249, null],
  ] as const;
  for (const [term, pct, type, name, price, renewal] of all) {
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
