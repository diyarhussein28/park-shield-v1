import { timingSafeEqual } from 'node:crypto';
import {
  ConflictException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { LEGAL_DOC_VERSION } from '@parkshield/shared';
import { sql, type Selectable } from 'kysely';
import type { Logger } from 'pino';
import type { AnyAuthContext } from '../auth/session.service';
import { isTestEnvironment, type Env } from '../config/env';
import type { Db } from '../core/core.module';
import { randomCrockford } from '../core/crypto';
import { DB, ENV, LOGGER } from '../core/tokens';
import type { Subscriptions } from '../db/types.generated';
import { ConsentsService } from '../legal/consents.service';
import { LegalTextsService } from '../legal/legal-texts.service';
import { queueWelcomeLetterCheck } from '../letters/trigger';
import { OrdersService } from '../orders/orders.service';
import { STORE_BILLING, type StoreBilling, type StoreSubscriber } from '../providers/ports';
import { PROMO_MATCH_TOPIC, PROMO_REFUND_TOPIC } from '../promo/promo-match.service';
import { BillingService } from './billing.service';
import { queuePaymentNotification } from './payment-notify.queue';

export const STORE_SYNC_TOPIC = 'store.sync';
/** The first payment after a free trial: the push that the sticker can be ordered now. */
export const TRIAL_PAID_TOPIC = 'trial.paid';

/** Used only when no REVENUECAT_WEBHOOK_AUTH is set, in test environments (fake store). */
export const DEV_WEBHOOK_AUTH = 'dev-revenuecat-webhook';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The RevenueCat webhook event fields we read (docs: RevenueCat → Integrations → Webhooks). */
export interface RcEvent {
  id: string;
  type: string;
  app_user_id?: string;
  original_app_user_id?: string;
  aliases?: string[];
  transferred_from?: string[];
  transferred_to?: string[];
  cancel_reason?: string | null;
  store?: string;
  transaction_id?: string | null;
  original_transaction_id?: string | null;
  product_id?: string;
  // Store coupons PoC (docs/superpowers/specs/2026-12-09-store-coupons-design.md §13 P2): read only by
  // couponProbe() below, logged in test environments to learn how a coupon purchase can be matched.
  offer_code?: string | null;
  presented_offering_id?: string | null;
  period_type?: string;
  price?: number | null;
  price_in_purchased_currency?: number | null;
  currency?: string | null;
  environment?: string;
  entitlement_ids?: string[] | null;
  /** Store coupons: when the purchase was made (pending payments arrive later). */
  purchased_at_ms?: number | null;
}

/**
 * The coupon-relevant fields of a RevenueCat event (PoC P2). No user id, no transaction id: nothing that
 * identifies a person, so it may go to the logs (hard rule 4).
 */
export function couponProbe(e: RcEvent): Record<string, unknown> {
  return {
    eventType: e.type,
    store: e.store ?? null,
    environment: e.environment ?? null,
    productId: e.product_id ?? null,
    offerCode: e.offer_code ?? null,
    presentedOfferingId: e.presented_offering_id ?? null,
    periodType: e.period_type ?? null,
    price: e.price ?? null,
    priceInPurchasedCurrency: e.price_in_purchased_currency ?? null,
    currency: e.currency ?? null,
    entitlementIds: e.entitlement_ids ?? null,
  };
}

/** A new store purchase as the webhook reports it (store coupons: matched to a reservation). */
export interface StorePurchase {
  store: 'app_store' | 'play_store';
  productId: string;
  /** Play: the offer id (`coupon-25`); Apple: the offer's reference name (`Coupon 25 Annual`). */
  offerCode: string | null;
  /** `price_in_purchased_currency` (RevenueCat's `price` is USD). */
  amount: number | null;
  currency: string | null;
  purchasedAt: string;
  /**
   * The store transaction of this purchase (redemptions are unique per store transaction). Older queued
   * payloads may lack it; the matcher then falls back to the subscription.
   */
  transactionId?: string;
  /**
   * RENEWAL with an offer code: a lapsed customer bought again with a coupon (Apple keeps the original
   * transaction, so RevenueCat reports it as a renewal of the old contract). Matched only to a reservation.
   */
  renewal?: boolean;
}

export interface SyncHint {
  eventId?: string;
  type?: string;
  cancelReason?: string | null;
  originalTransactionId?: string | null;
  transactionId?: string | null;
  /**
   * INITIAL_PURCHASE and NON_RENEWING_PURCHASE, and RENEWAL with an offer code (a lapsed customer's coupon
   * purchase); never full-price renewals (empty offer code), transfers or other events.
   */
  purchase?: StorePurchase;
}

const PURCHASE_EVENTS = ['INITIAL_PURCHASE', 'NON_RENEWING_PURCHASE'];
const RC_STORES: Record<string, StorePurchase['store']> = {
  APP_STORE: 'app_store',
  MAC_APP_STORE: 'app_store',
  PLAY_STORE: 'play_store',
};

/** The purchase part of the sync hint (pure): null for every other event or store. */
export function purchaseOf(e: RcEvent): StorePurchase | null {
  const store = RC_STORES[(e.store ?? '').toUpperCase()];
  // A renewal counts only with an offer code: a normal renewal at 19,99 € reports none (PoC §14).
  const renewal = e.type === 'RENEWAL' && Boolean(e.offer_code);
  if ((!PURCHASE_EVENTS.includes(e.type) && !renewal) || !store || !e.product_id) return null;
  const amount = e.price_in_purchased_currency;
  return {
    store,
    productId: e.product_id,
    transactionId: e.transaction_id || `event:${e.id}`,
    ...(renewal ? { renewal: true } : {}),
    offerCode: e.offer_code || null,
    amount: typeof amount === 'number' && Number.isFinite(amount) ? amount : null,
    currency: e.currency ? e.currency.toUpperCase() : null,
    purchasedAt: new Date(
      typeof e.purchased_at_ms === 'number' ? e.purchased_at_ms : Date.now(),
    ).toISOString(),
  };
}

/** Unified status from a store subscriber (pure, unit-tested). */
export function storeStatus(
  s: StoreSubscriber,
  hint: SyncHint | undefined,
  now = new Date(),
): {
  status: 'active' | 'past_due' | 'expired';
  refunded: boolean;
  /** Google Play „Pause“: no entitlement until this date, then Play resumes the same contract. */
  pausedUntil: Date | null;
} {
  // RevenueCat reports refunds as CANCELLATION with cancel_reason CUSTOMER_SUPPORT.
  const refunded =
    s.refundedAt !== null ||
    (hint?.type === 'CANCELLATION' && hint.cancelReason === 'CUSTOMER_SUPPORT');
  if (refunded) return { status: 'expired', refunded: true, pausedUntil: null };
  if (s.lifetime) return { status: 'active', refunded: false, pausedUntil: null };
  if (s.periodEnd.getTime() > now.getTime()) {
    return {
      status: s.billingIssueAt ? 'past_due' : 'active',
      refunded: false,
      pausedUntil: null,
    };
  }
  const resume = s.autoResumeAt ?? null;
  return {
    status: 'expired',
    refunded: false,
    pausedUntil: resume && resume.getTime() > now.getTime() ? resume : null,
  };
}

/**
 * The store charged the current period. Never inferred from the date or the entitlement: a trial, a failed
 * charge (also in its grace period), a refund and a zero price are no payment.
 */
export const isPaidPeriod = (s: StoreSubscriber): boolean =>
  !s.trial && !s.billingIssueAt && !s.refundedAt && s.priceCents !== 0;

const LIVE = ['active', 'past_due'] as const;

/**
 * What `POST /v1/billing/store/sync` answers (`{ status }`): `active` (this account has a live store contract),
 * `pending` (nothing live yet), `owned_elsewhere` (pay first, design 2026-12-20 §7.1: the store purchase belongs to
 * another, verified account; this account only holds it, so the app shows `storeErrOtherAccount` + „Anmelden“).
 */
export type StoreSyncStatus = 'active' | 'pending' | 'owned_elsewhere';

interface SyncResult {
  created: string | null;
  existing: string | null;
  refunded: boolean;
  renewal: string | null;
  live: boolean;
  /** The entitlement's contract is another account's, only held by this one (`store_held_by`). */
  ownedElsewhere: boolean;
  /** That other account (renewal notices and refunds are its own). */
  ownerId: string | null;
}

type SubscriptionRow = Selectable<Subscriptions>;
type StoreState = ReturnType<typeof storeStatus> & { live: boolean };

/** The parts of a `SyncResult` with no contract found or changed. */
const NOTHING = {
  created: null,
  existing: null,
  renewal: null,
  ownedElsewhere: false,
  ownerId: null,
} as const;

/**
 * A history row of the verified → verified transfer (2026-11-24): its original transaction id carries `#moved:`.
 * Never held or re-owned (it is no contract any more).
 */
const isMovedHistory = (originalId: string | null) => Boolean(originalId?.includes('#moved:'));

/**
 * App Store / Google Play subscriptions through RevenueCat (docs/billing-unified.md, option A): our
 * `subscriptions` table is the entitlement hub. Every webhook event is stored once and synced in the
 * worker by reading the subscriber from RevenueCat's REST API (the truth), never from the payload.
 */
@Injectable()
export class StoreSyncService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(STORE_BILLING) private readonly store: StoreBilling,
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(OrdersService) private readonly orders: OrdersService,
    @Inject(ConsentsService) private readonly consents: ConsentsService,
    @Inject(LegalTextsService) private readonly legalTexts: LegalTextsService,
  ) {}

  /** Webhook: verify the Authorization header, store the event id once, queue the sync. */
  async receive(authorization: string | undefined, body: { event?: RcEvent }): Promise<void> {
    const expected =
      this.env.REVENUECAT_WEBHOOK_AUTH || (isTestEnvironment(this.env) ? DEV_WEBHOOK_AUTH : '');
    if (!expected) throw new ServiceUnavailableException();
    const given = Buffer.from(authorization ?? '');
    const want = Buffer.from(expected);
    const bearer = Buffer.from(`Bearer ${expected}`);
    const ok =
      (given.length === want.length && timingSafeEqual(given, want)) ||
      (given.length === bearer.length && timingSafeEqual(given, bearer));
    if (!ok) throw new UnauthorizedException();
    const e = body.event;
    if (!e?.id || !e.type) return;
    const users = await this.usersOf(e);
    const fresh = await this.db
      .insertInto('billing_webhook_events')
      .values({
        provider: 'revenuecat',
        event_id: e.id.slice(0, 255),
        type: e.type.slice(0, 80),
        app_user_id: users[0] ?? null,
      })
      .onConflict((oc) => oc.columns(['provider', 'event_id']).doNothing())
      .returning('event_id')
      .executeTakeFirst();
    if (!fresh) return; // replayed event: already stored and queued once
    if (isTestEnvironment(this.env)) this.logger.info(couponProbe(e), 'revenuecat coupon probe');
    if (e.type === 'TEST' || !users.length) {
      await this.markProcessed(e.id);
      return;
    }
    const hint: SyncHint = {
      eventId: e.id,
      type: e.type,
      cancelReason: e.cancel_reason ?? null,
      originalTransactionId: e.original_transaction_id ?? null,
      transactionId: e.transaction_id ?? null,
    };
    const purchase = purchaseOf(e);
    if (purchase) hint.purchase = purchase;
    await this.db
      .insertInto('outbox_events')
      .values(
        users.map((userId) => ({
          topic: STORE_SYNC_TOPIC,
          payload: JSON.stringify({ userId, hint }),
        })),
      )
      .execute();
  }

  /**
   * Our user ids in an event (TRANSFER: both sides). Only UUIDs of existing accounts.
   *
   * Pay first (§7.1 rule 3): a TRANSFER to a provisional account (no e-mail) queues no sync for the verified
   * accounts it came from. Their sync would find no subscriber and end the contract before the provisional
   * account's sync has put the hold on it (`store_held_by`); that sync alone handles it.
   */
  private async usersOf(e: RcEvent): Promise<string[]> {
    const ids = new Set<string>();
    const norm = (v: string | null | undefined) => (v && UUID.test(v) ? v.toLowerCase() : null);
    const add = (v: string | null | undefined) => {
      const id = norm(v);
      if (id) ids.add(id);
    };
    if (e.type === 'TRANSFER') {
      e.transferred_from?.forEach(add);
      e.transferred_to?.forEach(add);
    } else {
      add(e.app_user_id);
      add(e.original_app_user_id);
      e.aliases?.forEach(add);
    }
    if (!ids.size) return [];
    const rows = await this.db
      .selectFrom('users')
      .select(['id', 'email'])
      .where('id', 'in', [...ids])
      .execute();
    if (e.type === 'TRANSFER') {
      const to = new Set((e.transferred_to ?? []).map(norm));
      const from = new Set((e.transferred_from ?? []).map(norm));
      if (rows.some((r) => to.has(r.id) && r.email === null)) {
        return rows.filter((r) => !(from.has(r.id) && r.email !== null)).map((r) => r.id);
      }
    }
    return rows.map((r) => r.id);
  }

  private async markProcessed(eventId: string) {
    await this.db
      .updateTable('billing_webhook_events')
      .set({ processed_at: sql`now()` })
      .where('provider', '=', 'revenuecat')
      .where('event_id', '=', eventId)
      .execute();
  }

  /**
   * Before the store purchase sheet opens (A2): the same gates as the web checkout and the
   * immediate-start consent stored exactly as there. Returns the RevenueCat app_user_id (our UUID).
   */
  async prepare(
    user: AnyAuthContext,
    input: { immediateStartVersion: number; termsVersion: number },
    ipHash: Buffer | null,
  ): Promise<{ appUserId: string }> {
    if (await this.billing.liveSubscription(user.userId))
      throw new ConflictException({ error: 'already_subscribed' });
    if (await this.billing.pausedSubscription(user.userId))
      throw new ConflictException({ error: 'subscription_paused' });
    await this.consents.record({
      userId: user.userId,
      type: 'immediate_start',
      textKey: 'checkout.immediate_start',
      textVersion: input.immediateStartVersion,
      locale: user.preferredLang,
      accepted: true,
      ipHash,
      source: 'checkout',
    });
    for (const type of ['agb', 'privacy_notice'] as const) {
      await this.consents.record({
        userId: user.userId,
        type,
        textKey: 'checkout.terms_ack',
        textVersion: input.termsVersion,
        locale: user.preferredLang,
        accepted: true,
        ipHash,
        source: 'checkout',
      });
    }
    return { appUserId: user.userId };
  }

  /**
   * The latest immediate-start consent of the last 48 h not used by another contract. A provisional account merged
   * before its purchase was synced (E3) moved its consents to the account it joined: they are looked for there too
   * (same window, same unused rule; final review F7).
   */
  private async storeConsent(userId: string) {
    return this.db
      .selectFrom('consent_records as c')
      .select(['c.id', 'c.accepted_at'])
      .where((eb) =>
        eb.or([
          eb('c.user_id', '=', userId),
          eb(
            'c.user_id',
            '=',
            eb.selectFrom('users as m').select('m.merged_into').where('m.id', '=', userId),
          ),
        ]),
      )
      .where('c.type', '=', 'immediate_start')
      .where('c.accepted', '=', true)
      .where('c.accepted_at', '>', sql<Date>`now() - interval '48 hours'`)
      .where((eb) =>
        eb.not(
          eb.exists(
            eb
              .selectFrom('subscriptions as s')
              .select('s.id')
              .whereRef('s.immediate_start_consent_id', '=', 'c.id'),
          ),
        ),
      )
      .orderBy('c.accepted_at', 'desc')
      .executeTakeFirst();
  }

  /**
   * Worker (and „Käufe wiederherstellen“): read the subscriber from RevenueCat and bring our record
   * up to date. Idempotent: the same state twice changes nothing and mails nothing.
   */
  /** The store price when RevenueCat reports none: the fallback setting of the plan. */
  private storePrice(sub: StoreSubscriber): Promise<number> {
    if (sub.lifetime) return this.billing.storeLifetimePrice();
    return sub.interval === 'month'
      ? this.billing.storeMonthPrice()
      : this.billing.storeYearPrice();
  }

  /** The contract's price: what the store charged, or in a trial (reported as 0) what it will charge. */
  private async contractPrice(sub: StoreSubscriber): Promise<number> {
    return sub.trial || sub.priceCents === null ? this.storePrice(sub) : sub.priceCents;
  }

  async sync(userId: string, hint?: SyncHint): Promise<StoreSyncStatus> {
    const sub = await this.store.getSubscriber(userId);
    const result = await this.db.transaction().execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${`store:${userId}`}))`.execute(trx);
      const r = await this.syncMain(trx, userId, sub, hint);
      // A second store contract of the same store account (two contracts, device test 2026-12-10).
      for (const x of sub?.extra ?? []) await this.syncExtra(trx, userId, x);
      return r;
    });

    // Store coupons: attribution runs in its own job, only after the contract above is committed.
    await this.queuePromo(userId, hint, result);
    return this.afterSync(userId, sub, hint, result);
  }

  /**
   * The entitlement's contract: update, re-own from a provisional account, hold for a verified one, take over
   * from another verified account, or create.
   *
   * Pay first (design 2026-12-20, §7.1 and plan decision 1): besides its own store rows the account sees the
   * rows it only holds (`store_held_by`): an existing customer's purchase that the store moved to this
   * (provisional) id. A held row gets every update a store event brings (status, period, price, product), so
   * renewals keep the customer's contract current, but it stays the customer's (`ownedElsewhere`).
   */
  private async syncMain(
    trx: Db,
    userId: string,
    sub: StoreSubscriber | null,
    hint: SyncHint | undefined,
  ): Promise<SyncResult> {
    if (!sub) {
      // No entitlement any more (e.g. transferred to another account): live store rows end. Not a row another
      // of our accounts holds (§7.1 rule 2): the store moved the purchase there and renewals arrive there. The
      // hold decides, not the holder's state (it may have secured an address since); only this account's own
      // sync with the purchase back clears it.
      await trx
        .updateTable('subscriptions')
        .set({ status: 'expired', will_renew: false })
        .where('user_id', '=', userId)
        .where('store_held_by', 'is', null)
        .where('provider', 'in', ['app_store', 'play_store'])
        .where('status', 'in', LIVE)
        .execute();
      return { ...NOTHING, refunded: false, live: false };
    }

    const rows = await trx
      .selectFrom('subscriptions')
      .selectAll()
      .where((eb) => eb.or([eb('user_id', '=', userId), eb('store_held_by', '=', userId)]))
      .where('provider', 'in', ['app_store', 'play_store'])
      .orderBy('created_at', 'desc')
      .execute();

    const stored = storeStatus(sub, hint);
    const live = stored.status === 'active' || stored.status === 'past_due';
    const state: StoreState = { ...stored, live };
    const purchase = (r: SubscriptionRow) =>
      r.provider === sub.store &&
      ((hint?.originalTransactionId &&
        r.store_original_transaction_id === hint.originalTransactionId) ||
        r.original_purchase_at?.getTime() === sub.originalPurchaseAt.getTime());
    const originalId =
      hint?.originalTransactionId ?? `rc:${sub.productId}:${sub.originalPurchaseAt.getTime()}`;
    // The account's own row first; a held one only when it has none.
    let same =
      rows.find((r) => r.user_id === userId && purchase(r)) ?? rows.find((r) => purchase(r));
    let checked = false;

    if (!same) {
      if (!live) return { ...NOTHING, refunded: state.refunded, live };
      // Transfer (2026-11-24): the same store purchase (one Apple ID / Google account) was recorded
      // for another of our accounts, and RevenueCat moved it to this one (TRANSFER event, or a
      // restore on the other account). The unique key (provider, original transaction) would make
      // the insert below a silent no-op and the app would wait forever.
      const taken = await this.takeOver(trx, userId, sub.store, originalId, sub.originalPurchaseAt);
      if (taken.reowned) {
        const reowned = await this.row(trx, taken.reowned);
        // Never two live contracts (the double-contract rule of a new purchase below): a re-owned purchase
        // next to another live contract of this account is kept as `incomplete` for ops to refund. A live
        // second contract of the same store account (`sub.extra`) is no such contract: as for a new purchase it
        // ends here and `syncExtra` makes it the `incomplete` one right after.
        const { other, extras } = await this.otherLive(trx, userId, reowned.id, sub.extra ?? []);
        if (other) {
          if (reowned.status !== 'withdrawn') {
            await this.writeContract(trx, reowned, sub, hint, state, {
              status: 'incomplete',
              will_renew: sub.willRenew,
            });
          }
          this.logger.error(
            { userId, storeSubscriptionId: reowned.id, otherProvider: other.provider },
            'double subscription: store purchase while another contract is live',
          );
          return { ...NOTHING, refunded: state.refunded, live: false };
        }
        if (extras.length) {
          await trx
            .updateTable('subscriptions')
            .set({ status: 'expired', will_renew: false })
            .where('id', 'in', extras)
            .execute();
        }
        same = reowned;
        checked = true;
      } else if (taken.held) {
        same = await this.row(trx, taken.held);
      }
    }

    if (same) return this.updateSame(trx, userId, same, sub, hint, state, checked);

    // A new store contract. An older store contract of this account ends first (re-purchase).
    await trx
      .updateTable('subscriptions')
      .set({ status: 'expired', will_renew: false })
      .where('user_id', '=', userId)
      .where('provider', 'in', ['app_store', 'play_store'])
      .where('status', 'in', LIVE)
      .execute();
    const other = await trx
      .selectFrom('subscriptions')
      .select(['id', 'provider'])
      .where('user_id', '=', userId)
      .where('status', 'in', LIVE)
      .executeTakeFirst();
    const consent = await this.storeConsent(userId);
    const renewalMode = await this.legalTexts.renewalMode('b2c');
    const status = state.status;
    const row = await trx
      .insertInto('subscriptions')
      .values({
        user_id: userId,
        plan: 'standard',
        // Double subscription (bought on the web and in the store): never two live contracts.
        // The store one is kept as `incomplete` for ops to refund; the app hides the purchase
        // button, so this needs a race or an old app version.
        status: other ? 'incomplete' : status,
        provider: sub.store,
        store_original_transaction_id: originalId,
        store_product_id: sub.productId,
        store_last_transaction_id: hint?.transactionId ?? sub.transactionId,
        store_price_cents: await this.contractPrice(sub),
        ...(sub.trial ? { trial_started_at: sub.periodStart, trial_ends_at: sub.periodEnd } : {}),
        will_renew: sub.willRenew,
        cancel_at_period_end: !sub.willRenew && !sub.lifetime,
        original_purchase_at: sub.originalPurchaseAt,
        current_period_start: sub.periodStart,
        current_period_end: sub.lifetime ? null : sub.periodEnd,
        interval: sub.lifetime ? 'lifetime' : (sub.interval ?? 'year'),
        management_url: sub.managementUrl,
        customer_type: 'b2c',
        renewal_mode: renewalMode,
        contract_no: `PS-${randomCrockford(8)}`,
        sticker_value_cents: await this.billing.stickerValue(),
        withdrawal_notice_version: LEGAL_DOC_VERSION,
        immediate_start_consent_id: consent?.id ?? null,
        withdrawal_waiver_at: consent?.accepted_at ?? null,
        ...(status === 'past_due' ? { past_due_since: sql`now()` } : {}),
      })
      .onConflict((oc) => oc.doNothing())
      .returning(['id', 'status'])
      .executeTakeFirst();
    if (other) {
      this.logger.error(
        { userId, storeSubscriptionId: row?.id, otherProvider: other.provider },
        'double subscription: store purchase while another contract is live',
      );
    }
    return {
      ...NOTHING,
      created: row && row.status !== 'incomplete' ? row.id : null,
      refunded: state.refunded,
      live: Boolean(row && row.status !== 'incomplete'),
    };
  }

  /**
   * The contract of this store purchase gets the store's state. Own row: a hold on it ends (§7.1 rule 4: the
   * customer signed in again and RevenueCat moved the purchase back). Held row: it stays the other account's.
   * `checked`: the double-contract rule was already applied (a re-owned row).
   */
  private async updateSame(
    trx: Db,
    userId: string,
    same: SubscriptionRow,
    sub: StoreSubscriber,
    hint: SyncHint | undefined,
    state: StoreState,
    checked: boolean,
  ): Promise<SyncResult> {
    const own = same.user_id === userId;
    // The first payment after a trial arrives as RENEWAL too; payment@ reports it as the new contract.
    const openTrial = same.trial_ends_at !== null && same.first_paid_at === null;
    const renewal =
      !openTrial &&
      hint?.type === 'RENEWAL' &&
      same.current_period_start?.getTime() !== sub.periodStart.getTime()
        ? same.id
        : null;
    // Never two live contracts: an ended store row only comes back while no other one of its account is live.
    const blocked =
      !checked &&
      state.live &&
      !(LIVE as readonly string[]).includes(same.status) &&
      same.user_id !== null &&
      Boolean(
        await trx
          .selectFrom('subscriptions')
          .select('id')
          .where('user_id', '=', same.user_id)
          .where('id', '<>', same.id)
          .where('status', 'in', LIVE)
          .executeTakeFirst(),
      );
    const releaseHold = own && same.store_held_by !== null;
    if (same.status !== 'withdrawn' && !blocked) {
      await this.writeContract(
        trx,
        same,
        sub,
        hint,
        state,
        releaseHold ? { store_held_by: null } : {},
      );
    } else if (releaseHold) {
      await trx
        .updateTable('subscriptions')
        .set({ store_held_by: null })
        .where('id', '=', same.id)
        .execute();
    }
    if (releaseHold) {
      this.logger.info(
        { userId, subscriptionId: same.id, heldBy: same.store_held_by },
        'store purchase back with its owner: hold released',
      );
    }
    return {
      created: null,
      existing: same.id,
      refunded: state.refunded,
      renewal,
      live: state.live,
      ownedElsewhere: !own,
      ownerId: own ? null : same.user_id,
    };
  }

  /** Writes the store's current state onto a contract row (`overrides` last). */
  private async writeContract(
    trx: Db,
    same: SubscriptionRow,
    sub: StoreSubscriber,
    hint: SyncHint | undefined,
    state: StoreState,
    overrides: { status?: 'incomplete'; will_renew?: boolean; store_held_by?: null },
  ): Promise<void> {
    const { status, refunded, pausedUntil, live } = state;
    await trx
      .updateTable('subscriptions')
      .set({
        status,
        will_renew: sub.willRenew && live,
        cancel_at_period_end: !sub.willRenew && !sub.lifetime,
        current_period_start: sub.periodStart,
        current_period_end: sub.lifetime ? null : sub.periodEnd,
        ...(sub.lifetime
          ? { interval: 'lifetime' as const }
          : sub.interval
            ? { interval: sub.interval }
            : {}),
        // Still the trial (a store may extend it): keep its end. Never turns a paid contract into a trial.
        ...(sub.trial && same.trial_ends_at && !same.first_paid_at
          ? { trial_ends_at: sub.periodEnd }
          : {}),
        store_product_id: sub.productId,
        store_last_transaction_id: hint?.transactionId ?? sub.transactionId,
        store_price_cents: await this.contractPrice(sub),
        management_url: sub.managementUrl,
        ...(hint?.originalTransactionId && same.store_original_transaction_id?.startsWith('rc:')
          ? { store_original_transaction_id: hint.originalTransactionId }
          : {}),
        ...(refunded ? { refunded_at: sql<Date>`coalesce(refunded_at, now())` } : {}),
        ...(status === 'past_due'
          ? { past_due_since: sql<Date>`coalesce(past_due_since, now())` }
          : { past_due_since: null }),
        // A pause is not an end: no canceled_at, and the contract comes back on resume.
        paused_until: pausedUntil,
        ...(!live && !pausedUntil ? { canceled_at: sql<Date>`coalesce(canceled_at, now())` } : {}),
        ...(live && same.paused_until ? { canceled_at: null } : {}),
        ...overrides,
      })
      .where('id', '=', same.id)
      .execute();
    if (live && isPaidPeriod(sub) && overrides.status !== 'incomplete')
      await this.markFirstPayment(trx, same.id, sub, hint);
  }

  /**
   * The first payment after a trial, once per contract: `first_paid_at` guards payment@ and the push, all in
   * the sync's transaction, so a replayed or reordered event changes nothing. No-op without an open trial.
   */
  private async markFirstPayment(
    trx: Db,
    subscriptionId: string,
    sub: StoreSubscriber,
    hint: SyncHint | undefined,
  ): Promise<void> {
    const paid = await trx
      .updateTable('subscriptions')
      .set({ first_paid_at: sql`now()` })
      .where('id', '=', subscriptionId)
      .where('trial_ends_at', 'is not', null)
      .where('first_paid_at', 'is', null)
      .returning('user_id')
      .executeTakeFirst();
    if (!paid?.user_id) return;
    await queuePaymentNotification(trx, {
      eventId: `rc:new:${subscriptionId}`,
      kind: 'subscription',
      userId: paid.user_id,
      subscriptionId,
      amountCents: await this.contractPrice(sub),
      paymentRef: hint?.transactionId ?? sub.transactionId ?? null,
      paidAt: new Date(),
    });
    await trx
      .insertInto('outbox_events')
      .values({ topic: TRIAL_PAID_TOPIC, payload: JSON.stringify({ userId: paid.user_id }) })
      .execute();
  }

  private row(trx: Db, id: string): Promise<SubscriptionRow> {
    return trx
      .selectFrom('subscriptions')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
  }

  /**
   * The account's other live contracts, for the double-contract rule of a re-owned purchase: `other` is one
   * that counts, `extras` are live second contracts of the same store account (`sub.extra`). Those do not
   * count: `syncExtra` makes them the `incomplete` ones right after, exactly as for a new purchase (otherwise
   * both would end up `incomplete` and the account without protection).
   */
  private async otherLive(trx: Db, userId: string, exceptId: string, extras: StoreSubscriber[]) {
    const others = await trx
      .selectFrom('subscriptions')
      .select(['id', 'provider', 'original_purchase_at'])
      .where('user_id', '=', userId)
      .where('id', '<>', exceptId)
      .where('status', 'in', LIVE)
      .execute();
    const extra = (o: (typeof others)[number]) =>
      extras.some(
        (x) =>
          o.provider === x.store &&
          o.original_purchase_at?.getTime() === x.originalPurchaseAt.getTime(),
      );
    return {
      other: others.find((o) => !extra(o)) ?? null,
      extras: others.filter(extra).map((o) => o.id),
    };
  }

  /**
   * The same store purchase (one Apple ID / Google account) is recorded for another of our accounts and
   * RevenueCat moved it to this one (TRANSFER event, or a restore on the other account). The unique key
   * (provider, original transaction) would make an insert a silent no-op. Per found row (pay first, design
   * 2026-12-20 §7.1 and plan decision 1):
   * - the row's account is provisional (no e-mail, merged or not): the row is **re-owned** by this account —
   *   same id, contract number, consent link and confirmation state (Android reinstall P → P′, §8 E3 P → A);
   * - the row's account is verified and this one provisional: the row is only **held** (`store_held_by`); it
   *   is never ended or moved (an existing customer who reinstalled and tapped „Kaufen“ / „Wiederherstellen“);
   * - both verified (2026-11-24, unchanged): the other account's rows end and keep their history under a marked
   *   id; this account gets its own contract.
   * History rows of an earlier verified transfer (`#moved:`) are never held or re-owned. One live contract per
   * account (`subscriptions_one_live_per_user`): a live row re-owned by an account that already has a live one
   * arrives as `incomplete`, and the caller decides which one stays live.
   */
  private async takeOver(
    trx: Db,
    userId: string,
    store: StoreSubscriber['store'],
    originalId: string,
    originalPurchaseAt: Date,
  ): Promise<{ reowned: string | null; held: string | null }> {
    const target = await trx
      .selectFrom('users')
      .select('email')
      .where('id', '=', userId)
      .executeTakeFirst();
    const targetProvisional = target !== undefined && target.email === null;
    const found = await trx
      .selectFrom('subscriptions as s')
      .innerJoin('users as u', 'u.id', 's.user_id')
      .select(['s.id', 's.user_id', 's.status', 's.store_original_transaction_id', 'u.email'])
      .where('s.provider', '=', store)
      .where('s.user_id', '<>', userId)
      .where((eb) =>
        eb.or([
          eb('s.store_original_transaction_id', '=', originalId),
          eb('s.original_purchase_at', '=', originalPurchaseAt),
        ]),
      )
      .orderBy('s.created_at', 'desc')
      .execute();
    const reowned: typeof found = [];
    const held: typeof found = [];
    const moved: typeof found = [];
    let targetLive = false;
    if (found.some((m) => m.email === null)) {
      targetLive = Boolean(
        await trx
          .selectFrom('subscriptions')
          .select('id')
          .where('user_id', '=', userId)
          .where('status', 'in', LIVE)
          .executeTakeFirst(),
      );
    }
    for (const m of found) {
      const contract = !isMovedHistory(m.store_original_transaction_id);
      if (contract && m.email === null) {
        const live = (LIVE as readonly string[]).includes(m.status);
        await trx
          .updateTable('subscriptions')
          .set({
            user_id: userId,
            store_held_by: null,
            ...(live && targetLive ? { status: 'incomplete' as const } : {}),
          })
          .where('id', '=', m.id)
          .execute();
        if (live) targetLive = true;
        reowned.push(m);
      } else if (targetProvisional) {
        if (!contract) continue;
        await trx
          .updateTable('subscriptions')
          .set({ store_held_by: userId })
          .where('id', '=', m.id)
          .execute();
        held.push(m);
      } else {
        const wasLive = (LIVE as readonly string[]).includes(m.status);
        await trx
          .updateTable('subscriptions')
          .set({
            store_original_transaction_id: `${m.store_original_transaction_id ?? originalId}#moved:${m.id}`,
            store_held_by: null,
            ...(wasLive || m.status === 'incomplete'
              ? { status: 'expired', will_renew: false }
              : {}),
          })
          .where('id', '=', m.id)
          .execute();
        moved.push(m);
      }
    }
    const accounts = (rows: typeof found) => [...new Set(rows.map((m) => m.user_id))];
    if (reowned.length) {
      this.logger.info(
        { userId, fromUserIds: accounts(reowned), rows: reowned.length },
        'store purchase re-owned from a provisional account',
      );
    }
    if (held.length) {
      this.logger.warn(
        { userId, ownerIds: accounts(held), rows: held.length },
        'store purchase of an existing account held by a provisional account',
      );
    }
    if (moved.length) {
      this.logger.warn(
        { userId, fromUserIds: accounts(moved), rows: moved.length },
        'store purchase transferred from another account',
      );
    }
    return { reowned: reowned[0]?.id ?? null, held: held[0]?.id ?? null };
  }

  /**
   * A second store contract of the same store account, next to the entitlement's one (e.g. a yearly
   * subscription still renewing after a lifetime purchase). Never two live contracts: while the store
   * keeps it running it is an `incomplete` row that every sync keeps current (period, price) for ops
   * to sort out with the customer; it ends (`expired`) when the store ends it.
   *
   * Pay first (§7.1): a held row (another, verified account's contract) is kept current but never made
   * `incomplete` for this account's contract: for its owner it may be the one live contract. It ends only
   * when the store ends it. A re-owned row is this account's from then on and is treated as its own.
   */
  private async syncExtra(trx: Db, userId: string, x: StoreSubscriber): Promise<void> {
    const { status, refunded } = storeStatus(x, undefined);
    const running = status === 'active' || status === 'past_due';
    const originalId = `rc:${x.productId}:${x.originalPurchaseAt.getTime()}`;
    const found = await trx
      .selectFrom('subscriptions')
      .select(['id', 'status', 'user_id', 'store_held_by'])
      .where((eb) => eb.or([eb('user_id', '=', userId), eb('store_held_by', '=', userId)]))
      .where('provider', '=', x.store)
      .where((eb) =>
        eb.or([
          eb('original_purchase_at', '=', x.originalPurchaseAt),
          eb('store_original_transaction_id', '=', originalId),
        ]),
      )
      .orderBy('created_at', 'desc')
      .execute();
    let row = found.find((r) => r.user_id === userId) ?? found[0];
    let reowned = false;
    const current = {
      will_renew: x.willRenew && running,
      cancel_at_period_end: !x.willRenew,
      current_period_start: x.periodStart,
      current_period_end: x.periodEnd,
      store_product_id: x.productId,
      store_last_transaction_id: x.transactionId,
      store_price_cents: await this.contractPrice(x),
      management_url: x.managementUrl,
      ...(refunded ? { refunded_at: sql<Date>`coalesce(refunded_at, now())` } : {}),
    };
    if (!row) {
      if (!running) return;
      const taken = await this.takeOver(trx, userId, x.store, originalId, x.originalPurchaseAt);
      const takenId = taken.reowned ?? taken.held;
      reowned = taken.reowned !== null;
      if (takenId) {
        row = await trx
          .selectFrom('subscriptions')
          .select(['id', 'status', 'user_id', 'store_held_by'])
          .where('id', '=', takenId)
          .executeTakeFirstOrThrow();
      } else {
        const inserted = await trx
          .insertInto('subscriptions')
          .values({
            user_id: userId,
            plan: 'standard',
            status: 'incomplete',
            provider: x.store,
            store_original_transaction_id: originalId,
            original_purchase_at: x.originalPurchaseAt,
            interval: x.interval ?? 'year',
            ...(x.trial ? { trial_started_at: x.periodStart, trial_ends_at: x.periodEnd } : {}),
            customer_type: 'b2c',
            renewal_mode: await this.legalTexts.renewalMode('b2c'),
            contract_no: `PS-${randomCrockford(8)}`,
            sticker_value_cents: await this.billing.stickerValue(),
            withdrawal_notice_version: LEGAL_DOC_VERSION,
            ...current,
          })
          .onConflict((oc) => oc.doNothing())
          .returning('id')
          .executeTakeFirst();
        this.logDouble(userId, x, inserted?.id ?? null);
        return;
      }
    }
    if (row.status === 'withdrawn') return;
    const ended = {
      status: 'expired' as const,
      canceled_at: sql<Date>`coalesce(canceled_at, now())`,
    };
    if (row.user_id !== userId) {
      // Held: an ended row comes back while its account has no other live contract (as the main contract
      // does; e.g. the owner's own sync ended it before this sync put the hold on it).
      const revive =
        running &&
        row.status === 'expired' &&
        row.user_id !== null &&
        !(await trx
          .selectFrom('subscriptions')
          .select('id')
          .where('user_id', '=', row.user_id)
          .where('status', 'in', LIVE)
          .executeTakeFirst());
      await trx
        .updateTable('subscriptions')
        .set({ ...current, ...(!running ? ended : revive ? { status } : {}) })
        .where('id', '=', row.id)
        .execute();
      return;
    }
    await trx
      .updateTable('subscriptions')
      .set({
        ...current,
        status: running ? 'incomplete' : 'expired',
        ...(!running ? ended : {}),
        ...(row.store_held_by !== null ? { store_held_by: null } : {}),
      })
      .where('id', '=', row.id)
      .execute();
    if (running && (row.status !== 'incomplete' || reowned)) this.logDouble(userId, x, row.id);
  }

  /** For ops: the customer pays a second store contract next to the live one (no personal data). */
  private logDouble(userId: string, x: StoreSubscriber, subscriptionId: string | null) {
    this.logger.error(
      { userId, storeSubscriptionId: subscriptionId, store: x.store, productId: x.productId },
      'double subscription: a second store contract is still running next to the live one',
    );
  }

  /**
   * What follows a committed sync: welcome letter, payment notice, contract confirmation, answer.
   * A held contract (`ownedElsewhere`) is another account's: no letter, no new-contract payment@ and no
   * confirmation from this account's sync (its own sync does that); a renewal and a refund are its owner's.
   */
  private async afterSync(
    userId: string,
    sub: StoreSubscriber | null,
    hint: SyncHint | undefined,
    result: SyncResult,
  ): Promise<StoreSyncStatus> {
    const owner = result.ownerId ?? userId;
    // A NEW subscription (any provider): welcome letter, payment@ and the contract confirmation, once.
    // Also for a live contract whose confirmation is missing (a worker stopped right after the insert).
    let fresh = result.ownedElsewhere ? null : result.created;
    if (!fresh && !result.ownedElsewhere && result.existing && result.live) {
      const sent = await this.db
        .selectFrom('contract_confirmations')
        .select('id')
        .where('subscription_id', '=', result.existing)
        .executeTakeFirst();
      if (!sent) fresh = result.existing;
    }
    if (fresh) {
      await queueWelcomeLetterCheck(this.db, userId);
      // Nothing is paid in a trial: `markFirstPayment` reports the payment when the store has charged.
      if (!(await this.billing.inTrial(userId))) {
        await queuePaymentNotification(this.db, {
          eventId: `rc:new:${fresh}`,
          kind: 'subscription',
          userId,
          subscriptionId: fresh,
          amountCents: sub ? await this.contractPrice(sub) : 0,
          paymentRef: hint?.transactionId ?? sub?.transactionId ?? null,
          paidAt: new Date(),
        });
      }
      await this.billing.sendContractConfirmation(fresh);
    }
    if (result.renewal && hint?.eventId) {
      await queuePaymentNotification(this.db, {
        eventId: `rc:${hint.eventId}`,
        kind: 'renewal',
        userId: owner,
        subscriptionId: result.renewal,
        amountCents: sub ? await this.contractPrice(sub) : await this.billing.storeYearPrice(),
        paymentRef: hint.transactionId ?? sub?.transactionId ?? null,
        paidAt: new Date(),
      });
    }
    // B4: a store refund before personalisation cancels the fulfillment order (nothing is shipped).
    if (result.refunded) await this.orders.cancelUnpersonalized(owner);
    if (hint?.eventId) await this.markProcessed(hint.eventId);
    if (result.ownedElsewhere) return 'owned_elsewhere';
    return result.live ? 'active' : 'pending';
  }

  /**
   * Queues `promo.match` for a new purchase and `promo.refund` for a refund. Never throws: a coupon problem
   * must not fail, delay or repeat the sync (the purchase and the entitlement are already committed).
   * No match for a held contract (another account's purchase, not this account's coupon).
   */
  private async queuePromo(
    userId: string,
    hint: SyncHint | undefined,
    result: Pick<SyncResult, 'created' | 'existing' | 'refunded' | 'ownedElsewhere'>,
  ): Promise<void> {
    const subscriptionId = result.created ?? result.existing;
    if (!subscriptionId) return;
    const events: { topic: string; payload: string }[] = [];
    if (hint?.purchase && !result.ownedElsewhere) {
      events.push({
        topic: PROMO_MATCH_TOPIC,
        payload: JSON.stringify({ subscriptionId, userId, ...hint.purchase }),
      });
    }
    if (result.refunded) {
      events.push({ topic: PROMO_REFUND_TOPIC, payload: JSON.stringify({ subscriptionId }) });
    }
    if (!events.length) return;
    try {
      await this.db.insertInto('outbox_events').values(events).execute();
    } catch (err) {
      this.logger.error({ err: String(err) }, 'promo outbox insert failed');
    }
  }
}
