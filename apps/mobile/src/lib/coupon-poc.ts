import { Linking, Platform } from 'react-native';
import Purchases, {
  PRODUCT_CATEGORY,
  type PurchasesStoreProduct,
  type SubscriptionOption,
} from 'react-native-purchases';
import { API_URL } from './config';
import { loginPurchases } from './purchases';

/**
 * Store coupons proof of concept (docs/superpowers/specs/2026-12-09-store-coupons-design.md §13, P2).
 * Test builds only: the hidden screen /coupon-poc exists only while the app talks to the test server
 * (preview builds) or runs in development. Store builds point to park-shield.de and never show it.
 */
export const couponPocEnabled = (): boolean =>
  (typeof __DEV__ !== 'undefined' && __DEV__) || /(^|\/\/)test\.park-shield\.de/.test(API_URL);

/** App Store app id of ParkShield (App Store Connect), used by Apple's offer-code redemption page. */
export const APP_STORE_APP_ID = '6838108115';

export const COUPON_TAG = 'ps-coupon-25';
export const LIFETIME_C25 = 'parkshield_lifetime_c25';

export interface PocOption {
  option: SubscriptionOption;
  label: string;
}

/** Android: every subscription option of the yearly product (base plan + offers) with tags and prices. */
export async function yearlyOptions(): Promise<PocOption[]> {
  const [product] = await Purchases.getProducts(
    ['parkshield_yearly'],
    PRODUCT_CATEGORY.SUBSCRIPTION,
  );
  return (product?.subscriptionOptions ?? []).map((option) => ({
    option,
    label: [
      option.id,
      option.tags.length ? `tags: ${option.tags.join(', ')}` : 'no tags',
      option.pricingPhases
        .map((p) => `${p.price.formatted} / ${p.billingPeriod.value} ${p.billingPeriod.unit}`)
        .join(' → '),
    ].join(' · '),
  }));
}

/** Android: the discounted Lifetime product of tier 25 (one-time, same entitlement). */
export async function lifetimeCoupon(): Promise<PurchasesStoreProduct | null> {
  const [product] = await Purchases.getProducts([LIFETIME_C25], PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  return product ?? null;
}

export async function buyOption(option: SubscriptionOption, userId: string): Promise<void> {
  await loginPurchases(userId);
  await Purchases.purchaseSubscriptionOption(option);
}

export async function buyProduct(product: PurchasesStoreProduct, userId: string): Promise<void> {
  await loginPurchases(userId);
  await Purchases.purchaseStoreProduct(product);
}

/** iOS: Apple's own redemption page for an offer code (custom or one-time code). */
export function openAppleRedemption(code: string): Promise<void> {
  const clean = code.trim().toUpperCase();
  return Linking.openURL(
    `https://apps.apple.com/redeem?ctx=offercodes&id=${APP_STORE_APP_ID}&code=${encodeURIComponent(clean)}`,
  );
}

/** iOS: the system sheet for offer codes (also takes sandbox codes in TestFlight). */
export async function presentAppleSheet(userId: string): Promise<void> {
  if (Platform.OS !== 'ios') return;
  await loginPurchases(userId);
  await Purchases.presentCodeRedemptionSheet();
}

/** What the store says this user has now (after a purchase or redemption). */
export async function entitlementSummary(userId: string): Promise<string> {
  await loginPurchases(userId);
  await Purchases.syncPurchases().catch(() => undefined);
  const info = await Purchases.getCustomerInfo();
  const active = Object.values(info.entitlements.active).map(
    (e) => `${e.identifier}: ${e.productIdentifier}${e.willRenew ? ' (renews)' : ''}`,
  );
  return active.length ? active.join('\n') : 'no active entitlement';
}
