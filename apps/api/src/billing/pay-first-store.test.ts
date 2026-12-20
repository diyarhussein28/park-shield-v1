import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOGGER } from '../core/tokens';
import { STORE_BILLING, type StoreSubscriber } from '../providers/ports';
import type { FakeStore } from '../providers/revenuecat';
import {
  completeProfile,
  createHarness,
  linkSmsDirect,
  mailbox,
  provisionalSession,
  resetState,
  signIn,
  subscribe,
  type Harness,
  type Session,
} from '../test/harness';
import { BillingService } from './billing.service';
import {
  DEV_WEBHOOK_AUTH,
  STORE_SYNC_TOPIC,
  StoreSyncService,
  type SyncHint,
} from './store-sync.service';

/**
 * Pay first (design 2026-12-20, §7.1 guard rules 1–4, §8 E3, plan decision 1): store sync between provisional
 * accounts (no e-mail yet) and verified ones.
 * - An existing customer who reinstalls and taps „Kaufen“ or „Wiederherstellen“ gets their store purchase moved by
 *   RevenueCat (TRANSFER) to a fresh provisional id. Their contract is never ended or moved: the provisional
 *   account only HOLDS it (`subscriptions.store_held_by`), renewals under that id keep it current, and the app
 *   hears `owned_elsewhere` („Anmelden“). Signing in again (RevenueCat transfers back) clears the hold.
 * - A purchase of a provisional account (merged or not) is RE-OWNED by the account RevenueCat moved it to: same
 *   row, contract number, consent link and confirmation state (Android reinstall P → P′, and E3 P → A).
 */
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
const billing = () => h.app.get(BillingService);

const subscriber = (userId: string, over: Partial<StoreSubscriber> = {}): StoreSubscriber => ({
  appUserId: userId,
  store: 'app_store',
  productId: 'parkshield_yearly',
  transactionId: '2000000123456789',
  originalPurchaseAt: purchasedAt,
  periodStart: purchasedAt,
  periodEnd: new Date(purchasedAt.getTime() + 365 * DAY),
  willRenew: true,
  billingIssueAt: null,
  refundedAt: null,
  managementUrl: 'https://apps.apple.com/account/subscriptions',
  sandbox: true,
  priceCents: 1999,
  ...over,
});

/** The same purchase one year on (Apple keeps the original purchase date). */
const renewed = (userId: string): StoreSubscriber => {
  const first = subscriber(userId);
  return subscriber(userId, {
    periodStart: first.periodEnd,
    periodEnd: new Date(first.periodEnd.getTime() + 365 * DAY),
    transactionId: '2000000123456790',
  });
};

const webhook = (event: Record<string, unknown>) =>
  h.app.inject({
    method: 'POST',
    url: '/v1/webhooks/revenuecat',
    headers: { authorization: DEV_WEBHOOK_AUTH },
    payload: { api_version: '1.0', event },
  });

const queuedSyncs = async () =>
  (
    await h.db
      .selectFrom('outbox_events')
      .select('payload')
      .where('topic', '=', STORE_SYNC_TOPIC)
      .orderBy('id')
      .execute()
  ).map((e) => e.payload as unknown as { userId: string; hint: SyncHint });

/** A verified customer as today (e-mail sign-in, profile, mobile number). */
async function customer(email: string): Promise<{ s: Session; userId: string }> {
  const s = await signIn(h, email);
  await completeProfile(h, s);
  await linkSmsDirect(h, email);
  const me = await h.app.inject({ method: 'GET', url: '/v1/me', headers: { cookie: s.cookie } });
  return { s, userId: me.json().id };
}

/** A provisional account that consented on the paywall (`prepare`) and bought in the store sheet. */
async function paidProvisional() {
  const p = await provisionalSession(h);
  const prepared = await h.app.inject({
    method: 'POST',
    url: '/v1/billing/store/prepare',
    headers: { authorization: p.authorization },
    payload: { platform: 'ios', immediateStartVersion: 1, termsVersion: 1 },
  });
  expect(prepared.statusCode).toBe(200);
  await store().set(p.userId, subscriber(p.userId));
  expect(await sync().sync(p.userId)).toBe('active');
  return p;
}

const rowsOf = (userId: string) =>
  h.db
    .selectFrom('subscriptions')
    .select([
      'id',
      'user_id',
      'status',
      'contract_no',
      'store_held_by',
      'immediate_start_consent_id',
      'current_period_end',
    ])
    .where('user_id', '=', userId)
    .orderBy('created_at')
    .execute();

