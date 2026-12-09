import { describe, expect, it } from 'vitest';
import {
  appleBatch,
  commissionCents,
  evaluateCoupon,
  needsTopUp,
  normalizeCode,
  pickReservation,
  proceedsCents,
  quarterOf,
  STORE_CODE_RE,
  tierOfPurchase,
  type CouponState,
  type CustomerState,
  type ReservationRow,
  type TierRow,
} from './rules';

const now = new Date('2026-12-09T12:00:00Z');
const tomorrow = new Date('2026-12-10T12:00:00Z');
const c: CouponState = {
  channel: 'store',
  active: true,
  validFrom: null,
  validUntil: null,
  maxRedemptions: 100,
  taken: 0,
  terms: ['year'],
  newCustomersOnly: false,
  onePerCustomer: true,
};
const who: CustomerState = { hasPaidPlan: false, redeemedThis: false };
const err = (error: string) => ({ ok: false, error });

describe('normalizeCode', () => {
  it('trims, removes spaces, upper-cases', () => {
    expect(normalizeCode(' alex 25 ')).toBe('ALEX25');
    expect(STORE_CODE_RE.test('ALEX25')).toBe(true);
    expect(STORE_CODE_RE.test('AB')).toBe(false);
  });
});

describe('evaluateCoupon', () => {
  it('null is invalid', () => {
    expect(evaluateCoupon(null, who, ['year'], true, now)).toEqual(err('promo_invalid'));
  });
  it('stripe channel is invalid', () => {
    expect(evaluateCoupon({ ...c, channel: 'stripe' }, who, ['year'], true, now)).toEqual(
      err('promo_invalid'),
    );
  });
  it('store disabled is unavailable', () => {
    expect(evaluateCoupon(c, who, ['year'], false, now)).toEqual(err('promo_unavailable'));
  });
  it('inactive', () => {
    expect(evaluateCoupon({ ...c, active: false }, who, ['year'], true, now)).toEqual(
      err('promo_inactive'),
    );
  });
  it('not yet valid', () => {
    expect(evaluateCoupon({ ...c, validFrom: tomorrow }, who, ['year'], true, now)).toEqual(
      err('promo_not_yet_valid'),
    );
  });
  it('end is exclusive', () => {
    expect(evaluateCoupon({ ...c, validUntil: now }, who, ['year'], true, now)).toEqual(
      err('promo_expired'),
    );
  });
  it('start is inclusive', () => {
    expect(evaluateCoupon({ ...c, validFrom: now }, who, ['year'], true, now).ok).toBe(true);
  });
  it('already redeemed', () => {
    expect(evaluateCoupon(c, { ...who, redeemedThis: true }, ['year'], true, now)).toEqual(
      err('promo_used'),
    );
  });
  it('redeemed but not one per customer is ok', () => {
    expect(
      evaluateCoupon(
        { ...c, onePerCustomer: false },
        { ...who, redeemedThis: true },
        ['year'],
        true,
        now,
      ).ok,
    ).toBe(true);
  });
  it('new customers only', () => {
    expect(
      evaluateCoupon(
        { ...c, newCustomersOnly: true },
        { ...who, hasPaidPlan: true },
        ['year'],
        true,
        now,
      ),
    ).toEqual(err('promo_not_new_customer'));
  });
  it('exhausted', () => {
    // A limit of 0 is never "unlimited" (review Minor 5): every store coupon has a limit.
    expect(evaluateCoupon({ ...c, maxRedemptions: 0, taken: 0 }, who, ['year'], true, now)).toEqual(
      err('promo_exhausted'),
    );
    expect(evaluateCoupon({ ...c, maxRedemptions: 5, taken: 5 }, who, ['year'], true, now)).toEqual(
      err('promo_exhausted'),
    );
  });
  it('no enabled term is unavailable', () => {
    expect(evaluateCoupon({ ...c, terms: ['lifetime'] }, who, ['year'], true, now)).toEqual(
      err('promo_unavailable'),
    );
  });
  it('intersects terms with enabled terms', () => {
    expect(evaluateCoupon({ ...c, terms: ['year', 'lifetime'] }, who, ['year'], true, now)).toEqual(
      { ok: true, terms: ['year'] },
    );
  });
});

describe('money', () => {
  it('proceedsCents', () => {
    expect(proceedsCents(1499, 19, 15)).toBe(1071);
    expect(proceedsCents(2999, 19, 15)).toBe(2142);
  });
  it('commissionCents', () => {
    expect(commissionCents(1071, 20)).toBe(214);
    expect(commissionCents(1071, null)).toBe(0);
  });
});

