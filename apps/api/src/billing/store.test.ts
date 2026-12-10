import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRINT_TOPIC } from '../orders/orders.service';
import { STORE_BILLING, type StoreSubscriber } from '../providers/ports';
import { type FakeStore, parseSubscriber, RevenueCatStore } from '../providers/revenuecat';
import {
  completeProfile,
  createHarness,
  linkSmsDirect,
  mailbox,
  resetState,
  signIn,
  subscribe,
  type Harness,
  type Session,
} from '../test/harness';
import { BillingService } from './billing.service';
import { RefundsService } from './refunds.service';
import {
  couponProbe,
  DEV_WEBHOOK_AUTH,
  STORE_SYNC_TOPIC,
  StoreSyncService,
  storeStatus,
  type SyncHint,
} from './store-sync.service';

let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.close());
// RevenueCat reports the same original purchase date for every event of one purchase.
let purchasedAt = new Date();
beforeEach(async () => {
  purchasedAt = new Date(Date.now() - 60_000);
  await resetState(h);
});

const DAY = 86_400_000;
const store = () => h.app.get<FakeStore>(STORE_BILLING);
const sync = () => h.app.get(StoreSyncService);

async function appUser(email: string): Promise<{ s: Session; userId: string }> {
  const s = await signIn(h, email);
  await completeProfile(h, s);
  await linkSmsDirect(h, email);
  const me = await h.app.inject({ method: 'GET', url: '/v1/me', headers: { cookie: s.cookie } });
  return { s, userId: me.json().id };
}

const subscriber = (userId: string, over: Partial<StoreSubscriber> = {}): StoreSubscriber => {
  const start = purchasedAt;
  return {
    appUserId: userId,
    store: 'app_store',
    productId: 'parkshield_yearly',
    transactionId: '2000000123456789',
    originalPurchaseAt: start,
    periodStart: start,
    periodEnd: new Date(start.getTime() + 365 * DAY),
    willRenew: true,
    billingIssueAt: null,
    refundedAt: null,
    managementUrl: 'https://apps.apple.com/account/subscriptions',
    sandbox: true,
    priceCents: 1999,
    ...over,
  };
};

const prepare = (s: Session) =>
  h.app.inject({
    method: 'POST',
    url: '/v1/billing/store/prepare',
    headers: s.headers,
    payload: { platform: 'ios', immediateStartVersion: 1, termsVersion: 1 },
  });

const summary = async (s: Session) =>
  (
    await h.app.inject({
      method: 'GET',
      url: '/v1/billing/subscription',
      headers: { cookie: s.cookie },
    })
  ).json().subscription;

const ended = async (s: Session) =>
  (
    await h.app.inject({
      method: 'GET',
      url: '/v1/billing/subscription',
      headers: { cookie: s.cookie },
    })
  ).json().ended;

const webhook = (event: Record<string, unknown>, auth = DEV_WEBHOOK_AUTH) =>
  h.app.inject({
    method: 'POST',
    url: '/v1/webhooks/revenuecat',
    headers: { authorization: auth },
    payload: { api_version: '1.0', event },
  });

