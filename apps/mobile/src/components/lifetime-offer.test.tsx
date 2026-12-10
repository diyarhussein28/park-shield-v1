import { lifetimeFacts } from './lifetime-offer';
import { couponPriceLines } from './coupon-field';
import type { CouponOffer } from '@/lib/coupons';
import { setLang } from '@/lib/i18n';

beforeEach(() => setLang('de'));

/** Intl writes a non-breaking space before the euro sign; `\s` matches it. */
const plain = (s: string) => s.replace(/\s/g, ' ');

describe('lifetimeFacts', () => {
  it('compares with one year at the normal price', () => {
    const f = lifetimeFacts(1999, 2999, 'de');
    expect(plain(f.diff)).toBe('10 €');
    expect(f.year).toBe(2);
  });

  it('compares with the coupon price of the first year (2026-12-10 device test)', () => {
    // 25 %: 14,99 € first year, 19,99 € renewals, Lifetime 21,99 €: 7 € more, not 2 €.
    const f = lifetimeFacts(1999, 2199, 'de', 1499);
    expect(plain(f.diff)).toBe('7 €');
    expect(f.year).toBe(2);
  });

  it('counts the renewals after a cheaper first year', () => {
    // Year coupon only: 14,99 € + 19,99 € = 34,98 € > 29,99 € in year 2.
    expect(lifetimeFacts(1999, 2999, 'de', 1499).year).toBe(2);
    // 4,99 € + 19,99 € = 24,98 € < 29,99 €; year 3: 44,97 €.
    expect(lifetimeFacts(1999, 2999, 'de', 499).year).toBe(3);
    // A first year above the lifetime price: cheaper at once.
    expect(lifetimeFacts(1999, 749, 'de', 999).year).toBe(1);
  });

  it('equals the plain comparison when the first year is the normal price', () => {
    expect(lifetimeFacts(1999, 2999, 'de', 1999)).toEqual(lifetimeFacts(1999, 2999, 'de'));
  });
});

describe('couponPriceLines', () => {
  const year: CouponOffer = {
    term: 'year',
    priceCents: 1499,
    renewalCents: 1999,
    platform: 'android',
    android: { kind: 'option', tag: 'ps-coupon-25' },
  };
  const full = { year: '€19.99', lifetime: '€29.99' };

  it('writes the normal renewal like the store writes its prices', () => {
    const [line] = couponPriceLines([year], full, { year: '€14.99' }, 1999);
    expect(plain(line.text)).toBe('€14.99 im ersten Jahr, danach €19.99 / Jahr');
  });

  it('formats a renewal that is not the normal price itself', () => {
    const [line] = couponPriceLines([{ ...year, renewalCents: 1799 }], full, {}, 1999);
    expect(plain(line.text)).toBe('14,99 € im ersten Jahr, danach 17,99 € / Jahr');
  });
});
