import type { Redis } from 'ioredis';
import {
  StoreApiError,
  type StoreBilling,
  type StoreProvider,
  type StoreSubscriber,
} from './ports';

interface RcSubscription {
  expires_date: string | null;
  purchase_date: string;
  original_purchase_date: string;
  store: string;
  is_sandbox: boolean;
  /** `normal`, `trial`, `intro` or `prepaid`: the only proof that a period was a free trial. */
  period_type?: string | null;
  unsubscribe_detected_at: string | null;
  billing_issues_detected_at: string | null;
  /** Google Play only: a paused subscription resumes on this date. */
  auto_resume_date?: string | null;
  refunded_at?: string | null;
  store_transaction_id?: string | null;
  /** The price the store charged, e.g. `{ amount: 19.99, currency: 'EUR' }`. */
  price?: { amount: number; currency: string } | null;
}

/** A one-time purchase (the lifetime plan, a non-consumable product). */
interface RcNonSubscription {
  id?: string;
  purchase_date: string;
  original_purchase_date?: string;
  store: string;
  is_sandbox: boolean;
  store_transaction_id?: string | null;
  refunded_at?: string | null;
  price?: { amount: number; currency: string } | null;
}

interface RcSubscriberResponse {
  subscriber: {
    entitlements: Record<string, { product_identifier: string; expires_date: string | null }>;
    subscriptions: Record<string, RcSubscription>;
    non_subscriptions?: Record<string, RcNonSubscription[]>;
    management_url: string | null;
  };
}

const toDate = (v: string | null | undefined) => (v ? new Date(v) : null);

/** RevenueCat `store` → our provider; Stripe/Amazon/promotional purchases are not store purchases. */
export function storeProvider(
  store: string | null | undefined,
  allowTestStore = false,
): StoreProvider | null {
  // Webhooks say `APP_STORE`, the REST API v1 says `app_store`: compare case-insensitively.
  const s = (store ?? '').toUpperCase();
  if (s === 'APP_STORE' || s === 'MAC_APP_STORE') return 'app_store';
  if (s === 'PLAY_STORE') return 'play_store';
  // RevenueCat's Test Store (sandbox without App Store Connect): only on test environments.
  if (allowTestStore && s === 'TEST_STORE') return 'app_store';
  return null;
}

/** `parkshield_monthly` (both stores; Play may append the base plan: `parkshield_monthly:monthly`). */
export const productInterval = (productId: string): 'year' | 'month' =>
  productId.split(':')[0] === 'parkshield_monthly' ? 'month' : 'year';

/** Maps the v1 subscriber object to the ParkShield entitlement (pure, unit-tested). */
export function parseSubscriber(
  appUserId: string,
  body: RcSubscriberResponse,
  entitlementId: string,
  allowTestStore = false,
): StoreSubscriber | null {
  const ent = body.subscriber.entitlements[entitlementId];
  if (!ent) return null;
  const eur = (p: { amount: number; currency: string } | null | undefined) =>
    p && p.currency.toUpperCase() === 'EUR' && Number.isFinite(p.amount)
      ? Math.round(p.amount * 100)
      : null;
  // Lifetime plan (2026-11-26): a non-consumable product; the entitlement never expires.
  const once = body.subscriber.non_subscriptions?.[ent.product_identifier]?.at(-1);
  if (once && !body.subscriber.subscriptions[ent.product_identifier]) {
    const store = storeProvider(once.store, allowTestStore);
    if (!store) return null;
    const purchased = new Date(once.original_purchase_date ?? once.purchase_date);
    const lifetime: StoreSubscriber = {
      appUserId,
      store,
      productId: ent.product_identifier,
      transactionId: once.store_transaction_id ?? once.id ?? null,
      originalPurchaseAt: purchased,
      periodStart: purchased,
      periodEnd: purchased,
      willRenew: false,
      lifetime: true,
      autoResumeAt: null,
      billingIssueAt: null,
      refundedAt: toDate(once.refunded_at),
      managementUrl: null,
      sandbox: once.is_sandbox,
      priceCents: eur(once.price),
    };
    return withExtra(lifetime, appUserId, body, ent.product_identifier, allowTestStore);
  }
  const sub = body.subscriber.subscriptions[ent.product_identifier];
  if (!sub) return null;
  const main = subscriptionOf(appUserId, ent.product_identifier, sub, body, allowTestStore, ent);
  return main && withExtra(main, appUserId, body, ent.product_identifier, allowTestStore);
}

/** One auto-renewing store subscription of the subscriber (pure). */
function subscriptionOf(
  appUserId: string,
  productId: string,
  sub: RcSubscription,
  body: RcSubscriberResponse,
  allowTestStore: boolean,
  ent?: { expires_date: string | null },
): StoreSubscriber | null {
  const store = storeProvider(sub.store, allowTestStore);
  if (!store) return null;
  return {
    appUserId,
    store,
    productId,
    transactionId: sub.store_transaction_id ?? null,
    originalPurchaseAt: new Date(sub.original_purchase_date),
    periodStart: new Date(sub.purchase_date),
    periodEnd: toDate(sub.expires_date ?? ent?.expires_date) ?? new Date(sub.purchase_date),
    willRenew: !sub.unsubscribe_detected_at,
    interval: productInterval(productId),
    trial: sub.period_type?.toLowerCase() === 'trial',
    autoResumeAt: toDate(sub.auto_resume_date),
    billingIssueAt: toDate(sub.billing_issues_detected_at),
    refundedAt: toDate(sub.refunded_at),
    managementUrl: body.subscriber.management_url,
    sandbox: sub.is_sandbox,
    priceCents:
      sub.price && sub.price.currency.toUpperCase() === 'EUR' && Number.isFinite(sub.price.amount)
        ? Math.round(sub.price.amount * 100)
        : null,
  };
}