const rowById = (id: string) =>
  h.db
    .selectFrom('subscriptions')
    .select([
      'id',
      'user_id',
      'status',
      'contract_no',
      'store_held_by',
      'immediate_start_consent_id',
      'current_period_end',
      'will_renew',
    ])
    .where('id', '=', id)
    .executeTakeFirstOrThrow();

const confirmations = async () =>
  (await mailbox(h)).filter((m) => m.tag === 'contract_confirmation');

const profileOf = async (headers: Record<string, string>) =>
  (await h.app.inject({ method: 'GET', url: '/v1/me/profile', headers })).json();

const summaryOf = async (s: Session) =>
  (
    await h.app.inject({
      method: 'GET',
      url: '/v1/billing/subscription',
      headers: { cookie: s.cookie },
    })
  ).json().subscription;

/**
 * The riskiest case (§7.1): customer A has a live App Store contract; after a reinstall the store and RevenueCat
 * move the purchase to a fresh provisional account P (TRANSFER).
 */
async function heldByProvisional() {
  const a = await customer('kunde@example.de');
  await store().set(a.userId, subscriber(a.userId));
  await sync().sync(a.userId, { originalTransactionId: '2000000000000001' });
  const [contract] = await rowsOf(a.userId);
  expect(contract).toMatchObject({ status: 'active', store_held_by: null });

  const p = await provisionalSession(h);
  await store().set(a.userId, null);
  await store().set(p.userId, subscriber(p.userId));
  const res = await webhook({
    id: 'transfer-1',
    type: 'TRANSFER',
    transferred_from: [a.userId],
    transferred_to: [p.userId],
  });
  expect(res.statusCode).toBe(200);
  const queued = await queuedSyncs();
  return { a, p, contract: contract!, queued };
}

