import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildOpsApp } from '../apps';
import { loadEnv } from '../config/env';
import { sha256, type FieldCrypto } from '../core/crypto';
import { createLogger } from '../core/logger';
import { CRYPTO } from '../core/tokens';
import { AUDIT_DIR, createHarness, resetState, type Harness } from '../test/harness';
import { PromoService } from './promo.service';
import { StaffService } from './staff.service';

let h: Harness;
let ops: NestFastifyApplication;
let staff: StaffService;
let crypto: FieldCrypto;

beforeAll(async () => {
  h = await createHarness();
  crypto = h.app.get<FieldCrypto>(CRYPTO);
  const env = loadEnv({
    MAIL_PROVIDER: 'brevo',
    BREVO_API_KEY: '',
    STRIPE_SECRET_KEY: '',
    TWILIO_ACCOUNT_SID: '',
    PRINT_PARTNER: '',
    AUDIT_BUCKET: '',
    AUDIT_BUCKET_DIR: AUDIT_DIR,
    ZAMMAD_TOKEN: '',
  });
  ops = await buildOpsApp(env, createLogger(env));
  await ops.init();
  await ops.getHttpAdapter().getInstance().ready();
  staff = ops.get(StaffService);
});
afterAll(async () => {
  await ops.close();
  await h.close();
});
beforeEach(async () => {
  await resetState(h);
  // The reset empties promo_tiers (its updated_by points at users): same rows as the migration seed, 2 of 6.
  for (const [term, pct, type, name, price, renewal, offer, tag, product] of [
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
  ] as const) {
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
});

type Staff = { userId: string; headers: Record<string, string> };
let staffNo = 0;
async function staffAs(role: string): Promise<Staff> {
  const email = `${role}-promo-${++staffNo}@parkshield.de`;
  const { userId } = await staff.invite(null, { email, name: `${role} ${staffNo}`, roles: [role] });
  const s = await staff.createSession(userId, 'Chrome · Windows');
  return {
    userId,
    headers: { cookie: `ps_ops_session=${s.token}; ps_ops_csrf=${s.csrf}`, 'x-csrf-token': s.csrf },
  };
}
const call = (s: Staff, method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown) =>
  ops.inject({
    method,
    url,
    headers: s.headers,
    ...(payload === undefined ? {} : { payload: payload as object }),
  });

const NEW = {
  code: 'summer25',
  tierPct: 25,
  terms: ['year', 'lifetime'],
  maxRedemptions: 100,
  campaign: 'Insta',
};
async function createStore(s: Staff, over: Record<string, unknown> = {}) {
  return call(s, 'POST', '/ops/v1/promo-codes/store', { ...NEW, ...over });
}
const audits = (actor: string, action: string, entityId?: string) => {
  let q = h.db
    .selectFrom('audit_logs')
    .selectAll()
    .where('actor_id', '=', actor)
    .where('action', '=', action);
  if (entityId) q = q.where('entity_id', '=', entityId);
  return q.execute();
};

describe('store coupon ops API', () => {
  it('creates a store coupon, audits it, and rejects bad input', async () => {
    const admin = await staffAs('admin');
    const res = await createStore(admin);
    expect(res.statusCode).toBe(201);
    const { id, code } = res.json();
    expect(code).toBe('SUMMER25');
    const row = await h.db
      .selectFrom('promo_codes')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(row).toMatchObject({
      channel: 'store',
      tier_pct: 25,
      max_redemptions: 100,
      one_per_customer: true,
      new_customers_only: false,
      campaign: 'Insta',
    });
    expect(row.terms).toEqual(['year', 'lifetime']);
    const [a] = await audits(admin.userId, 'promo.create', id);
    expect(a!.meta).toEqual({
      code: 'SUMMER25',
      channel: 'store',
      tierPct: 25,
      terms: ['year', 'lifetime'],
      maxRedemptions: 100,
    });

    expect((await createStore(admin)).json().error).toBe('promo_exists');
    expect((await createStore(admin, { code: 'summer25 ' })).statusCode).toBe(409);
    expect((await createStore(admin, { code: 'bad code!' })).json().error).toBe('code_format');
    expect((await createStore(admin, { code: 'ab' })).json().error).toBe('code_format');
    expect(
      (
        await createStore(admin, {
          code: 'PARTN1',
          partnerId: '00000000-0000-4000-8000-000000000000',
        })
      ).json().error,
    ).toBe('partner_not_found');
    expect(
      (
        await createStore(admin, {
          code: 'DATES1',
          validFrom: '2027-02-01T00:00:00Z',
          validUntil: '2027-01-01T00:00:00Z',
        })
      ).json().error,
    ).toBe('dates_order');
    expect((await createStore(admin, { code: 'T1', tierPct: 30 })).statusCode).toBe(400);
    expect((await createStore(admin, { code: 'T2', terms: [] })).statusCode).toBe(400);
    expect((await createStore(admin, { code: 'T3', maxRedemptions: 0 })).statusCode).toBe(400);
    expect((await createStore(admin, { code: 'T4', campaign: 'x'.repeat(81) })).statusCode).toBe(
      400,
    );
  });

  it('makes a random 8-character code when none is given', async () => {
    const admin = await staffAs('admin');
    const { code: _omit, ...noCode } = NEW;
    const res = await call(admin, 'POST', '/ops/v1/promo-codes/store', noCode);
    expect(res.statusCode).toBe(201);
    expect(res.json().code).toMatch(/^[0-9A-HJKMNP-TV-Z]{8}$/);
  });

  it('requires promo.manage for every endpoint', async () => {
    const admin = await staffAs('admin');
    const support = await staffAs('support');
    const { id } = (await createStore(admin)).json();
    const uuid = id as string;
    const calls: ['GET' | 'POST' | 'PATCH', string, unknown?][] = [
      ['POST', '/ops/v1/promo-codes/store', NEW],
      ['PATCH', `/ops/v1/promo-codes/${uuid}`, { campaign: 'x' }],
      ['POST', `/ops/v1/promo-codes/${uuid}/activate`],
      ['POST', `/ops/v1/promo-codes/${uuid}/deactivate`],
      ['GET', `/ops/v1/promo-codes/${uuid}/stats`],
      ['GET', `/ops/v1/promo-codes/${uuid}/redemptions.csv`],
      ['GET', '/ops/v1/promo-tiers'],
      ['PATCH', '/ops/v1/promo-tiers/year/25', { enabled: false }],
      ['POST', '/ops/v1/promo-tiers/year/25/replace-code'],
      ['POST', '/ops/v1/promo-tiers/year/25/manual-code', { code: 'ABC123' }],
    ];
    for (const [m, url, body] of calls) {
      const r = await call(support, m, url, body);
      expect([m, url, r.statusCode]).toEqual([m, url, 403]);
    }
  });

  it('edits a store coupon, audits changed fields, keeps the limit above the redemptions', async () => {
    const admin = await staffAs('admin');
    const { id } = (await createStore(admin)).json();
    const res = await call(admin, 'PATCH', `/ops/v1/promo-codes/${id}`, {
      maxRedemptions: 5,
      campaign: ' Newsletter ',
      newCustomersOnly: true,
      onePerCustomer: false,
      validUntil: '2027-06-01T00:00:00Z',
    });
    expect(res.statusCode).toBe(200);
    const row = await h.db
      .selectFrom('promo_codes')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(row).toMatchObject({
      max_redemptions: 5,
      campaign: 'Newsletter',
      new_customers_only: true,
      one_per_customer: false,
      tier_pct: 25,
    });
    expect(row.valid_until?.toISOString()).toBe('2027-06-01T00:00:00.000Z');
    const [a] = await audits(admin.userId, 'promo.update', id);
    expect(a!.meta).toEqual({
      maxRedemptions: 5,
      campaign: 'Newsletter',
      newCustomersOnly: true,
      onePerCustomer: false,
      validUntil: '2027-06-01T00:00:00.000Z',
    });

    const sub = await h.db
      .insertInto('subscriptions')
      .values({ user_id: admin.userId, plan: 'standard', status: 'expired', provider: 'app_store' })
      .returning('id')
      .executeTakeFirstOrThrow();
    await h.db
      .insertInto('promo_redemptions')
      .values({ promo_code_id: id, subscription_id: sub.id, user_id: admin.userId })
      .execute();
    expect(
      (await call(admin, 'PATCH', `/ops/v1/promo-codes/${id}`, { maxRedemptions: 0 })).statusCode,
    ).toBe(400);
    const sub2 = await h.db
      .insertInto('subscriptions')
      .values({ user_id: admin.userId, plan: 'standard', status: 'expired', provider: 'app_store' })
      .returning('id')
      .executeTakeFirstOrThrow();
    await h.db
      .insertInto('promo_redemptions')
      .values({ promo_code_id: id, subscription_id: sub2.id, user_id: admin.userId })
      .execute();
    const low = await call(admin, 'PATCH', `/ops/v1/promo-codes/${id}`, { maxRedemptions: 1 });
    expect(low.statusCode).toBe(409);
    expect(low.json().error).toBe('limit_below_used');
    expect(
      (await call(admin, 'PATCH', `/ops/v1/promo-codes/${id}`, { maxRedemptions: 2 })).statusCode,
    ).toBe(200);
    expect(
      (
        await call(admin, 'PATCH', `/ops/v1/promo-codes/${id}`, {
          validFrom: '2027-07-01T00:00:00Z',
        })
      ).json().error,
    ).toBe('dates_order');
    expect((await call(admin, 'PATCH', `/ops/v1/promo-codes/${id}`, {})).statusCode).toBe(400);

    // A Stripe promo cannot be edited here.
    const stripe = await call(admin, 'POST', '/ops/v1/promo-codes', {
      code: 'STR10',
      kind: 'percent_off',
      value: 10,
    });
    expect(
      (
        await call(admin, 'PATCH', `/ops/v1/promo-codes/${stripe.json().id}`, { campaign: 'x' })
      ).json().error,
    ).toBe('not_store_coupon');
  });

  it('deactivate releases live reservations and activate reverses it; Stripe promos keep their behaviour', async () => {
    const admin = await staffAs('admin');
    const { id } = (await createStore(admin)).json();
    const insert = (status: string, minutes: number) =>
      h.db
        .insertInto('promo_reservations')
        .values({
          promo_code_id: id,
          user_id: admin.userId,
          term: minutes > 0 ? 'year' : 'lifetime',
          platform: 'ios',
          status,
          expires_at: new Date(Date.now() + minutes * 60_000),
        })
        .execute();
    await insert('reserved', 30); // live
    await insert('reserved', -30); // expired, status still reserved

    const reservedOf = async () =>
      (await call(admin, 'GET', '/ops/v1/promo-codes'))
        .json()
        .promos.find((p: { id: string }) => p.id === id);
    expect((await reservedOf()).reserved).toBe(1);

    expect((await call(admin, 'POST', `/ops/v1/promo-codes/${id}/deactivate`)).statusCode).toBe(
      200,
    );
    const off = await h.db
      .selectFrom('promo_codes')
      .select(['is_active', 'deactivated_at'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(off.is_active).toBe(false);
    expect(off.deactivated_at).toBeInstanceOf(Date);
    const res = await h.db
      .selectFrom('promo_reservations')
      .select(['status', 'expires_at'])
      .where('promo_code_id', '=', id)
      .execute();
    expect(res.filter((r) => r.status === 'released')).toHaveLength(2);
    expect((await reservedOf()).reserved).toBe(0);
    expect(await audits(admin.userId, 'promo.deactivate', id)).toHaveLength(1);
    expect((await call(admin, 'POST', `/ops/v1/promo-codes/${id}/deactivate`)).statusCode).toBe(
      404,
    );

    expect((await call(admin, 'POST', `/ops/v1/promo-codes/${id}/activate`)).statusCode).toBe(200);
    const on = await h.db
      .selectFrom('promo_codes')
      .select(['is_active', 'deactivated_at'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(on).toEqual({ is_active: true, deactivated_at: null });
    expect(await audits(admin.userId, 'promo.activate', id)).toHaveLength(1);
    expect(
      (
        await call(
          admin,
          'POST',
          '/ops/v1/promo-codes/00000000-0000-4000-8000-000000000000/activate',
        )
      ).statusCode,
    ).toBe(404);

    const stripe = (
      await call(admin, 'POST', '/ops/v1/promo-codes', {
        code: 'EXTRA2',
        kind: 'extra_months',
        value: 2,
      })
    ).json().id;
    expect((await call(admin, 'POST', `/ops/v1/promo-codes/${stripe}/deactivate`)).statusCode).toBe(
      200,
    );
    const s = await h.db
      .selectFrom('promo_codes')
      .select(['is_active', 'deactivated_at'])
      .where('id', '=', stripe)
      .executeTakeFirstOrThrow();
    expect(s).toEqual({ is_active: false, deactivated_at: null });
  });

  it('lists the store columns per row', async () => {
    const admin = await staffAs('admin');
    const { id } = (await createStore(admin, { validFrom: '2027-01-01T00:00:00Z' })).json();
    const list = (await call(admin, 'GET', '/ops/v1/promo-codes')).json().promos;
    const row = list.find((p: { id: string }) => p.id === id);
    expect(row).toMatchObject({
      channel: 'store',
      tierPct: 25,
      terms: ['year', 'lifetime'],
      validFrom: '2027-01-01T00:00:00.000Z',
      campaign: 'Insta',
      onePerCustomer: true,
      newCustomersOnly: false,
      reserved: 0,
    });
  });

  async function seedRedemptions(admin: Staff, id: string) {
    const rows = [
      {
        term: 'year',
        platform: 'ios',
        amount: 1499,
        proceeds: 1000,
        commission: 100,
        refunded: false,
      },
      {
        term: 'lifetime',
        platform: 'android',
        amount: 2249,
        proceeds: 1500,
        commission: 200,
        refunded: false,
      },
      {
        term: 'year',
        platform: 'android',
        amount: 999,
        proceeds: 700,
        commission: 50,
        refunded: true,
      },
    ];
    for (const r of rows) {
      const sub = await h.db
        .insertInto('subscriptions')
        .values({
          user_id: admin.userId,
          plan: 'standard',
          status: 'expired',
          provider: 'app_store',
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await h.db
        .insertInto('promo_redemptions')
        .values({
          promo_code_id: id,
          subscription_id: sub.id,
          user_id: admin.userId,
          term: r.term,
          platform: r.platform,
          tier_pct: 25,
          amount_cents: r.amount,
          currency: 'EUR',
          proceeds_cents: r.proceeds,
          commission_cents: r.commission,
          refunded_at: r.refunded ? new Date('2027-01-10T12:00:00Z') : null,
          redeemed_at: new Date('2027-01-05T23:30:00Z'),
          match: 'reservation',
          provider: 'app_store',
          store_transaction_id: `t-${sub.id}`,
        })
        .execute();
    }
  }

  it('stats exclude refunded redemptions from the money and count them as refunded', async () => {
    const admin = await staffAs('admin');
    const { id } = (await createStore(admin)).json();
    await seedRedemptions(admin, id);
    await h.db
      .insertInto('promo_link_clicks')
      .values([
        { promo_code_id: id, day: new Date('2027-01-03T00:00:00Z'), clicks: 4 },
        { promo_code_id: id, day: new Date('2027-01-02T00:00:00Z'), clicks: 2 },
      ])
      .execute();
    const res = await call(admin, 'GET', `/ops/v1/promo-codes/${id}/stats`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      redemptions: 3,
      refunded: 1,
      revenueCents: 1499 + 2249,
      proceedsCents: 1000 + 1500,
      commissionCents: 100 + 200,
      byTerm: { year: 2, lifetime: 1 },
      byPlatform: { ios: 1, android: 2 },
      clicks: [
        { day: '2027-01-02', clicks: 2 },
        { day: '2027-01-03', clicks: 4 },
      ],
    });
    expect(await audits(admin.userId, 'promo.read', id)).toMatchObject([{ is_read: true }]);
    // The list is a read too (hard rule 5).
    expect((await call(admin, 'GET', '/ops/v1/promo-codes')).statusCode).toBe(200);
    expect(await audits(admin.userId, 'promo.list')).toMatchObject([{ is_read: true }]);
    expect(
      (await call(admin, 'GET', '/ops/v1/promo-codes/00000000-0000-4000-8000-000000000000/stats'))
        .statusCode,
    ).toBe(404);
  });

  it('exports a CSV without user data and audits it', async () => {
    const admin = await staffAs('admin');
    const { id } = (await createStore(admin)).json();
    await seedRedemptions(admin, id);
    const res = await call(admin, 'GET', `/ops/v1/promo-codes/${id}/redemptions.csv`);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    const lines = res.body.trim().split('\r\n');
    expect(lines[0]).toBe('date;term;platform;amount;currency;proceeds;commission;refunded;match');
    expect(lines).toHaveLength(4);
    expect(lines).toContain('2027-01-05;year;ios;14,99;EUR;10,00;1,00;;reservation');
    expect(lines).toContain('2027-01-05;year;android;9,99;EUR;7,00;0,50;2027-01-10;reservation');
    expect(res.body).not.toContain(admin.userId);
    expect(res.body).not.toContain('@');
    expect(await audits(admin.userId, 'promo.export', id)).toHaveLength(1);
  });

  it('lists tiers with prices, switches them and audits', async () => {
    const admin = await staffAs('admin');
    const list = (await call(admin, 'GET', '/ops/v1/promo-tiers')).json();
    expect(list).toHaveLength(2);
    expect(list.find((t: { term: string }) => t.term === 'year')).toMatchObject({
      term: 'year',
      pct: 25,
      enabled: true,
      activeCodes: 0,
      priceCents: 1499,
      renewalCents: 1999,
      playOfferId: 'coupon-25',
      playOptionTag: 'ps-coupon-25',
      appleOfferName: 'Coupon 25 Annual',
    });
    expect(await audits(admin.userId, 'promo.read')).toMatchObject([{ is_read: true }]);

    expect(
      (await call(admin, 'PATCH', '/ops/v1/promo-tiers/year/25', { enabled: false })).statusCode,
    ).toBe(200);
    const t = await h.db
      .selectFrom('promo_tiers')
      .select(['enabled', 'updated_by'])
      .where('term', '=', 'year')
      .where('pct', '=', 25)
      .executeTakeFirstOrThrow();
    expect(t).toEqual({ enabled: false, updated_by: admin.userId });
    const [a] = await audits(admin.userId, 'promo.tier');
    expect(a!.meta).toEqual({ term: 'year', pct: 25, enabled: false });
    expect(
      (await call(admin, 'PATCH', '/ops/v1/promo-tiers/year/50', { enabled: true })).statusCode,
    ).toBe(404);
    expect(
      (await call(admin, 'PATCH', '/ops/v1/promo-tiers/year/30', { enabled: true })).statusCode,
    ).toBe(400);
    expect(
      (await call(admin, 'PATCH', '/ops/v1/promo-tiers/weekly/25', { enabled: true })).statusCode,
    ).toBe(400);
    expect((await call(admin, 'PATCH', '/ops/v1/promo-tiers/year/25', {})).statusCode).toBe(400);
  });

  it('replaces the Apple code of a tier through the service', async () => {
    const admin = await staffAs('admin');
    expect((await call(admin, 'POST', '/ops/v1/promo-tiers/year/25/replace-code')).statusCode).toBe(
      200,
    );
    const codes = await h.db
      .selectFrom('promo_store_codes')
      .select(['term', 'pct', 'active'])
      .execute();
    expect(codes).toEqual([{ term: 'year', pct: 25, active: true }]);
    expect((await audits(admin.userId, 'promo.apple_code_replace')).length).toBe(1);
    expect((await call(admin, 'POST', '/ops/v1/promo-tiers/year/50/replace-code')).statusCode).toBe(
      404,
    );
  });

  it('stores a manual sandbox code encrypted, audits without the code, 404 outside test environments', async () => {
    const admin = await staffAs('admin');
    const res = await call(admin, 'POST', '/ops/v1/promo-tiers/lifetime/25/manual-code', {
      code: 'sandbox abc123',
    });
    expect(res.statusCode).toBe(200);
    const row = await h.db
      .selectFrom('promo_store_codes')
      .selectAll()
      .where('term', '=', 'lifetime')
      .executeTakeFirstOrThrow();
    expect(row.apple_code_id).toMatch(/^manual:[0-9a-f-]{36}$/);
    expect(row.number_of_codes).toBe(1);
    expect(row.active).toBe(true);
    expect(crypto.decrypt(row.code_enc)).toBe('SANDBOXABC123');
    expect(Buffer.compare(row.code_hash, sha256('SANDBOXABC123'))).toBe(0);
    const days = (row.expires_at.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThan(30.1);
    const [a] = await audits(admin.userId, 'promo.apple_code_manual');
    expect(a!.meta).toEqual({ term: 'lifetime', pct: 25 });
    expect(JSON.stringify(a)).not.toContain('SANDBOX');

    expect(
      (
        await call(admin, 'POST', '/ops/v1/promo-tiers/lifetime/25/manual-code', {
          code: 'SANDBOXABC123',
        })
      ).json().error,
    ).toBe('code_exists');
    expect(
      (await call(admin, 'POST', '/ops/v1/promo-tiers/lifetime/25/manual-code', { code: '!!' }))
        .statusCode,
    ).toBe(400);
    expect(
      (await call(admin, 'POST', '/ops/v1/promo-tiers/year/50/manual-code', { code: 'ABC123' }))
        .statusCode,
    ).toBe(404);

    const prod = new PromoService(
      h.db as never,
      {} as never,
      ops.get(StaffService),
      crypto,
      {} as never,
      { NODE_ENV: 'production', APP_ENV: 'production' },
    );
    await expect(
      prod.addManualAppleCode({ userId: admin.userId } as never, 'year', 25, 'ABC123'),
    ).rejects.toMatchObject({ status: 404 });
    expect(
      await h.db.selectFrom('promo_store_codes').select('id').where('term', '=', 'year').execute(),
    ).toHaveLength(0);
  });
});
