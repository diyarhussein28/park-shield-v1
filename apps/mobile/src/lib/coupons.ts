import * as Clipboard from 'expo-clipboard';
import { Platform } from 'react-native';
import Purchases, { PRODUCT_CATEGORY } from 'react-native-purchases';
import { ApiError, api } from './api';
import { loginPurchases } from './purchases';

/**
 * Store coupons in the app (docs/superpowers/specs/2026-12-09-store-coupons-design.md §11). The server
 * checks the code and reserves a slot (`/v1/billing/promo/check`); the purchase itself is a normal store
 * purchase: Android buys the coupon's Play offer / product, iOS copies Apple's offer code and opens
 * Apple's redemption sheet. The result reaches our server through the RevenueCat sync, as before.
 */
export type CouponTerm = 'year' | 'lifetime';

export type CouponOffer = {
  term: CouponTerm;
  priceCents: number;
  renewalCents: number | null;
} & (
  | {
      platform: 'android';
      android: { kind: 'option'; tag: string } | { kind: 'product'; productId: string };
    }
  | { platform: 'ios'; ios: { appleCode: string } }
);

export interface CouponCheck {
  code: string;
  pct: number;
  reservedUntil: string;
  offers: CouponOffer[];
}

export const COUPON_ERRORS = [
  'promo_invalid',
  'promo_expired',
  'promo_not_yet_valid',
  'promo_inactive',
  'promo_exhausted',
  'promo_used',
  'promo_not_new_customer',
  'promo_unavailable',
] as const;
export type CouponErrorCode = (typeof COUPON_ERRORS)[number];

/** The text key for an error of `checkCoupon`, or null when it is not a coupon error. */
export function couponErrorKey(err: unknown): CouponErrorCode | null {
  const code = err instanceof ApiError ? err.body?.error : undefined;
  return (COUPON_ERRORS as readonly string[]).includes(code ?? '')
    ? (code as CouponErrorCode)
    : null;
}

const platform = () => (Platform.OS === 'ios' ? 'ios' : 'android');

/** Checks the code and reserves a slot; throws `ApiError` (`error` = a PromoError code, `already_subscribed`). */
export const checkCoupon = (code: string): Promise<CouponCheck> =>
  api<CouponCheck>('/v1/billing/promo/check', {
    body: { code: code.trim(), platform: platform() },
  });

/** Gives the reservation back (best effort: it expires after 30 minutes anyway). Never throws. */
export async function releaseCoupon(code: string): Promise<void> {
  try {
    await api('/v1/billing/promo/release', { body: { code } });
  } catch {
    // the reservation expires on its own
  }
}

const cancelled = (err: unknown) => {
  const e = err as { userCancelled?: boolean | null; code?: string };
  return Boolean(
    e?.userCancelled || e?.code === Purchases.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR,
  );
};

/** Android: the yearly product's subscription option carrying the coupon's tag. */
async function yearOption(tag: string) {
  const [product] = await Purchases.getProducts(
    ['parkshield_yearly'],
    PRODUCT_CATEGORY.SUBSCRIPTION,
  );
  const option = product?.subscriptionOptions?.find((o) => o.tags.includes(tag));
  if (!option) throw new Error('coupon_option_missing');
  return option;
}

async function lifetimeProduct(productId: string) {
  const [product] = await Purchases.getProducts([productId], PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  if (!product) throw new Error('coupon_product_missing');
  return product;
}

/**
 * The store's own price of an Android offer (Play rounds prices, so it is never calculated): the first
 * pricing phase of the option (the discounted first year), or the product's price. `cents` feeds the
 * Lifetime comparison („nur X € mehr“), which must use what Play charges (review Minor 9).
 */
export async function storePriceInfo(
  offer: CouponOffer,
): Promise<{ text: string; cents: number } | null> {
  if (offer.platform !== 'android') return null;
  try {
    if (offer.android.kind === 'option') {
      const price = (await yearOption(offer.android.tag)).pricingPhases[0]?.price;
      return price
        ? { text: price.formatted, cents: Math.round(price.amountMicros / 10_000) }
        : null;
    }
    const product = await lifetimeProduct(offer.android.productId);
    return { text: product.priceString, cents: Math.round(product.price * 100) };
  } catch {
    return null;
  }
}

/** The store's own price string of an Android offer (see `storePriceInfo`). */
export async function storePriceOf(offer: CouponOffer): Promise<string | null> {
  return (await storePriceInfo(offer))?.text ?? null;
}

/** iOS: Apple's offer code to the clipboard (shown and pasted by the customer in Apple's sheet). */
export const copyAppleCode = (appleCode: string) => Clipboard.setStringAsync(appleCode);

/**
 * Buys the coupon's offer. Android opens the store sheet of the coupon's option / product; iOS copies the
 * Apple code and opens Apple's code redemption sheet ('sheet_opened': the result arrives through the sync).
 */
export async function buyCoupon(
  offer: CouponOffer,
  appUserId: string,
): Promise<'purchased' | 'canceled' | 'sheet_opened'> {
  await loginPurchases(appUserId);
  try {
    if (offer.platform === 'ios') {
      await Clipboard.setStringAsync(offer.ios.appleCode);
      await Purchases.presentCodeRedemptionSheet();
      return 'sheet_opened';
    }
    if (offer.android.kind === 'option') {
      await Purchases.purchaseSubscriptionOption(await yearOption(offer.android.tag));
    } else {
      await Purchases.purchaseStoreProduct(await lifetimeProduct(offer.android.productId));
    }
    return 'purchased';
  } catch (err) {
    if (cancelled(err)) return 'canceled';
    throw err;
  }
}

/**
 * iOS after Apple's code sheet: hands the store's transactions to RevenueCat before the server checks it.
 * The redemption happens in Apple's sheet, outside a purchase call of the SDK, so without this RevenueCat
 * may learn of it only at the next app start (the PoC did the same; 2026-12-10 device test). Unlike
 * „Käufe wiederherstellen“ it never asks for the Apple Account password. Errors are ignored: the server
 * sync after it still answers.
 */
export async function syncAppleRedemption(appUserId: string): Promise<void> {
  if (Platform.OS !== 'ios') return;
  try {
    await loginPurchases(appUserId);
    await Purchases.syncPurchases();
  } catch {
    // the server sync decides
  }
}

/** A coupon from a link (`/app/gutschein/<code>`), kept in memory until the paywall picks it up. */
let pending: string | null = null;
export const setPendingCoupon = (code: string) => {
  pending = code.trim() || null;
};
/** Like `setPendingCoupon`, but never overrides one already pending (a partner link wins). */
export const setDefaultCoupon = (code: string) => {
  if (pending === null) pending = code.trim() || null;
};
export const takePendingCoupon = (): string | null => {
  const code = pending;
  pending = null;
  return code;
};

/**
 * Christmas 2026/27 campaign (owner decision 2026-12-22): 25 % off, applied automatically on the
 * paywall — nobody types a code. Needs a matching store coupon `WEIHNACHT25` created in ops (25 %,
 * yearly + Lifetime) with the kill switch `promo.store_enabled` on; without it the silent check
 * fails and the paywall just shows the normal prices (the banner still shows while the campaign runs,
 * since it is a date, not a server read).
 */
export const CHRISTMAS_PROMO = { code: 'WEIHNACHT25', pct: 25 } as const;
const CHRISTMAS_START = new Date('2026-12-23T00:00:00+01:00');
const CHRISTMAS_END = new Date('2027-01-02T00:00:00+01:00');
export const christmasPromoActive = (now = new Date()) =>
  now >= CHRISTMAS_START && now < CHRISTMAS_END;