describe('in-app subscription through RevenueCat (Part A)', () => {
  it('buy in the app → one record, web shows it active, no second checkout anywhere', async () => {
    const { s, userId } = await appUser('app@example.de');
    expect((await prepare(s)).json()).toEqual({ appUserId: userId });
    await store().set(userId, subscriber(userId));
    const r = await h.app.inject({
      method: 'POST',
      url: '/v1/billing/store/sync',
      headers: s.headers,
    });
    expect(r.json()).toEqual({ status: 'active' });

    const sub = await summary(s);
    expect(sub).toMatchObject({
      provider: 'app_store',
      unifiedStatus: 'ACTIVE',
      willRenew: true,
      managementUrl: 'https://apps.apple.com/account/subscriptions',
      stickerValueCents: 300,
      refundRoute: 'apple',
      contractNo: expect.stringMatching(/^PS-/),
    });
    const row = await h.db
      .selectFrom('subscriptions')
      .select(['immediate_start_consent_id', 'withdrawal_notice_version', 'sticker_value_cents'])
      .executeTakeFirstOrThrow();
    expect(row.immediate_start_consent_id).not.toBeNull();
    expect(row.withdrawal_notice_version).toBeTruthy();

    // Web checkout and a second store purchase are refused (A4: no double subscription).
    const web = await h.app.inject({
      method: 'POST',
      url: '/v1/billing/checkout',
      headers: s.headers,
      payload: {
        plan: 'standard',
        immediateStart: true,
        immediateStartVersion: 1,
        termsVersion: 1,
      },
    });
    expect(web.json()).toMatchObject({ error: 'already_subscribed' });
    expect((await prepare(s)).json()).toMatchObject({ error: 'already_subscribed' });

    // Contract confirmation (store wording) and payment@ exactly once, also after more syncs.
    await sync().sync(userId);
    await sync().sync(userId, { eventId: 'evt-initial', type: 'INITIAL_PURCHASE' });
    const contract = (await mailbox(h)).filter((m) => m.tag === 'contract_confirmation');
    expect(contract).toHaveLength(1);
    expect(contract[0]!.text).toContain('Gekauft über den App Store');
    expect(contract[0]!.text).toContain('Bezahlt über: Apple App Store');
    expect(contract[0]!.text).not.toContain('Stripe');
    expect(contract[0]!.text).toContain('keine Rechnung');
    expect(contract[0]!.text).toContain('Im Preis enthalten: personalisierter Aufkleber');
    // The price the store charged (19,99 €; the same as the web price since 2026-11-25).
    expect(contract[0]!.text).toContain('19,99');
    expect(contract[0]!.text).not.toContain('20,00');
    // Staff can send it again (e.g. after a price correction); a second record is kept.
    const subId = (await h.db.selectFrom('subscriptions').select('id').executeTakeFirstOrThrow())
      .id;
    await h.app.get(BillingService).sendContractConfirmation(subId);
    expect((await mailbox(h)).filter((m) => m.tag === 'contract_confirmation')).toHaveLength(1);
    await h.app.get(BillingService).sendContractConfirmation(subId, { resend: true });
    expect((await mailbox(h)).filter((m) => m.tag === 'contract_confirmation')).toHaveLength(2);
    const records = await h.db
      .selectFrom('contract_confirmations')
      .select('id')
      .where('subscription_id', '=', subId)
      .execute();
    expect(records).toHaveLength(2);
    const notes = await h.db
      .selectFrom('payment_notifications')
      .select(['kind', 'payment_ref', 'amount_cents'])
      .execute();
    expect(notes).toEqual([
      { kind: 'subscription', payment_ref: '2000000123456789', amount_cents: 1999 },
    ]);

    // Store subscribers: no Stripe refund logic.
    const id = (await h.db.selectFrom('subscriptions').select('id').executeTakeFirstOrThrow()).id;
    await expect(
      h.app.get(RefundsService).quote({ kind: 'withdrawal', subscriptionId: id }),
    ).rejects.toMatchObject({ response: { error: 'store_subscription' } });
  });

  it('buy on the web → the app sees it and offers no purchase', async () => {
    const s = await subscribe(h, 'web@example.de');
    expect(await summary(s)).toMatchObject({
      provider: 'stripe',
      unifiedStatus: 'ACTIVE',
      refundRoute: null,
    });
    expect((await prepare(s)).json()).toMatchObject({ error: 'already_subscribed' });
    expect((await mailbox(h)).filter((m) => m.tag === 'contract_confirmation')).toHaveLength(1);
  });

  it('restore purchases on a new phone: sync finds the existing purchase', async () => {
    const { s, userId } = await appUser('restore@example.de');
    await store().set(userId, subscriber(userId));
    await sync().sync(userId);
    // New phone: same account, the app calls sync after restorePurchases.
    const r = await h.app.inject({
      method: 'POST',
      url: '/v1/billing/store/sync',
      headers: s.headers,
    });
    expect(r.json()).toEqual({ status: 'active' });
    expect(await h.db.selectFrom('subscriptions').select('id').execute()).toHaveLength(1);
  });

  it('a store purchase moved to another of our accounts (TRANSFER) becomes active there', async () => {
    // Found 2026-11-24: one sandbox Apple ID bought on account A, then account B bought again;
    // RevenueCat transferred the purchase to B, and B's insert hit A's unique key → „pending“ forever.
    const a = await appUser('first@example.de');
    await store().set(a.userId, subscriber(a.userId));
    await sync().sync(a.userId, { originalTransactionId: '2000000000000001' });
    await sync().sync(a.userId); // the app's own sync adds nothing (same purchase)

    const b = await appUser('second@example.de');
    await store().set(a.userId, null);
    await store().set(b.userId, subscriber(b.userId));
    const r = await h.app.inject({
      method: 'POST',
      url: '/v1/billing/store/sync',
      headers: b.s.headers,
    });
    expect(r.json()).toEqual({ status: 'active' });
    expect(await summary(b.s)).toMatchObject({ provider: 'app_store', unifiedStatus: 'ACTIVE' });

    const rows = await h.db
      .selectFrom('subscriptions')
      .select(['user_id', 'status', 'store_original_transaction_id'])
      .execute();
    const ofA = rows.filter((x) => x.user_id === a.userId);
    expect(ofA.length).toBeGreaterThan(0);
    for (const x of ofA) {
      expect(x.status).toBe('expired');
      expect(x.store_original_transaction_id).toContain('#moved:');
    }
    expect(rows.filter((x) => x.user_id === b.userId && x.status === 'active')).toHaveLength(1);
    // A's app says the purchase now belongs to another account instead of „noch kein Abo“.
    expect(await ended(a.s)).toMatchObject({ provider: 'app_store', reason: 'moved' });
    expect(await ended(b.s)).toBeNull();
    // A later webhook for A (no entitlement any more) changes nothing for B.
    await sync().sync(a.userId);
    expect(await summary(b.s)).toMatchObject({ unifiedStatus: 'ACTIVE' });
  });

  it('a yearly store subscription next to a lifetime stays visible and current (two contracts)', async () => {
    // Device tests 2026-12-10: one Apple ID / Google account held a lifetime and a renewing yearly
    // subscription; the sync only read the entitlement's product (lifetime), so the yearly row went
    // `expired` while the store kept charging it, and every renewal touched the lifetime row instead.
    const { s, userId } = await appUser('two-contracts@example.de');
    const yearly = subscriber(userId);
    await store().set(userId, yearly);
    await sync().sync(userId, { originalTransactionId: '2000000000000101' });

    const lifetimeAt = new Date(purchasedAt.getTime() + 1_000);
    const lifetime = subscriber(userId, {
      productId: 'parkshield_lifetime',
      transactionId: '2000000000000202',
      originalPurchaseAt: lifetimeAt,
      periodStart: lifetimeAt,
      periodEnd: lifetimeAt,
      willRenew: false,
      lifetime: true,
      priceCents: 2999,
    });
    await store().set(userId, { ...lifetime, extra: [yearly] });
    await sync().sync(userId);

    const rows = async () =>
      h.db
        .selectFrom('subscriptions')
        .select(['interval', 'status', 'current_period_end', 'store_product_id'])
        .where('user_id', '=', userId)
        .orderBy('created_at')
        .execute();
    let r = await rows();
    expect(r).toHaveLength(2);
    expect(r.find((x) => x.interval === 'lifetime')?.status).toBe('active');
    // Never two live contracts: the yearly one is kept for ops, not ended.
    expect(r.find((x) => x.interval === 'year')?.status).toBe('incomplete');
    expect(await summary(s)).toMatchObject({ interval: 'lifetime', unifiedStatus: 'ACTIVE' });

    // A renewal of the yearly one updates the yearly row, never the lifetime one.
    const renewedEnd = new Date(yearly.periodEnd.getTime() + 365 * DAY);
    await store().set(userId, {
      ...lifetime,
      extra: [{ ...yearly, periodStart: yearly.periodEnd, periodEnd: renewedEnd }],
    });
    await sync().sync(userId, { type: 'RENEWAL' });
    r = await rows();
    expect(r.find((x) => x.interval === 'year')).toMatchObject({
      status: 'incomplete',
      current_period_end: renewedEnd,
    });
    expect(r.find((x) => x.interval === 'lifetime')?.current_period_end).toBeNull();

    // Cancelled and run out in the store: now it ends.
    const past = new Date(Date.now() - DAY);
    await store().set(userId, {
      ...lifetime,
      extra: [{ ...yearly, periodEnd: past, willRenew: false }],
    });
    await sync().sync(userId);
    r = await rows();
    expect(r.find((x) => x.interval === 'year')?.status).toBe('expired');
    expect(r.find((x) => x.interval === 'lifetime')?.status).toBe('active');
  });

  it('webhook: checks the secret, stores each event once, replays are ignored', async () => {
    const { userId } = await appUser('hook@example.de');
    expect(
      (await webhook({ id: 'e1', type: 'INITIAL_PURCHASE', app_user_id: userId }, 'wrong'))
        .statusCode,
    ).toBe(401);
    expect(
      (await webhook({ id: 'e1', type: 'INITIAL_PURCHASE', app_user_id: userId })).statusCode,
    ).toBe(200);
    expect(
      (await webhook({ id: 'e1', type: 'INITIAL_PURCHASE', app_user_id: userId })).statusCode,
    ).toBe(200);
    // Anonymous or unknown ids are never linked to an account.
    await webhook({ id: 'e2', type: 'INITIAL_PURCHASE', app_user_id: '$RCAnonymousID:abc' });
    const events = await h.db
      .selectFrom('outbox_events')
      .select('payload')
      .where('topic', '=', STORE_SYNC_TOPIC)
      .execute();
    expect(events).toHaveLength(1);
    expect(events[0]!.payload).toMatchObject({
      userId,
      hint: { eventId: 'e1', type: 'INITIAL_PURCHASE' },
    });
    expect(
      await h.db
        .selectFrom('billing_webhook_events')
        .select('event_id')
        .orderBy('event_id')
        .execute(),
    ).toEqual([{ event_id: 'e1' }, { event_id: 'e2' }]);
  });

  it('events: billing issue, cancellation, uncancellation, renewal, expiration', async () => {
    const { s, userId } = await appUser('life@example.de');
    await store().set(userId, subscriber(userId));
    await sync().sync(userId, {
      eventId: 'i1',
      type: 'INITIAL_PURCHASE',
      originalTransactionId: 'otx-1',
    });

    await store().set(userId, subscriber(userId, { billingIssueAt: new Date() }));
    await sync().sync(userId, { eventId: 'b1', type: 'BILLING_ISSUE' });
    expect((await summary(s)).unifiedStatus).toBe('BILLING_ISSUE');

    await store().set(userId, subscriber(userId, { willRenew: false }));
    await sync().sync(userId, { eventId: 'c1', type: 'CANCELLATION', cancelReason: 'UNSUBSCRIBE' });
    expect((await summary(s)).unifiedStatus).toBe('CANCEL_SCHEDULED');

    await store().set(userId, subscriber(userId));
    await sync().sync(userId, { eventId: 'u1', type: 'UNCANCELLATION' });
    expect((await summary(s)).unifiedStatus).toBe('ACTIVE');

    const sub0 = subscriber(userId);
    const renewed = subscriber(userId, {
      periodStart: sub0.periodEnd,
      periodEnd: new Date(sub0.periodEnd.getTime() + 365 * DAY),
      transactionId: 'tx-renew',
    });
    await store().set(userId, renewed);
    await sync().sync(userId, { eventId: 'r1', type: 'RENEWAL', originalTransactionId: 'otx-1' });
    await sync().sync(userId, { eventId: 'r1', type: 'RENEWAL', originalTransactionId: 'otx-1' });
    const notes = await h.db
      .selectFrom('payment_notifications')
      .select('kind')
      .orderBy('kind')
      .execute();
    expect(notes.map((n) => n.kind)).toEqual(['renewal', 'subscription']);
    expect((await mailbox(h)).filter((m) => m.tag === 'contract_confirmation')).toHaveLength(1);

    await store().set(
      userId,
      subscriber(userId, { periodEnd: new Date(Date.now() - 1000), willRenew: false }),
    );
    await sync().sync(userId, { eventId: 'x1', type: 'EXPIRATION' });
    const row = await h.db.selectFrom('subscriptions').select(['status']).executeTakeFirstOrThrow();
    expect(row.status).toBe('expired');
    expect(await summary(s)).toBeNull();
    expect(await ended(s)).toMatchObject({ provider: 'app_store', reason: 'expired' });
  });

  it('Google Play pause: no protection until the resume date, no second purchase, same contract back', async () => {
    const { s, userId } = await appUser('pause@example.de');
    const play = (over: Partial<StoreSubscriber> = {}) =>
      subscriber(userId, {
        store: 'play_store',
        managementUrl: null,
        transactionId: 'GPA.1',
        ...over,
      });
    await store().set(userId, play());
    await sync().sync(userId, {
      eventId: 'p0',
      type: 'INITIAL_PURCHASE',
      originalTransactionId: 'GPA.1',
    });
    const id = (await h.db.selectFrom('subscriptions').select('id').executeTakeFirstOrThrow()).id;

    // Paused: the paid period is over, Play resumes in 30 days (RevenueCat auto_resume_date).
    const resumeAt = new Date(Date.now() + 30 * DAY);
    await store().set(
      userId,
      play({ periodEnd: new Date(Date.now() - 1000), autoResumeAt: resumeAt }),
    );
    await sync().sync(userId, { eventId: 'p1', type: 'SUBSCRIPTION_PAUSED' });
    const paused = await h.db
      .selectFrom('subscriptions')
      .select(['status', 'paused_until', 'canceled_at', 'will_renew'])
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    expect(paused.status).toBe('expired');
    expect(paused.paused_until?.getTime()).toBe(resumeAt.getTime());
    expect(paused.canceled_at).toBeNull();

    const res = await h.app.inject({
      method: 'GET',
      url: '/v1/billing/subscription',
      headers: { cookie: s.cookie },
    });
    expect(res.json().subscription).toBeNull();
    expect(res.json().paused).toMatchObject({
      provider: 'play_store',
      managementUrl: 'https://play.google.com/store/account/subscriptions',
    });
    expect(new Date(res.json().paused.pausedUntil).getTime()).toBe(resumeAt.getTime());

    // No second purchase while paused: neither in the app nor on the web.
    const again = await prepare(s);
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toBe('subscription_paused');
    const web = await h.app.inject({
      method: 'POST',
      url: '/v1/billing/checkout',
      headers: s.headers,
      payload: {
        plan: 'standard',
        immediateStart: true,
        immediateStartVersion: 1,
        termsVersion: 1,
      },
    });
    expect(web.statusCode).toBe(409);
    expect(web.json().error).toBe('subscription_paused');

    // Play resumes it: the same contract is live again, the pause is gone.
    await store().set(
      userId,
      play({
        periodStart: new Date(),
        periodEnd: new Date(Date.now() + 365 * DAY),
        transactionId: 'GPA.1..1',
      }),
    );
    await sync().sync(userId, { eventId: 'p2', type: 'RENEWAL', originalTransactionId: 'GPA.1' });
    const back = await h.db
      .selectFrom('subscriptions')
      .select(['id', 'status', 'paused_until', 'canceled_at'])
      .executeTakeFirstOrThrow();
    expect(back).toMatchObject({ id, status: 'active', paused_until: null, canceled_at: null });
    expect((await summary(s)).unifiedStatus).toBe('ACTIVE');
    // Still one contract confirmation: a resume is no new contract.
    expect((await mailbox(h)).filter((m) => m.tag === 'contract_confirmation')).toHaveLength(1);
  });

  it('store coupons: only a new purchase (or a renewal with an offer code) carries the purchase hint; promo jobs are queued after the contract', async () => {
    const { userId } = await appUser('coupon@example.de');
    const at = Date.now();
    const base = {
      app_user_id: userId,
      store: 'PLAY_STORE',
      product_id: 'parkshield_yearly:yearly',
      offer_code: 'coupon-25',
      price: 16.28,
      price_in_purchased_currency: 14.99,
      currency: 'EUR',
      purchased_at_ms: at,
      original_transaction_id: 'GPA.c1',
    };
    await webhook({ id: 'c1', type: 'INITIAL_PURCHASE', ...base });
    // A normal renewal reports no offer code (PoC §14).
    await webhook({ id: 'c2', type: 'RENEWAL', ...base, offer_code: null });
    await webhook({ id: 'c3', type: 'TRANSFER', transferred_to: [userId], ...base });
    // A lapsed customer's coupon purchase: RENEWAL with an offer code (Ruling 4, review I4).
    await webhook({ id: 'c5', type: 'RENEWAL', ...base, transaction_id: 'GPA.c1..1' });
    const hints = (
      await h.db
        .selectFrom('outbox_events')
        .select('payload')
        .where('topic', '=', STORE_SYNC_TOPIC)
        .orderBy('id')
        .execute()
    ).map((e) => (e.payload as unknown as { hint: SyncHint }).hint);
    expect(hints[0]!.purchase).toEqual({
      store: 'play_store',
      productId: 'parkshield_yearly:yearly',
      transactionId: 'event:c1',
      offerCode: 'coupon-25',
      amount: 14.99,
      currency: 'EUR',
      purchasedAt: new Date(at).toISOString(),
    });
    expect(hints.slice(1, 3).map((x) => x.purchase)).toEqual([undefined, undefined]);
    expect(hints[3]!.purchase).toMatchObject({ renewal: true, transactionId: 'GPA.c1..1' });
    // No job runs inside the sync: it only queues promo.match (and promo.refund on a refund).
    await store().set(
      userId,
      subscriber(userId, { store: 'play_store', productId: 'parkshield_yearly', priceCents: 1499 }),
    );
    await sync().sync(userId, hints[0]);
    await sync().sync(userId, { eventId: 'c2', type: 'RENEWAL', originalTransactionId: 'GPA.c1' });
    await store().set(
      userId,
      subscriber(userId, {
        store: 'play_store',
        productId: 'parkshield_yearly',
        refundedAt: new Date(),
      }),
    );
    await sync().sync(userId, {
      eventId: 'c4',
      type: 'CANCELLATION',
      cancelReason: 'CUSTOMER_SUPPORT',
    });
    const sub = await h.db.selectFrom('subscriptions').select('id').executeTakeFirstOrThrow();
    const promo = await h.db
      .selectFrom('outbox_events')
      .select(['topic', 'payload'])
      .where('topic', 'like', 'promo.%')
      .orderBy('id')
      .execute();
    expect(promo).toEqual([
      {
        topic: 'promo.match',
        payload: { subscriptionId: sub.id, userId, ...hints[0]!.purchase },
      },
      { topic: 'promo.refund', payload: { subscriptionId: sub.id } },
    ]);
    expect(await h.db.selectFrom('promo_redemptions').select('id').execute()).toHaveLength(0);
  });

  it('a store refund before personalisation cancels the fulfillment order', async () => {
    const { s, userId } = await appUser('refund@example.de');
    await store().set(userId, subscriber(userId));
    await sync().sync(userId);
    const v = (
      await h.app.inject({
        method: 'POST',
        url: '/v1/vehicles',
        headers: s.headers,
        payload: { nickname: 'Dodo', plate: 'K-AB 12' },
      })
    ).json();
    // An old-style order (queued before this change, no personalized_at) waits for printing.
    await sql`INSERT INTO decal_orders (user_id, status, shipping_address_enc, total_gross_cents)
              VALUES (${userId}, 'paid', '\\x00', 0)`.execute(h.db);
    await store().set(userId, subscriber(userId, { refundedAt: new Date() }));
    await sync().sync(userId, {
      eventId: 'rf',
      type: 'CANCELLATION',
      cancelReason: 'CUSTOMER_SUPPORT',
    });
    const sub = await h.db
      .selectFrom('subscriptions')
      .select(['status', 'refunded_at'])
      .executeTakeFirstOrThrow();
    expect(sub.status).toBe('expired');
    expect(sub.refunded_at).not.toBeNull();
    const orders = await h.db
      .selectFrom('decal_orders')
      .select(['status', 'canceled_at'])
      .execute();
    expect(orders).toEqual([{ status: 'canceled', canceled_at: expect.any(Date) }]);
    expect(v.id).toBeTruthy();
  });
});

