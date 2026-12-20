// Store coupons on the paywall, the whole CheckoutForm (review I2, I5 and the Task 9 gap): iOS never says
// „bestätigt“ after Apple's sheet unless the sync finds the purchase; a purchase keeps its reservation; an
// Android cancel gives the slot back and the next attempt checks the coupon again.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState, Platform, type AppStateStatus } from 'react-native';
import Purchases from 'react-native-purchases';
import { CheckoutForm, IOS_RECHECK_MS } from '@/components/subscription';
import { setLang } from '@/lib/i18n';

// The paywall's sign-in button (pay first, restore of another account's purchase) uses the router.
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));
jest.mock('@/lib/api', () => {
  const actual = jest.requireActual('@/lib/api');
  return { ...actual, api: jest.fn() };
});
jest.mock('@/lib/purchases', () => ({
  ...jest.requireActual('@/lib/purchases'),
  isStoreBillingAvailable: () => true,
  loginPurchases: jest.fn(async () => undefined),
  yearlyPackage: jest.fn(async () => ({
    product: { priceString: '19,99 €', price: 19.99 },
  })),
  lifetimePackage: jest.fn(async () => null),
}));

const { api } = jest.requireMock('@/lib/api') as { api: jest.Mock };
const purchases = Purchases as unknown as {
  presentCodeRedemptionSheet: jest.Mock;
  syncPurchases: jest.Mock;
  purchaseSubscriptionOption: jest.Mock;
  getProducts: jest.Mock;
};

const TEXTS = {
  immediateStart: { version: 1, text: 'Ich verlange den sofortigen Beginn.' },
  terms: { version: 1, text: 'AGB' },
  renewalRule: 'Verlängert sich um ein Jahr.',
};
const offer = (platform: 'ios' | 'android') =>
  platform === 'ios'
    ? { term: 'year', priceCents: 1499, renewalCents: 1999, platform, ios: { appleCode: 'PSA25X' } }
    : {
        term: 'year',
        priceCents: 1499,
        renewalCents: 1999,
        platform,
        android: { kind: 'option', tag: 'ps-coupon-25' },
      };

let sync: { status: 'active' | 'pending' };
const calls = (path: string) => api.mock.calls.filter(([p]) => String(p).startsWith(path));

function routeApi(platform: 'ios' | 'android') {
  api.mockImplementation(async (path: string) => {
    if (path.startsWith('/v1/legal/checkout-texts')) return TEXTS;
    if (path === '/v1/billing/subscription') return { subscription: null, hadSubscription: false };
    if (path === '/v1/me') return { id: 'u1' };
    if (path === '/v1/app/config') return { couponsEnabled: true };
    if (path === '/v1/billing/promo/check')
      return {
        code: 'ALEX25',
        pct: 25,
        reservedUntil: '2026-12-09T12:30:00Z',
        offers: [offer(platform)],
      };
    if (path === '/v1/billing/promo/release') return { ok: true };
    if (path === '/v1/billing/store/prepare') return { appUserId: 'u1' };
    if (path === '/v1/billing/store/sync') return sync;
    throw new Error(`unexpected ${path}`);
  });
}

async function applyCoupon() {
  await fireEvent.press(await screen.findByText('Gutscheincode?'));
  await fireEvent.changeText(screen.getByLabelText('Gutscheincode'), 'alex25');
  await fireEvent.press(screen.getByLabelText('Prüfen'));
  expect(await screen.findByText('ALEX25 · 25 % Rabatt')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('immediate-start'));
}

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
});
beforeEach(() => {
  jest.clearAllMocks();
  setLang('de');
  sync = { status: 'pending' };
});

it('iOS: after Apple’s sheet the app waits neutrally and confirms only what the sync finds', async () => {
  Platform.OS = 'ios';
  routeApi('ios');
  let onAppState: ((s: AppStateStatus) => void) | undefined;
  const listen = jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, handler) => {
    onAppState = handler as (s: AppStateStatus) => void;
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  const onPaid = jest.fn();
  const view = await render(<CheckoutForm onPaid={onPaid} />);
  await applyCoupon();
  await fireEvent.press(screen.getByTestId('pay'));
  expect(await screen.findByTestId('coupon-ios-code')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('coupon-ios-continue'));
  await waitFor(() => expect(purchases.presentCodeRedemptionSheet).toHaveBeenCalled());

  // The sheet is open (or was cancelled): no polling, no „bestätigt“, a neutral step with „Kauf prüfen“.
  expect(await screen.findByTestId('coupon-ios-pending')).toBeTruthy();
  expect(screen.getByText(/Haben Sie den Code bei Apple eingelöst\?/)).toBeTruthy();
  expect(calls('/v1/billing/store/sync')).toHaveLength(0);
  expect(screen.queryByText(/Ihr Kauf ist bestätigt/)).toBeNull();

  // Nothing bought yet: still neutral. The check hands Apple's transactions to RevenueCat before it asks
  // the server (device test 2026-12-10: without it RevenueCat never heard of the redemption).
  const order: string[] = [];
  purchases.syncPurchases.mockImplementationOnce(async () => {
    order.push('rc');
  });
  api.mockImplementationOnce(async (path: string) => {
    order.push(path);
    return sync;
  });
  await fireEvent.press(screen.getByTestId('coupon-ios-check'));
  expect(await screen.findByText(/Wir finden noch keinen Kauf/)).toBeTruthy();
  expect(order).toEqual(['rc', '/v1/billing/store/sync']);
  expect(screen.queryByText(/Ihr Kauf ist bestätigt/)).toBeNull();
  expect(onPaid).not.toHaveBeenCalled();

  // Back in the app after confirming at Apple: the sync finds the purchase.
  sync = { status: 'active' };
  await act(async () => onAppState?.('active'));
  await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));

  // Leaving the screen keeps the reservation for the match (review I5).
  await view.unmount();
  expect(calls('/v1/billing/promo/release')).toHaveLength(0);
  listen.mockRestore();
});