describe('store sync with provisional accounts (pay first)', () => {
  it("an existing customer's purchase moved to a provisional account stays theirs", async () => {
    const { a, p, contract, queued } = await heldByProvisional();

    // Rule 3: the verified side of a TRANSFER to a provisional account is not synced (its sync would see no
    // subscriber and end the contract before the hold exists).
    expect(queued.map((q) => q.userId)).toEqual([p.userId]);
    expect(await sync().sync(p.userId, queued[0]!.hint)).toBe('owned_elsewhere');

    // Rule 1: nothing moved, nothing ended, nothing created for P.
    expect(await rowById(contract.id)).toMatchObject({
      user_id: a.userId,
      status: 'active',
      store_held_by: p.userId,
      contract_no: contract.contract_no,
    });
    expect(await rowsOf(p.userId)).toEqual([]);
    expect((await profileOf({ authorization: p.authorization })).secure).toBe('none');

    const res = await h.app.inject({
      method: 'POST',
      url: '/v1/billing/store/sync',
      headers: { authorization: p.authorization },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'owned_elsewhere' });

    // Rule 2: A's own sync (no subscriber any more) does not end the held contract; the sticker keeps alerting.
    expect(await sync().sync(a.userId)).toBe('pending');
    expect(await rowById(contract.id)).toMatchObject({ status: 'active', store_held_by: p.userId });
    expect(await summaryOf(a.s)).toMatchObject({ provider: 'app_store', unifiedStatus: 'ACTIVE' });

    // Nobody got a second confirmation or a new-contract payment notice.
    expect(await confirmations()).toHaveLength(1);
    expect(await h.db.selectFrom('payment_notifications').select('kind').execute()).toEqual([
      { kind: 'subscription' },
    ]);
  });

  it('renewals under the provisional id update the held contract', async () => {
    const { a, p, contract, queued } = await heldByProvisional();
    await sync().sync(p.userId, queued[0]!.hint);

    const next = renewed(p.userId);
    await store().set(p.userId, next);
    expect(await sync().sync(p.userId, { eventId: 'renewal-1', type: 'RENEWAL' })).toBe(
      'owned_elsewhere',
    );
    expect(await rowById(contract.id)).toMatchObject({
      user_id: a.userId,
      status: 'active',
      store_held_by: p.userId,
      current_period_end: next.periodEnd,
    });
    const notes = await h.db
      .selectFrom('payment_notifications')
      .select(['kind', 'user_id', 'subscription_id'])
      .where('kind', '=', 'renewal')
      .execute();
    expect(notes).toEqual([{ kind: 'renewal', user_id: a.userId, subscription_id: contract.id }]);
    expect(await rowsOf(p.userId)).toEqual([]);
    expect(await confirmations()).toHaveLength(1);
  });

  it("the customer's own sync running before the holder's is undone by it", async () => {
    // Rule 3 keeps the webhook from queuing A's sync, but A's app (another device) may still call it first:
    // with no subscriber and no hold yet the contract ends, and the holder's sync brings it back.
    const { a, p, contract } = await heldByProvisional();
    expect(await sync().sync(a.userId)).toBe('pending');
    expect((await rowById(contract.id)).status).toBe('expired');

    expect(await sync().sync(p.userId)).toBe('owned_elsewhere');
    expect(await rowById(contract.id)).toMatchObject({
      user_id: a.userId,
      status: 'active',
      store_held_by: p.userId,
      will_renew: true,
    });
    const back = await h.db
      .selectFrom('subscriptions')
      .select('canceled_at')
      .where('id', '=', contract.id)
      .executeTakeFirstOrThrow();
    expect(back.canceled_at).toBeNull();
    expect(await summaryOf(a.s)).toMatchObject({ unifiedStatus: 'ACTIVE' });
  });

  it('signing in again clears the hold', async () => {
    const { a, p, contract, queued } = await heldByProvisional();
    await sync().sync(p.userId, queued[0]!.hint);

    // Rule 4: logIn(A) + restore → RevenueCat transfers the purchase back.
    await store().set(p.userId, null);
    await store().set(a.userId, subscriber(a.userId));
    expect(await sync().sync(a.userId)).toBe('active');
    const back = await rowById(contract.id);
    expect(back).toMatchObject({
      user_id: a.userId,
      status: 'active',
      store_held_by: null,
      contract_no: contract.contract_no,
    });

    expect(await sync().sync(p.userId)).toBe('pending');
    expect(await rowById(contract.id)).toEqual(back);
    expect(await rowsOf(p.userId)).toEqual([]);
    expect(await confirmations()).toHaveLength(1);
  });

  it('a holder that secured via E1 in between still only holds: the hold is kept by store_held_by, not by its state', async () => {
    const { a, p, contract, queued } = await heldByProvisional();
    await sync().sync(p.userId, queued[0]!.hint);

    // P secures a NEW address (E1): it becomes a verified account but still holds A's contract.
    const requested = await h.app.inject({
      method: 'POST',
      url: '/v1/account/secure/request',
      headers: { authorization: p.authorization },
      payload: { email: 'neu@example.de' },
    });
    expect(requested.statusCode).toBe(202);
    const mail = (await mailbox(h)).find((m) => m.tag === 'secure_account_code')!;
    const verified = await h.app.inject({
      method: 'POST',
      url: '/v1/account/secure/verify',
      headers: { authorization: p.authorization },
      payload: { code: /\b(\d{6})\b/.exec(mail.text)![1], platform: 'ios' },
    });
    expect(verified.json()).toEqual({ outcome: 'attached' });

    // A TRANSFER naming both now queues both (P is no longer provisional); A's sync still ends nothing.
    await webhook({
      id: 'transfer-2',
      type: 'TRANSFER',
      transferred_from: [a.userId],
      transferred_to: [p.userId],
    });
    const both = (await queuedSyncs()).slice(1);
    expect(both.map((q) => q.userId).sort()).toEqual([a.userId, p.userId].sort());
    for (const q of both) await sync().sync(q.userId, q.hint);
    expect(await rowById(contract.id)).toMatchObject({
      user_id: a.userId,
      status: 'active',
      store_held_by: p.userId,
    });
    expect(await sync().sync(a.userId)).toBe('pending');
    expect(await rowById(contract.id)).toMatchObject({ status: 'active', store_held_by: p.userId });

    // Renewals under the (now verified) holder still update A's contract and notify for A.
    const next = renewed(p.userId);
    await store().set(p.userId, next);
    expect(await sync().sync(p.userId, { eventId: 'renewal-2', type: 'RENEWAL' })).toBe(
      'owned_elsewhere',
    );
    expect(await rowById(contract.id)).toMatchObject({
      user_id: a.userId,
      status: 'active',
      current_period_end: next.periodEnd,
    });
    const notes = await h.db
      .selectFrom('payment_notifications')
      .select('user_id')
      .where('kind', '=', 'renewal')
      .execute();
    expect(notes).toEqual([{ user_id: a.userId }]);
    expect(await rowsOf(p.userId)).toEqual([]);

    // A signs in again: the hold clears; the former holder's sync changes nothing.
    await store().set(p.userId, null);
    await store().set(a.userId, renewed(a.userId));
    expect(await sync().sync(a.userId)).toBe('active');
    expect(await rowById(contract.id)).toMatchObject({
      user_id: a.userId,
      status: 'active',
      store_held_by: null,
    });
    expect(await sync().sync(p.userId)).toBe('pending');
    expect(await rowById(contract.id)).toMatchObject({ status: 'active', store_held_by: null });
  });

  it('a reinstall re-owns the purchase for the new provisional account', async () => {
    const p = await paidProvisional();
    const [contract] = await rowsOf(p.userId);
    expect(contract!.immediate_start_consent_id).not.toBeNull();

    // Android reinstall: the session is gone; „Käufe wiederherstellen“ creates P′ and RevenueCat transfers.
    const p2 = await provisionalSession(h);
    await store().set(p.userId, null);
    await store().set(p2.userId, subscriber(p2.userId));
    expect(await sync().sync(p2.userId)).toBe('active');

    expect(await rowById(contract!.id)).toMatchObject({
      user_id: p2.userId,
      status: 'active',
      store_held_by: null,
      contract_no: contract!.contract_no,
      immediate_start_consent_id: contract!.immediate_start_consent_id,
    });
    expect(await rowsOf(p.userId)).toEqual([]);
    expect((await profileOf({ authorization: p2.authorization })).secure).toBe('required');
    expect(await confirmations()).toHaveLength(0);
    expect(await h.db.selectFrom('payment_notifications').select('kind').execute()).toEqual([
      { kind: 'subscription' },
    ]);

    // P's own sync (no subscriber any more) does not touch the moved contract.
    expect(await sync().sync(p.userId)).toBe('pending');
    expect(await rowById(contract!.id)).toMatchObject({ user_id: p2.userId, status: 'active' });

    // P is empty now: deleted by the „never paid“ rule (it consented, so after 7 days); P′ stays.
    await sql`UPDATE users SET created_at = now() - interval '8 days' WHERE id = ${p.userId}`.execute(
      h.db,
    );
    await sql`SELECT run_retention()`.execute(h.db);
    const left = await h.db.selectFrom('users').select('id').execute();
    expect(left.map((u) => u.id)).not.toContain(p.userId);
    expect(left.map((u) => u.id)).toContain(p2.userId);
    expect(await rowById(contract!.id)).toMatchObject({ user_id: p2.userId, status: 'active' });
  });

  it('E3: the purchase joins the existing account with its number and no second mail', async () => {
    const a = await customer('bestand@example.de');
    const p = await paidProvisional();
    const [contract] = await rowsOf(p.userId);
    // „Konto sichern“ with A's address (Task 5, E3): P is merged into A, the confirmation goes to A once.
    await h.db
      .updateTable('users')
      .set({ merged_into: a.userId })
      .where('id', '=', p.userId)
      .execute();
    expect(await billing().sendContractConfirmation(contract!.id)).toBe('sent');
    expect((await confirmations()).map((m) => m.to)).toEqual(['bestand@example.de']);
    expect((await profileOf({ cookie: a.s.cookie })).secure).toBe('move_purchase');

    // The app runs logIn(A) + restore + store/sync: RevenueCat moved the purchase to A.
    await store().set(p.userId, null);
    await store().set(a.userId, subscriber(a.userId));
    expect(await sync().sync(a.userId)).toBe('active');

    expect(await rowById(contract!.id)).toMatchObject({
      user_id: a.userId,
      status: 'active',
      store_held_by: null,
      contract_no: contract!.contract_no,
      immediate_start_consent_id: contract!.immediate_start_consent_id,
    });
    expect(await rowsOf(p.userId)).toEqual([]);
    expect(await confirmations()).toHaveLength(1);
    expect(
      await h.db.selectFrom('contract_confirmations').select('subscription_id').execute(),
    ).toEqual([{ subscription_id: contract!.id }]);
    expect((await profileOf({ cookie: a.s.cookie })).secure).toBe('none');
    expect(await summaryOf(a.s)).toMatchObject({
      provider: 'app_store',
      unifiedStatus: 'ACTIVE',
      contractNo: contract!.contract_no,
    });

    // P is empty now; its late sync changes nothing.
    expect(await sync().sync(p.userId)).toBe('pending');
    expect(await rowById(contract!.id)).toMatchObject({ user_id: a.userId, status: 'active' });
  });

  it('E3 with another live contract keeps the joined purchase incomplete', async () => {
    const s = await subscribe(h, 'doppelt@example.de');
    const a = (
      await h.app.inject({ method: 'GET', url: '/v1/me', headers: { cookie: s.cookie } })
    ).json().id as string;
    const p = await paidProvisional();
    const [contract] = await rowsOf(p.userId);
    await h.db.updateTable('users').set({ merged_into: a }).where('id', '=', p.userId).execute();

    const error = vi.spyOn(h.app.get(LOGGER), 'error');
    try {
      await store().set(p.userId, null);
      await store().set(a, subscriber(a));
      expect(await sync().sync(a)).toBe('pending');
      expect(error).toHaveBeenCalledWith(
        expect.objectContaining({ userId: a, storeSubscriptionId: contract!.id }),
        expect.stringContaining('double subscription'),
      );
    } finally {
      error.mockRestore();
    }
    expect(await rowById(contract!.id)).toMatchObject({
      user_id: a,
      status: 'incomplete',
      contract_no: contract!.contract_no,
    });
    // The contract A already had stays the live one.
    expect(await summaryOf(s)).toMatchObject({ provider: 'stripe', unifiedStatus: 'ACTIVE' });
  });

  it('a held yearly next to a Lifetime bought under the provisional id: A keeps one live contract throughout', async () => {
    // An existing yearly customer reinstalls and buys Lifetime as provisional P; RevenueCat moves the whole
    // receipt (Lifetime + the yearly) to P. Later P joins A (E3) and A restores.
    const a = await customer('jahr@example.de');
    const yearly = subscriber(a.userId);
    await store().set(a.userId, yearly);
    await sync().sync(a.userId, { originalTransactionId: '2000000000000301' });
    const [year] = await rowsOf(a.userId);

    const p = await provisionalSession(h);
    const lifetimeAt = new Date(purchasedAt.getTime() + 1_000);
    const lifetime = (userId: string): StoreSubscriber =>
      subscriber(userId, {
        productId: 'parkshield_lifetime',
        transactionId: '2000000000000302',
        originalPurchaseAt: lifetimeAt,
        periodStart: lifetimeAt,
        periodEnd: lifetimeAt,
        willRenew: false,
        lifetime: true,
        priceCents: 2999,
        extra: [{ ...yearly, appUserId: userId }],
      });
    await store().set(a.userId, null);
    await store().set(p.userId, lifetime(p.userId));
    // A's own sync may run first (no subscriber, no hold yet): the yearly ends for a moment …
    expect(await sync().sync(a.userId)).toBe('pending');
    expect((await rowById(year!.id)).status).toBe('expired');
    // … and P's sync, which puts the hold on it, brings it back.
    expect(await sync().sync(p.userId)).toBe('active');
    const [life] = await rowsOf(p.userId);
    expect(life).toMatchObject({ status: 'active' });
    // The yearly stays A's live contract, only held by P (never `incomplete` for P's Lifetime).
    expect(await rowById(year!.id)).toMatchObject({
      user_id: a.userId,
      status: 'active',
      store_held_by: p.userId,
    });

    // E3 and the restore as A: the Lifetime becomes A's live contract, the yearly the second (store) one.
    await h.db
      .updateTable('users')
      .set({ merged_into: a.userId })
      .where('id', '=', p.userId)
      .execute();
    await store().set(p.userId, null);
    await store().set(a.userId, lifetime(a.userId));
    expect(await sync().sync(a.userId)).toBe('active');
    expect(await rowById(life!.id)).toMatchObject({ user_id: a.userId, status: 'active' });
    expect(await rowById(year!.id)).toMatchObject({
      user_id: a.userId,
      status: 'incomplete',
      store_held_by: null,
    });
    expect(await summaryOf(a.s)).toMatchObject({ interval: 'lifetime', unifiedStatus: 'ACTIVE' });
  });
});