describe('RevenueCat adapter', () => {
  const body = {
    subscriber: {
      management_url: 'https://apps.apple.com/account/subscriptions',
      entitlements: {
        parkshield: {
          product_identifier: 'parkshield_yearly',
          expires_date: '2028-01-01T00:00:00Z',
        },
      },
      subscriptions: {
        parkshield_yearly: {
          expires_date: '2028-01-01T00:00:00Z',
          purchase_date: '2027-01-01T00:00:00Z',
          original_purchase_date: '2027-01-01T00:00:00Z',
          store: 'PLAY_STORE',
          is_sandbox: false,
          unsubscribe_detected_at: null,
          billing_issues_detected_at: null,
          refunded_at: null,
          store_transaction_id: 'GPA.1234',
          price: { amount: 19.99, currency: 'EUR' },
        },
      },
    },
  };

  it('maps the subscriber to our record', () => {
    expect(parseSubscriber('u1', body, 'parkshield')).toMatchObject({
      store: 'play_store',
      transactionId: 'GPA.1234',
      priceCents: 1999,
      willRenew: true,
      periodEnd: new Date('2028-01-01T00:00:00Z'),
    });
    expect(parseSubscriber('u1', body, 'other')).toBeNull();
    // Google Play „Pause“: RevenueCat reports the resume date on the subscription.
    const pausedBody = {
      subscriber: {
        ...body.subscriber,
        subscriptions: {
          parkshield_yearly: {
            ...body.subscriber.subscriptions.parkshield_yearly,
            auto_resume_date: '2028-02-01T00:00:00Z',
          },
        },
      },
    };
    expect(parseSubscriber('u1', pausedBody, 'parkshield')?.autoResumeAt).toEqual(
      new Date('2028-02-01T00:00:00Z'),
    );
    expect(parseSubscriber('u1', body, 'parkshield')?.autoResumeAt).toBeNull();
    // The REST API reports the store in lower case (webhooks in upper case).
    const lower = {
      subscriber: {
        ...body.subscriber,
        subscriptions: {
          parkshield_yearly: {
            ...body.subscriber.subscriptions.parkshield_yearly,
            store: 'app_store',
          },
        },
      },
    };
    expect(parseSubscriber('u1', lower, 'parkshield')?.store).toBe('app_store');
    // RevenueCat's Test Store counts only on test environments.
    const test = {
      subscriber: {
        ...body.subscriber,
        subscriptions: {
          parkshield_yearly: {
            ...body.subscriber.subscriptions.parkshield_yearly,
            store: 'TEST_STORE',
          },
        },
      },
    };
    expect(parseSubscriber('u1', test, 'parkshield')).toBeNull();
    expect(parseSubscriber('u1', test, 'parkshield', true)?.store).toBe('app_store');
  });

  it('reports a yearly subscription next to the lifetime entitlement as an extra contract', () => {
    const both = {
      subscriber: {
        management_url: null,
        entitlements: {
          parkshield: { product_identifier: 'parkshield_lifetime', expires_date: null },
        },
        subscriptions: { parkshield_yearly: body.subscriber.subscriptions.parkshield_yearly },
        non_subscriptions: {
          parkshield_lifetime: [
            {
              id: 'np1',
              purchase_date: '2027-03-01T00:00:00Z',
              store: 'PLAY_STORE',
              is_sandbox: false,
              store_transaction_id: 'GPA.9999',
              price: { amount: 29.99, currency: 'EUR' },
            },
          ],
        },
      },
    };
    const sub = parseSubscriber('u1', both, 'parkshield')!;
    expect(sub).toMatchObject({ productId: 'parkshield_lifetime', lifetime: true });
    expect(sub.extra).toHaveLength(1);
    expect(sub.extra![0]).toMatchObject({
      productId: 'parkshield_yearly',
      store: 'play_store',
      transactionId: 'GPA.1234',
      periodEnd: new Date('2028-01-01T00:00:00Z'),
      priceCents: 1999,
    });
    // One contract only: no extra.
    expect(parseSubscriber('u1', body, 'parkshield')!.extra ?? []).toHaveLength(0);
  });

  it('sends RevenueCat only the user UUID: no e-mail, no attributes, no advertising id', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      await new RevenueCatStore('sk_test', 'parkshield').getSubscriber(
        '7b6f0d5e-0000-4000-8000-000000000001',
      );
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe(
        'https://api.revenuecat.com/v1/subscribers/7b6f0d5e-0000-4000-8000-000000000001',
      );
      expect(init.method ?? 'GET').toBe('GET');
      expect(init.body).toBeUndefined();
      expect(JSON.stringify(init.headers)).not.toMatch(/@|idfa|email/i);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('refund reason and expiry decide the status', () => {
    const s = parseSubscriber('u1', body, 'parkshield')!;
    const now = new Date('2027-06-01T00:00:00Z');
    expect(storeStatus(s, undefined, now)).toEqual({
      status: 'active',
      refunded: false,
      pausedUntil: null,
    });
    expect(storeStatus(s, { type: 'CANCELLATION', cancelReason: 'CUSTOMER_SUPPORT' }, now)).toEqual(
      { status: 'expired', refunded: true, pausedUntil: null },
    );
    expect(storeStatus(s, undefined, new Date('2028-02-01T00:00:00Z')).status).toBe('expired');
  });

  it('coupon probe (PoC): coupon fields only, never a user or transaction id', () => {
    const probe = couponProbe({
      id: 'ev1',
      type: 'INITIAL_PURCHASE',
      app_user_id: '11111111-1111-4111-8111-111111111111',
      transaction_id: 'GPA.1',
      original_transaction_id: 'GPA.1',
      store: 'PLAY_STORE',
      environment: 'SANDBOX',
      product_id: 'parkshield_yearly:yearly',
      offer_code: null,
      presented_offering_id: 'default',
      period_type: 'NORMAL',
      price: 14.99,
      price_in_purchased_currency: 14.99,
      currency: 'EUR',
    });
    expect(probe).toMatchObject({
      productId: 'parkshield_yearly:yearly',
      price: 14.99,
      store: 'PLAY_STORE',
    });
    expect(JSON.stringify(probe)).not.toMatch(/1111|GPA/);
  });
});

describe('personalised sticker (Part B)', () => {
  const address = {
    name: 'Jonas Beispiel',
    line1: 'Domstraße 1',
    postalCode: '50667',
    city: 'Köln',
    country: 'DE',
  };

  async function vehicle(s: Session, nickname = 'Dodo') {
    return (
      await h.app.inject({
        method: 'POST',
        url: '/v1/vehicles',
        headers: s.headers,
        payload: { nickname, plate: 'K-DO 1' },
      })
    ).json();
  }

  it('nothing reaches the print queue without the confirmation; the snapshot is frozen', async () => {
    const s = await subscribe(h, 'sticker@example.de');
    const v = await vehicle(s);
    const options = (
      await h.app.inject({
        method: 'GET',
        url: `/v1/vehicles/${v.id}/print-options`,
        headers: { cookie: s.cookie },
      })
    ).json();
    expect(options.personalization).toEqual({
      label: 'Dodo',
      labelValid: true,
      template: 'classic',
      cta: 'Kontaktieren Sie mich',
    });
    expect(options.addressPrefill).toMatchObject({ country: 'DE' });

    const unconfirmed = await h.app.inject({
      method: 'POST',
      url: `/v1/vehicles/${v.id}/order-print`,
      headers: s.headers,
      payload: { address },
    });
    expect(unconfirmed.statusCode).toBe(400);
    const prints = () =>
      h.db.selectFrom('outbox_events').select('id').where('topic', '=', PRINT_TOPIC).execute();
    expect(await prints()).toHaveLength(0);

    const ok = await h.app.inject({
      method: 'POST',
      url: `/v1/vehicles/${v.id}/order-print`,
      headers: s.headers,
      payload: { address, personalizationConfirmed: true },
    });
    expect(ok.statusCode, ok.body).toBe(200);
    expect(await prints()).toHaveLength(1);
    const order = await h.db
      .selectFrom('decal_orders')
      .select(['personalized_at', 'design_snapshot'])
      .executeTakeFirstOrThrow();
    expect(order.personalized_at).not.toBeNull();
    expect(order.design_snapshot).toMatchObject({ template: 'classic', label: 'Dodo' });
  });

  it('an invalid label blocks the order (422)', async () => {
    const s = await subscribe(h, 'label@example.de');
    const v = await vehicle(s);
    await sql`UPDATE vehicles SET nickname = 'Ein sehr sehr langer Fahrzeugname'`.execute(h.db);
    const r = await h.app.inject({
      method: 'POST',
      url: `/v1/vehicles/${v.id}/order-print`,
      headers: s.headers,
      payload: { address, personalizationConfirmed: true },
    });
    expect(r.statusCode).toBe(422);
    expect(r.json()).toMatchObject({ error: 'label_invalid' });
  });

  it('withdrawal after personalisation keeps 3 € + used days; before: no deduction', async () => {
    const s = await subscribe(h, 'wd@example.de');
    const v = await vehicle(s);
    await h.app.inject({
      method: 'POST',
      url: `/v1/vehicles/${v.id}/order-print`,
      headers: s.headers,
      payload: { address, personalizationConfirmed: true },
    });
    const sub = await h.db
      .selectFrom('subscriptions')
      .select(['id', 'sticker_value_cents'])
      .executeTakeFirstOrThrow();
    expect(sub.sticker_value_cents).toBe(300);
    const q = await h.app
      .get(RefundsService)
      .quote(
        { kind: 'withdrawal', subscriptionId: sub.id },
        new Date(Date.now() + 10 * DAY + 3600_000),
      );
    expect(q).toMatchObject({
      paidCents: 1999,
      decalCostCents: 300,
      daysUsed: 10,
      wertersatzCents: 47,
      refundCents: 1652,
    });

    // Old contract style: no personalised order → no sticker deduction.
    await sql`UPDATE decal_orders SET personalized_at = NULL`.execute(h.db);
    const q2 = await h.app
      .get(RefundsService)
      .quote(
        { kind: 'withdrawal', subscriptionId: sub.id },
        new Date(Date.now() + 10 * DAY + 3600_000),
      );
    expect(q2.decalCostCents).toBe(0);
  });
});