it('iOS: back from Apple’s sheet the app checks again by itself until it finds the purchase', async () => {
  Platform.OS = 'ios';
  routeApi('ios');
  const saved = [...IOS_RECHECK_MS];
  IOS_RECHECK_MS.splice(0, IOS_RECHECK_MS.length, 0, 5, 5); // fast retries for the test
  let onAppState: ((s: AppStateStatus) => void) | undefined;
  const listen = jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, handler) => {
    onAppState = handler as (s: AppStateStatus) => void;
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  const onPaid = jest.fn();
  await render(<CheckoutForm onPaid={onPaid} />);
  await applyCoupon();
  await fireEvent.press(screen.getByTestId('pay'));
  await fireEvent.press(await screen.findByTestId('coupon-ios-continue'));
  expect(await screen.findByTestId('coupon-ios-pending')).toBeTruthy();

  // The store reports the purchase only at the third check: no tap needed, no „noch keinen Kauf“ before.
  let checks = 0;
  api.mockImplementation(async (path: string) => {
    if (path === '/v1/billing/store/sync') {
      checks += 1;
      return { status: checks >= 3 ? 'active' : 'pending' };
    }
    throw new Error(`unexpected ${path}`);
  });
  await act(async () => onAppState?.('active'));
  await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
  expect(checks).toBe(3);
  expect(purchases.syncPurchases).toHaveBeenCalledTimes(3);
  expect(screen.queryByText(/Wir finden noch keinen Kauf/)).toBeNull();

  IOS_RECHECK_MS.splice(0, IOS_RECHECK_MS.length, ...saved);
  listen.mockRestore();
});

it('iOS: after the last automatic check without a purchase the neutral hint shows', async () => {
  Platform.OS = 'ios';
  routeApi('ios');
  const saved = [...IOS_RECHECK_MS];
  IOS_RECHECK_MS.splice(0, IOS_RECHECK_MS.length, 0, 5, 5);
  let onAppState: ((s: AppStateStatus) => void) | undefined;
  const listen = jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, handler) => {
    onAppState = handler as (s: AppStateStatus) => void;
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  const onPaid = jest.fn();
  await render(<CheckoutForm onPaid={onPaid} />);
  await applyCoupon();
  await fireEvent.press(screen.getByTestId('pay'));
  await fireEvent.press(await screen.findByTestId('coupon-ios-continue'));
  expect(await screen.findByTestId('coupon-ios-pending')).toBeTruthy();
  await act(async () => onAppState?.('active'));
  expect(await screen.findByText(/Wir finden noch keinen Kauf/)).toBeTruthy();
  expect(calls('/v1/billing/store/sync')).toHaveLength(3);
  expect(onPaid).not.toHaveBeenCalled();
  IOS_RECHECK_MS.splice(0, IOS_RECHECK_MS.length, ...saved);
  listen.mockRestore();
});

it('Android: a cancelled sheet gives the slot back; the next attempt checks the coupon again', async () => {
  Platform.OS = 'android';
  routeApi('android');
  purchases.getProducts.mockResolvedValue([
    {
      subscriptionOptions: [
        {
          tags: ['ps-coupon-25'],
          pricingPhases: [{ price: { formatted: '14,99 €', amountMicros: 14_990_000 } }],
        },
      ],
    },
  ]);
  purchases.purchaseSubscriptionOption.mockRejectedValueOnce({ userCancelled: true });
  const onPaid = jest.fn();
  const view = await render(<CheckoutForm onPaid={onPaid} />);
  await applyCoupon();

  await fireEvent.press(screen.getByTestId('pay'));
  expect(await screen.findByTestId('pay-canceled')).toBeTruthy();
  await waitFor(() =>
    expect(calls('/v1/billing/promo/release')).toEqual([
      ['/v1/billing/promo/release', { body: { code: 'ALEX25' } }],
    ]),
  );
  expect(calls('/v1/billing/promo/check')).toHaveLength(1);

  // Second attempt: the coupon is reserved again first, then bought; the sync confirms.
  sync = { status: 'active' };
  await fireEvent.press(screen.getByTestId('pay'));
  await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
  expect(calls('/v1/billing/promo/check')).toHaveLength(2);
  expect(purchases.purchaseSubscriptionOption).toHaveBeenCalledTimes(2);

  // After the purchase the reservation is kept for the match: no second release on leaving.
  await view.unmount();
  expect(calls('/v1/billing/promo/release')).toHaveLength(1);
});