describe('apple batches', () => {
  it('appleBatch', () => {
    expect(appleBatch(1000, 10000)).toBe(1000);
    expect(appleBatch(1200, 10000)).toBe(1500);
    expect(appleBatch(1000, 700)).toBe(500);
    expect(appleBatch(1000, 400)).toBeNull();
  });
  it('needsTopUp', () => {
    expect(needsTopUp(1000, 799, 80)).toBe(false);
    expect(needsTopUp(1000, 800, 80)).toBe(true);
  });
  it('quarterOf uses UTC', () => {
    expect(quarterOf(new Date('2026-12-09T20:00:00Z'))).toBe('2026-Q4');
    expect(quarterOf(new Date('2026-03-31T23:59:59Z'))).toBe('2026-Q1');
    expect(quarterOf(new Date('2026-04-01T00:00:00Z'))).toBe('2026-Q2');
  });
});

const tiers: TierRow[] = [
  {
    term: 'year',
    pct: 25,
    enabled: true,
    appleOfferName: 'Coupon 25 Annual',
    playOfferId: 'coupon-25',
    playProductId: null,
  },
  {
    term: 'lifetime',
    pct: 25,
    enabled: false,
    appleOfferName: 'Coupon 25 Lifetime',
    playOfferId: null,
    playProductId: 'parkshield_lifetime_c25',
  },
];

describe('tierOfPurchase', () => {
  it('Play yearly offer', () => {
    expect(
      tierOfPurchase(
        { store: 'play_store', productId: 'parkshield_yearly:yearly', offerCode: 'coupon-25' },
        tiers,
      ),
    ).toEqual({ term: 'year', pct: 25 });
  });
  it('Play lifetime product (disabled tier still matches)', () => {
    expect(
      tierOfPurchase(
        { store: 'play_store', productId: 'parkshield_lifetime_c25', offerCode: null },
        tiers,
      ),
    ).toEqual({ term: 'lifetime', pct: 25 });
  });
  it('Apple offer code', () => {
    expect(
      tierOfPurchase(
        { store: 'app_store', productId: 'parkshield_yearly', offerCode: 'Coupon 25 Annual' },
        tiers,
      ),
    ).toEqual({ term: 'year', pct: 25 });
  });
  it('no offer is null', () => {
    expect(
      tierOfPurchase(
        { store: 'app_store', productId: 'parkshield_yearly', offerCode: null },
        tiers,
      ),
    ).toBeNull();
    expect(
      tierOfPurchase(
        { store: 'play_store', productId: 'parkshield_yearly:yearly', offerCode: null },
        tiers,
      ),
    ).toBeNull();
  });
});

describe('pickReservation', () => {
  const t = (m: number) => new Date(Date.UTC(2026, 11, 9, 12, m));
  const row = (o: Partial<ReservationRow>): ReservationRow => ({
    id: 'r',
    promoCodeId: 'p',
    term: 'year',
    platform: 'ios',
    pct: 25,
    createdAt: t(0),
    expiresAt: t(30),
    status: 'reserved',
    ...o,
  });
  const want = { term: 'year' as const, pct: 25, platform: 'ios' as const };

  it('picks the newest matching row', () => {
    const rows = [row({ id: 'a', createdAt: t(0) }), row({ id: 'b', createdAt: t(5) })];
    expect(pickReservation(rows, want, t(10), 10)?.id).toBe('b');
  });
  it('accepts released rows, never purchased', () => {
    expect(pickReservation([row({ status: 'released' })], want, t(10), 10)?.id).toBe('r');
    expect(pickReservation([row({ status: 'purchased' })], want, t(10), 10)).toBeNull();
  });
  it('ignores other pct, term and platform', () => {
    expect(pickReservation([row({ pct: 50 })], want, t(10), 10)).toBeNull();
    expect(pickReservation([row({ term: 'lifetime' })], want, t(10), 10)).toBeNull();
    expect(pickReservation([row({ platform: 'android' })], want, t(10), 10)).toBeNull();
  });
  it('respects the time window with grace', () => {
    expect(pickReservation([row({})], want, t(-3), 10)).toBeNull();
    expect(pickReservation([row({})], want, t(40), 10)?.id).toBe('r');
    expect(pickReservation([row({})], want, t(41), 10)).toBeNull();
  });
  it('tolerates two minutes of clock skew between the database and the store', () => {
    expect(pickReservation([row({})], want, t(-1), 10)?.id).toBe('r');
    expect(pickReservation([row({})], want, t(-2), 10)?.id).toBe('r');
  });
});