/** Adds the store account's other subscriptions (not the entitlement's product) as `extra`. */
function withExtra(
  main: StoreSubscriber,
  appUserId: string,
  body: RcSubscriberResponse,
  entitled: string,
  allowTestStore: boolean,
): StoreSubscriber {
  const extra = Object.entries(body.subscriber.subscriptions)
    .filter(([productId]) => productId !== entitled)
    .map(([productId, s]) => subscriptionOf(appUserId, productId, s, body, allowTestStore))
    .filter((x): x is StoreSubscriber => x !== null);
  return extra.length ? { ...main, extra } : main;
}

/**
 * RevenueCat REST API v1. Only the app user id (our user UUID) goes out; RevenueCat gets no e-mail,
 * name or other attributes from us (docs/billing-unified.md, LEGAL_REVIEW.md §12).
 */
export class RevenueCatStore implements StoreBilling {
  constructor(
    private readonly secretKey: string,
    private readonly entitlementId: string,
    private readonly allowTestStore = false,
  ) {}

  async getSubscriber(appUserId: string): Promise<StoreSubscriber | null> {
    const res = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
      {
        headers: { Authorization: `Bearer ${this.secretKey}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      },
    );
    // v1 is get-or-create: an id RevenueCat never saw comes back as a new, empty customer (200, no entitlement →
    // null), so 404 is rare. Acceptable for the pay-first clean-up, which deletes that customer in the same run
    // (RevenueCatCleanupService); a server-side read never triggers a store transfer (rule A1 is about devices).
    if (!res.ok) {
      await discard(res);
      if (res.status === 404) return null;
      throw new StoreApiError(res.status);
    }
    return parseSubscriber(
      appUserId,
      (await res.json()) as RcSubscriberResponse,
      this.entitlementId,
      this.allowTestStore,
    );
  }

  /** REST v1 „Delete a customer“ with the secret key; 404 = already gone (a retry after it went through). */
  async deleteSubscriber(appUserId: string): Promise<void> {
    const res = await fetch(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${this.secretKey}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(10_000),
      },
    );
    await discard(res);
    if (res.ok || res.status === 404) return;
    throw new StoreApiError(res.status);
  }
}

/** Releases an unread response body, so the connection goes back to the pool. */
async function discard(res: Response): Promise<void> {
  await res.body?.cancel().catch(() => undefined);
}

const fakeKey = (appUserId: string) => `dev:store:${appUserId}`;
/** Ids the fake deleted, oldest first (tests read them with `deleted()`). */
const FAKE_DELETED_KEY = 'dev:store-deleted';

/**
 * Local stand-in while REVENUECAT_SECRET_KEY is empty: subscribers live in Valkey (shared by API and
 * worker), set by tests through `set()`.
 */
export class FakeStore implements StoreBilling {
  constructor(private readonly valkey: Redis) {}

  async set(appUserId: string, subscriber: StoreSubscriber | null): Promise<void> {
    if (!subscriber) await this.valkey.del(fakeKey(appUserId));
    else await this.valkey.set(fakeKey(appUserId), JSON.stringify(subscriber), 'EX', 86_400);
  }

  /** Forgets the subscriber and records the id (an unknown id is fine, as RevenueCat's 404). */
  async deleteSubscriber(appUserId: string): Promise<void> {
    await this.valkey
      .multi()
      .del(fakeKey(appUserId))
      .rpush(FAKE_DELETED_KEY, appUserId)
      .expire(FAKE_DELETED_KEY, 86_400)
      .exec();
  }

  /** Every id `deleteSubscriber` was called with, in order. */
  async deleted(): Promise<string[]> {
    return this.valkey.lrange(FAKE_DELETED_KEY, 0, -1);
  }

  async getSubscriber(appUserId: string): Promise<StoreSubscriber | null> {
    const raw = await this.valkey.get(fakeKey(appUserId));
    if (!raw) return null;
    const revive = (s: Record<string, unknown>): StoreSubscriber => {
      const d = (k: string) => (s[k] ? new Date(String(s[k])) : null);
      return {
        ...(s as unknown as StoreSubscriber),
        originalPurchaseAt: d('originalPurchaseAt')!,
        periodStart: d('periodStart')!,
        periodEnd: d('periodEnd')!,
        billingIssueAt: d('billingIssueAt'),
        refundedAt: d('refundedAt'),
        autoResumeAt: d('autoResumeAt'),
        priceCents: typeof s.priceCents === 'number' ? s.priceCents : null,
        ...(Array.isArray(s.extra)
          ? { extra: (s.extra as Record<string, unknown>[]).map((x) => revive(x)) }
          : {}),
      };
    };
    return revive(JSON.parse(raw) as Record<string, unknown>);
  }
}
