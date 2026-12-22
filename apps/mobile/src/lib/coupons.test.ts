import * as Clipboard from 'expo-clipboard';
import Purchases from 'react-native-purchases';
import { Platform } from 'react-native';
import {
  buyCoupon,
  christmasPromoActive,
  setDefaultCoupon,
  setPendingCoupon,
  syncAppleRedemption,
  takePendingCoupon,
  type CouponOffer,
} from './coupons';

const purchases = Purchases as unknown as Record<string, jest.Mock>;

const yearAndroid: CouponOffer = {
  term: 'year',
  priceCents: 1499,
  renewalCents: 1999,
  platform: 'android',
  android: { kind: 'option', tag: 'ps-coupon-25' },
};
const lifeAndroid: CouponOffer = {
  term: 'lifetime',
  priceCents: 2249,
  renewalCents: null,
  platform: 'android',
  android: { kind: 'product', productId: 'parkshield_lifetime_c25' },
};
const yearIos: CouponOffer = {
  term: 'year',
  priceCents: 1499,
  renewalCents: 1999,
  platform: 'ios',
  ios: { appleCode: 'PSA25ABC' },
};

beforeEach(() => jest.clearAllMocks());

describe('buyCoupon', () => {
  it('picks the subscription option by its tag', async () => {
    const other = { id: 'base', tags: [] };
    const wanted = { id: 'c25', tags: ['ps-coupon-25'] };
    purchases.getProducts.mockResolvedValueOnce([{ subscriptionOptions: [other, wanted] }]);
    expect(await buyCoupon(yearAndroid, 'u1')).toBe('purchased');
    expect(purchases.getProducts).toHaveBeenCalledWith(['parkshield_yearly'], 'SUBSCRIPTION');
    expect(purchases.purchaseSubscriptionOption).toHaveBeenCalledWith(wanted);
  });

  it('buys the discounted lifetime product', async () => {
    const product = { identifier: 'parkshield_lifetime_c25' };
    purchases.getProducts.mockResolvedValueOnce([product]);
    expect(await buyCoupon(lifeAndroid, 'u1')).toBe('purchased');
    expect(purchases.getProducts).toHaveBeenCalledWith(
      ['parkshield_lifetime_c25'],
      'NON_SUBSCRIPTION',
    );
    expect(purchases.purchaseStoreProduct).toHaveBeenCalledWith(product);
  });

  it('iOS copies the Apple code, then opens the redemption sheet', async () => {
    const order: string[] = [];
    (Clipboard.setStringAsync as jest.Mock).mockImplementationOnce(async () => {
      order.push('copy');
      return true;
    });
    purchases.presentCodeRedemptionSheet.mockImplementationOnce(async () => {
      order.push('sheet');
    });
    expect(await buyCoupon(yearIos, 'u1')).toBe('sheet_opened');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('PSA25ABC');
    expect(order).toEqual(['copy', 'sheet']);
  });

  it('a cancelled store sheet is "canceled", other errors are thrown', async () => {
    purchases.getProducts.mockResolvedValue([
      { subscriptionOptions: [{ tags: ['ps-coupon-25'] }] },
    ]);
    purchases.purchaseSubscriptionOption.mockRejectedValueOnce({ userCancelled: true });
    expect(await buyCoupon(yearAndroid, 'u1')).toBe('canceled');
    purchases.purchaseSubscriptionOption.mockRejectedValueOnce(new Error('boom'));
    await expect(buyCoupon(yearAndroid, 'u1')).rejects.toThrow('boom');
  });

  it('fails when the store has no option with the tag', async () => {
    purchases.getProducts.mockResolvedValueOnce([{ subscriptionOptions: [{ tags: [] }] }]);
    await expect(buyCoupon(yearAndroid, 'u1')).rejects.toThrow('coupon_option_missing');
  });
});

it('the pending coupon is taken once, from memory', () => {
  setPendingCoupon(' SOMMER25 ');
  expect(takePendingCoupon()).toBe('SOMMER25');
  expect(takePendingCoupon()).toBeNull();
});

describe('setDefaultCoupon (Christmas campaign)', () => {
  it('sets the pending coupon when nothing is pending yet', () => {
    setDefaultCoupon('WEIHNACHT25');
    expect(takePendingCoupon()).toBe('WEIHNACHT25');
  });

  it('never overrides a partner link already pending', () => {
    setPendingCoupon('PETER25');
    setDefaultCoupon('WEIHNACHT25');
    expect(takePendingCoupon()).toBe('PETER25');
  });
});

describe('christmasPromoActive', () => {
  it('is only active from 23 Dec 2026 to 1 Jan 2027', () => {
    expect(christmasPromoActive(new Date('2026-12-22T23:59:00+01:00'))).toBe(false);
    expect(christmasPromoActive(new Date('2026-12-23T00:00:00+01:00'))).toBe(true);
    expect(christmasPromoActive(new Date('2026-12-31T12:00:00+01:00'))).toBe(true);
    expect(christmasPromoActive(new Date('2027-01-01T23:59:00+01:00'))).toBe(true);
    expect(christmasPromoActive(new Date('2027-01-02T00:00:00+01:00'))).toBe(false);
  });
});

describe('syncAppleRedemption', () => {
  const os = Platform.OS;
  afterEach(() => {
    Platform.OS = os;
  });

  it('hands the transactions to RevenueCat on iOS (device test 2026-12-10)', async () => {
    Platform.OS = 'ios';
    await syncAppleRedemption('u1');
    expect(purchases.syncPurchases).toHaveBeenCalledTimes(1);
    expect(purchases.restorePurchases).not.toHaveBeenCalled();
  });

  it('ignores errors and does nothing on Android', async () => {
    Platform.OS = 'ios';
    purchases.syncPurchases.mockRejectedValueOnce(new Error('offline'));
    await expect(syncAppleRedemption('u1')).resolves.toBeUndefined();
    Platform.OS = 'android';
    purchases.syncPurchases.mockClear();
    await syncAppleRedemption('u1');
    expect(purchases.syncPurchases).not.toHaveBeenCalled();
  });
});
