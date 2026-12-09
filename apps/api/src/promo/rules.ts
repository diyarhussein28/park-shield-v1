// Pure rules of the store coupons (no database, no Nest). Spec: docs/superpowers/specs/2026-12-09-store-coupons-design.md

export type Term = 'year' | 'lifetime';
export type Platform = 'ios' | 'android';
export type PromoError =
  | 'promo_invalid'
  | 'promo_expired'
  | 'promo_not_yet_valid'
  | 'promo_inactive'
  | 'promo_exhausted'
  | 'promo_used'
  | 'promo_not_new_customer'
  | 'promo_unavailable';

export const STORE_CODE_RE = /^[A-Z0-9]{3,40}$/;

export function normalizeCode(raw: string): string {
  return raw.replace(/\s+/g, '').toUpperCase();
}

export interface CouponState {
  channel: 'stripe' | 'store';
  active: boolean;
  validFrom: Date | null;
  validUntil: Date | null;
  maxRedemptions: number;
  /** Redemptions plus live reservations of other users. */
  taken: number;
  terms: Term[];
  newCustomersOnly: boolean;
  onePerCustomer: boolean;
}

export interface CustomerState {
  hasPaidPlan: boolean;
  redeemedThis: boolean;
}

export function evaluateCoupon(
  c: CouponState | null,
  who: CustomerState,
  enabledTerms: Term[],
  storeEnabled: boolean,
  now: Date,
): { ok: true; terms: Term[] } | { ok: false; error: PromoError } {
  if (!c || c.channel !== 'store') return { ok: false, error: 'promo_invalid' };
  if (!storeEnabled) return { ok: false, error: 'promo_unavailable' };
  if (!c.active) return { ok: false, error: 'promo_inactive' };
  if (c.validFrom && now < c.validFrom) return { ok: false, error: 'promo_not_yet_valid' };
  if (c.validUntil && now >= c.validUntil) return { ok: false, error: 'promo_expired' };
  if (c.onePerCustomer && who.redeemedThis) return { ok: false, error: 'promo_used' };
  if (c.newCustomersOnly && who.hasPaidPlan) return { ok: false, error: 'promo_not_new_customer' };
  // Every store coupon has a limit: 0 (or a missing one) means nothing left, never unlimited.
  if (c.taken >= c.maxRedemptions) {
    return { ok: false, error: 'promo_exhausted' };
  }
  const terms = c.terms.filter((t) => enabledTerms.includes(t));
  if (terms.length === 0) return { ok: false, error: 'promo_unavailable' };
  return { ok: true, terms };
}

/** What we receive from the store: net of VAT and of the store's fee. */
export function proceedsCents(amountCents: number, vatPct: number, storeFeePct: number): number {
  return Math.round((amountCents / (1 + vatPct / 100)) * (1 - storeFeePct / 100));
}

export function commissionCents(proceeds: number, commissionPct: number | null): number {
  if (commissionPct === null) return 0;
  return Math.round((proceeds * commissionPct) / 100);
}

export const APPLE_BATCH_SIZES = [
  500, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 15000, 20000, 25000,
] as const;

/** Smallest allowed size >= wanted that fits the quota, else the largest that fits, else null. */
export function appleBatch(wanted: number, quotaLeft: number): number | null {
  const fit = APPLE_BATCH_SIZES.filter((s) => s <= quotaLeft);
  if (fit.length === 0) return null;
  const up = fit.find((s) => s >= wanted);
  return up ?? fit[fit.length - 1]!;
}

export function needsTopUp(numberOfCodes: number, used: number, ratioPct: number): boolean {
  return used >= (numberOfCodes * ratioPct) / 100;
}

export function quarterOf(d: Date): string {
  return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`;
}

export interface TierRow {
  term: Term;
  pct: number;
  enabled: boolean;
  appleOfferName: string;
  playOfferId: string | null;
  playProductId: string | null;
}

/** Which tier a store purchase belongs to. Disabled tiers still match: a purchase is a fact. */
export function tierOfPurchase(
  p: { store: 'app_store' | 'play_store'; productId: string; offerCode: string | null },
  tiers: TierRow[],
): { term: Term; pct: number } | null {
  let hit: TierRow | undefined;
  if (p.store === 'play_store') {
    hit =
      (p.offerCode
        ? tiers.find(
            (t) =>
              t.playOfferId !== null &&
              t.playOfferId === p.offerCode &&
              p.productId.startsWith('parkshield_yearly'),
          )
        : undefined) ??
      tiers.find((t) => t.playProductId !== null && t.playProductId === p.productId);
  } else if (p.offerCode) {
    hit = tiers.find((t) => t.appleOfferName === p.offerCode);
  }
  return hit ? { term: hit.term, pct: hit.pct } : null;
}

export interface ReservationRow {
  id: string;
  promoCodeId: string;
  term: Term;
  platform: Platform;
  pct: number;
  createdAt: Date;
  expiresAt: Date;
  status: 'reserved' | 'released' | 'purchased';
}

/** `created_at` is database time and the purchase time is store time: allowed difference (review Minor 2). */
export const CLOCK_SKEW_MS = 2 * 60_000;

/** The newest still-claimable reservation that explains a purchase made at purchasedAt. */
export function pickReservation(
  rows: ReservationRow[],
  want: { term: Term; pct: number; platform: Platform },
  purchasedAt: Date,
  graceMinutes: number,
): ReservationRow | null {
  const graceMs = graceMinutes * 60_000;
  let best: ReservationRow | null = null;
  for (const r of rows) {
    if (r.term !== want.term || r.pct !== want.pct || r.platform !== want.platform) continue;
    if (r.status !== 'reserved' && r.status !== 'released') continue;
    if (r.createdAt.getTime() > purchasedAt.getTime() + CLOCK_SKEW_MS) continue;
    if (purchasedAt.getTime() > r.expiresAt.getTime() + graceMs) continue;
    if (!best || r.createdAt > best.createdAt) best = r;
  }
  return best;
}
