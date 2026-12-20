import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import Purchases from 'react-native-purchases';
import { CheckoutForm } from '@/components/subscription';
import { AuthProvider, useOptionalAuth } from '@/lib/auth';
import { setLang, t } from '@/lib/i18n';
import { resetPayFirstForTests, resetSignupModeForTests } from '@/lib/pay-first';
import { euro } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { clearAccountFlags, getFlag, peekFlag } from '@/lib/prefs';
import { clearSession, getSession, getSessionKind, setSession } from '@/lib/session';

/**
 * Pay first (plan 2026-12-20, task 12): the paywall without an account. Nothing is created on opening
 * it and RevenueCat stays untouched (rule A1); the pay, coupon or restore tap creates the provisional
 * account once, then the consents (`store/prepare`), the RevenueCat login and the store sheet. After the
 * purchase „Konto sichern“ follows at once, before any sync answered. Switch off or a build without
 * store billing: the tap leads to the e-mail sign-up, nothing is created. A full session: as before.
 */

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('expo-linking', () => ({ createURL: (p: string) => `parkshield://${p}` }));
jest.mock('@/lib/funnel', () => ({ track: jest.fn() }));
jest.mock('@/lib/push', () => ({
  ...jest.requireActual('@/lib/push'),
  registerDevice: jest.fn(async () => true),
  unregisterDevice: jest.fn(async () => undefined),
}));
let mockStore = true;
const mockOrder: string[] = [];
const YEAR_PKG = { product: { priceString: '19,99 €', price: 19.99 } };
const LIFE_PKG = { product: { priceString: '29,99 €', price: 29.99 } };
jest.mock('@/lib/purchases', () => ({
  ...jest.requireActual('@/lib/purchases'),
  isStoreBillingAvailable: () => mockStore,
  loginPurchases: jest.fn(async (id: string) => {
    mockOrder.push(`login:${id}`);
  }),
  logoutPurchases: jest.fn(async () => undefined),
  yearlyPackage: jest.fn(async () => {
    mockOrder.push('package:year');
    return YEAR_PKG;
  }),
  lifetimePackage: jest.fn(async () => LIFE_PKG),
  purchaseYearly: jest.fn(async (_pkg: unknown, id: string) => {
    mockOrder.push(`sheet:${id}`);
    return 'purchased';
  }),
  restoreStorePurchases: jest.fn(async (id: string) => {
    mockOrder.push(`restore:${id}`);
  }),
  syncStorePurchases: jest.fn(async () => undefined),
}));

const { track } = jest.requireMock('@/lib/funnel') as { track: jest.Mock };
const purchases = jest.requireMock('@/lib/purchases') as {
  loginPurchases: jest.Mock;
  yearlyPackage: jest.Mock;
  lifetimePackage: jest.Mock;
  purchaseYearly: jest.Mock;
  restoreStorePurchases: jest.Mock;
};
const sdk = Purchases as unknown as {
  configure: jest.Mock;
  getOfferings: jest.Mock;
  getProducts: jest.Mock;
  purchaseSubscriptionOption: jest.Mock;
};
const keychain = (SecureStore as unknown as { __store: Map<string, string> }).__store;

const P_TOKEN = 'provisional-token-00000000000000000001';
const A_TOKEN = 'session-token-0000000000000000000002';
const P_ID = '7d0c1e1a-5b8f-4d2e-9a61-0c3b2f6e8a11';
const A_ID = '2b9e4f70-1c3d-4a5b-8e6f-7a8b9c0d1e22';

const TEXTS = {
  immediateStart: { version: 3, text: 'Ich verlange den sofortigen Beginn.' },
  terms: { version: 2, text: 'Es gelten unsere AGB.' },
  renewalRule: 'Verlängert sich um ein Jahr.',
};
const CHECK = {
  code: 'ALEX25',
  pct: 25,
  reservedUntil: '2026-12-20T12:30:00Z',
  offers: [
    {
      term: 'year',
      priceCents: 1499,
      renewalCents: 1999,
      platform: 'android',
      android: { kind: 'option', tag: 'ps-coupon-25' },
    },
  ],
};

type Answer = { status?: number; body?: unknown };
type Route = (init: RequestInit) => Answer | Promise<Answer>;
const calls: { key: string; bearer: string | undefined }[] = [];
const ok =
  (body: unknown): Route =>
  () => ({ body });
/** A request that never answers. */
const never: Route = () => new Promise<Answer>(() => undefined);
let routes: Record<string, Route> = {};
/** The fake API: `METHOD /path` (without the query) → answer. Unknown routes answer `{}`. */
function serve(more: Record<string, Route> = {}) {
  calls.length = 0;
  routes = {
    'GET /v1/legal/checkout-texts': ok(TEXTS),
    'GET /v1/app/signup-mode': ok({ payFirst: true, couponsEnabled: false }),
    'POST /v1/account/provisional': ok({
      token: P_TOKEN,
      expiresAt: '2028-01-24T10:00:00.000Z',
      userId: P_ID,
    }),
    'POST /v1/billing/store/prepare': ok({ appUserId: P_ID }),
    'POST /v1/billing/store/sync': ok({ status: 'active' }),
    'GET /v1/billing/subscription': ok({ subscription: null, hadSubscription: false }),
    'GET /v1/me': ok({ id: P_ID, email: null, provisional: true }),
    'POST /v1/billing/promo/check': ok(CHECK),
    'POST /v1/billing/promo/release': ok({ ok: true }),
    ...more,
  };
  global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url.replace('https://api.test', '').split('?')[0]}`;
    const bearer = (init.headers as Record<string, string> | undefined)?.authorization;
    calls.push({ key, bearer });
    if (key.startsWith('POST ')) mockOrder.push(key);
    const a = routes[key] ? await routes[key](init) : { body: {} };
    const status = a.status ?? 200;
    return { ok: status < 300, status, json: async () => a.body ?? {} } as Response;
  }) as unknown as typeof fetch;
}
const count = (key: string) => calls.filter((c) => c.key === key).length;
const sent = (key: string) => calls.find((c) => c.key === key);

const onPaid = jest.fn();
const onSecure = jest.fn();
const onNeedAccount = jest.fn();
const show = () =>
  render(
    <AuthProvider>
      <CheckoutForm onPaid={onPaid} onSecure={onSecure} onNeedAccount={onNeedAccount} />
    </AuthProvider>,
  );
/** Lets pending requests and effects finish inside act. */
const settle = (ms = 30) =>
  act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
const flat = (s: string) => s.replace(/\u00a0/g, ' ');
const yearLabel = () => t('payButton', { price: euro(1999, 'de') });
const tick = () => fireEvent.press(screen.getByTestId('immediate-start'));

const os = Platform.OS;
beforeEach(async () => {
  jest.clearAllMocks();
  mockOrder.length = 0;
  mockStore = true;
  Platform.OS = os;
  setLang('de');
  resetSignupModeForTests();
  resetPayFirstForTests();
  await clearSession();
  await clearAccountFlags();
  serve();
});
afterEach(() => {
  Platform.OS = os;
});

describe('the paywall without an account (pay first, plan task 12)', () => {
  it('without a session shows the store prices and both plans without touching RevenueCat', async () => {
    await show();
    await screen.findByTestId('pay');
    await settle();
    // § 312j BGB: the exact order button, with the store price from the shared constants.
    expect(flat(yearLabel())).toBe('Zahlungspflichtig bestellen – 19,99 € / Jahr');
    expect(screen.getByTestId('pay').props.accessibilityLabel).toBe(yearLabel());
    expect(screen.getByText(t('planCardYearlyTitle', { price: euro(1999, 'de') }))).toBeTruthy();
    // Lifetime is offered too (the store is not asked before the tap), with its store price.
    expect(screen.getByText(t('planCardLifetimeTitle', { price: euro(2999, 'de') }))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('plan-lifetime'));
    expect(screen.getByTestId('pay').props.accessibilityLabel).toBe(
      t('lifetimePayButton', { price: euro(2999, 'de') }),
    );
    // The immediate-start declaration is never ticked in advance: the button waits for it.
    expect(screen.getByTestId('pay').props.accessibilityState?.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('plan-year'));
    expect(screen.getByTestId('pay').props.accessibilityState?.disabled).toBe(true);
    await tick();
    expect(screen.getByTestId('pay').props.accessibilityState?.disabled).toBeFalsy();
    // Nothing was created and RevenueCat never heard of anyone.
    expect(count('POST /v1/account/provisional')).toBe(0);
    expect(purchases.loginPurchases).not.toHaveBeenCalled();
    expect(purchases.yearlyPackage).not.toHaveBeenCalled();
    expect(purchases.lifetimePackage).not.toHaveBeenCalled();
    expect(sdk.configure).not.toHaveBeenCalled();
    expect(sdk.getOfferings).not.toHaveBeenCalled();
    // No request that needs a session (it would only answer 401).
    expect(count('GET /v1/me')).toBe(0);
    expect(count('GET /v1/billing/subscription')).toBe(0);
    expect(count('GET /v1/app/config')).toBe(0);
    expect(await getSession()).toBeNull();
  });

  it('creates the provisional account only on the pay tap, then prepare, RevenueCat login and the store sheet', async () => {
    purchases.purchaseYearly.mockImplementationOnce(async (_pkg: unknown, id: string) => {
      mockOrder.push(`sheet:${id}`);
      return 'canceled';
    });
    await show();
    await screen.findByTestId('pay');
    await settle();
    expect(mockOrder).toEqual([]);
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(purchases.purchaseYearly).toHaveBeenCalled());
    expect(mockOrder).toEqual([
      'POST /v1/account/provisional',
      'POST /v1/billing/store/prepare',
      `login:${P_ID}`,
      'package:year',
      `sheet:${P_ID}`,
    ]);
    // The account is created without a session; the consents are stored under it.
    expect(sent('POST /v1/account/provisional')?.bearer).toBeUndefined();
    expect(sent('POST /v1/billing/store/prepare')?.bearer).toBe(`Bearer ${P_TOKEN}`);
    expect(await getSessionKind()).toBe('provisional');
    expect(track).toHaveBeenCalledWith('paywall_buy_year');
  });

  it('after a purchase sets mustSecure and goes to /konto-sichern before any sync answered', async () => {
    serve({ 'POST /v1/billing/store/sync': never });
    let flagWhenLeaving: boolean | undefined;
    onSecure.mockImplementationOnce(() => {
      flagWhenLeaving = peekFlag('mustSecure');
    });
    await show();
    await screen.findByTestId('pay');
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onSecure).toHaveBeenCalledTimes(1));
    expect(flagWhenLeaving).toBe(true);
    expect(keychain.get('ps.mustSecure')).toBe('1');
    expect(onPaid).not.toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith('purchase_done');
    // The sync went out (fire and forget) and has not answered.
    expect(count('POST /v1/billing/store/sync')).toBe(1);
    expect(screen.queryByText(t('payChecking'))).toBeNull();
  });

  it('a cancelled store sheet keeps the provisional account for a retry', async () => {
    purchases.purchaseYearly.mockResolvedValueOnce('canceled');
    await show();
    await screen.findByTestId('pay');
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByTestId('pay-canceled')).toBeTruthy();
    expect(await getSession()).toBe(P_TOKEN);
    expect(onSecure).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onSecure).toHaveBeenCalledTimes(1));
    expect(count('POST /v1/account/provisional')).toBe(1);
    expect(count('POST /v1/billing/store/prepare')).toBe(2);
    expect(purchases.purchaseYearly).toHaveBeenLastCalledWith(YEAR_PKG, P_ID);
    // The account made by the first tap is used again as it is (not even read again).
    expect(count('GET /v1/me')).toBe(0);
  });

  it('once RevenueCat runs for the account the buttons carry the store’s own prices', async () => {
    const storeYear = { product: { priceString: '19,99 € (Store)', price: 19.99 } };
    purchases.yearlyPackage.mockResolvedValueOnce(storeYear);
    purchases.purchaseYearly.mockResolvedValueOnce('canceled');
    await show();
    expect((await screen.findByTestId('pay')).props.accessibilityLabel).toBe(yearLabel());
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByTestId('pay-canceled')).toBeTruthy();
    expect(screen.getByTestId('pay').props.accessibilityLabel).toBe(
      t('payButton', { price: '19,99 € (Store)' }),
    );
    expect(screen.getByText(t('planCardYearlyTitle', { price: '19,99 € (Store)' }))).toBeTruthy();
  });

  it('a store that offers no package after the login says so, and the tap may be repeated', async () => {
    purchases.yearlyPackage.mockResolvedValueOnce(null);
    await show();
    await screen.findByTestId('pay');
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    expect(
      await screen.findByText(t('storeErrNotAvailable', { store: t('storeNameApple') })),
    ).toBeTruthy();
    expect(purchases.purchaseYearly).not.toHaveBeenCalled();
    expect(screen.getByTestId('pay').props.accessibilityState?.disabled).toBeFalsy();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onSecure).toHaveBeenCalledTimes(1));
    expect(count('POST /v1/account/provisional')).toBe(1);
  });

  it('a coupon check and a pay tap at the same time create one account', async () => {
    Platform.OS = 'android';
    let release!: () => void;
    const slow = new Promise<void>((r) => (release = r));
    serve({
      'GET /v1/app/signup-mode': ok({ payFirst: true, couponsEnabled: true }),
      'POST /v1/account/provisional': async () => {
        await slow;
        return {
          body: { token: P_TOKEN, expiresAt: '2028-01-24T10:00:00.000Z', userId: P_ID },
        };
      },
    });
    sdk.getProducts.mockResolvedValue([]);
    await show();
    await fireEvent.press(await screen.findByTestId('coupon-link'));
    await fireEvent.changeText(screen.getByLabelText('Gutscheincode'), 'alex25');
    // The check waits for the account …
    await fireEvent.press(screen.getByLabelText('Prüfen'));
    expect(count('POST /v1/account/provisional')).toBe(1);
    // … while the pay tap comes in.
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    await act(async () => release());
    await waitFor(() => expect(onSecure).toHaveBeenCalledTimes(1));
    expect(count('POST /v1/account/provisional')).toBe(1);
    expect(await getSession()).toBe(P_TOKEN);
  });

  it('a coupon check without a session creates the provisional account first', async () => {
    Platform.OS = 'android';
    serve({ 'GET /v1/app/signup-mode': ok({ payFirst: true, couponsEnabled: true }) });
    sdk.getProducts.mockResolvedValue([
      {
        subscriptionOptions: [
          {
            tags: ['ps-coupon-25'],
            pricingPhases: [{ price: { formatted: '14,99 €', amountMicros: 14_990_000 } }],
          },
        ],
      },
    ]);
    await show();
    // The coupon flag comes from the signup mode (no session for /v1/app/config, decision 5).
    await fireEvent.press(await screen.findByTestId('coupon-link'));
    expect(count('POST /v1/account/provisional')).toBe(0);
    await fireEvent.changeText(screen.getByLabelText('Gutscheincode'), 'alex25');
    await fireEvent.press(screen.getByLabelText('Prüfen'));
    expect(await screen.findByText('ALEX25 · 25 % Rabatt')).toBeTruthy();
    // (The store's own packages load beside it, once RevenueCat runs for the account.)
    expect(mockOrder.filter((e) => !e.startsWith('package:')).slice(0, 3)).toEqual([
      'POST /v1/account/provisional',
      `login:${P_ID}`,
      'POST /v1/billing/promo/check',
    ]);
    expect(sent('POST /v1/billing/promo/check')?.bearer).toBe(`Bearer ${P_TOKEN}`);
    expect(count('GET /v1/app/config')).toBe(0);

    // The coupon purchase ends the same way: „Konto sichern“ at once, the reservation kept.
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onSecure).toHaveBeenCalledTimes(1));
    expect(sdk.purchaseSubscriptionOption).toHaveBeenCalledTimes(1);
    expect(count('POST /v1/account/provisional')).toBe(1);
    expect(peekFlag('mustSecure')).toBe(true);
    expect(onPaid).not.toHaveBeenCalled();
    expect(count('POST /v1/billing/promo/release')).toBe(0);
  });

  it('restore without a session creates a provisional account and restores', async () => {
    await show();
    await screen.findByTestId('pay');
    await fireEvent.press(screen.getByTestId('restore'));
    await waitFor(() => expect(onSecure).toHaveBeenCalledTimes(1));
    expect(track).toHaveBeenCalledWith('restore_tap');
    expect(mockOrder.slice(0, 3)).toEqual([
      'POST /v1/account/provisional',
      `restore:${P_ID}`,
      'POST /v1/billing/store/sync',
    ]);
    expect(peekFlag('mustSecure')).toBe(true);
    expect(onPaid).not.toHaveBeenCalled();
  });

  it('restore without a session finds the purchase owned_elsewhere: storeErrOtherAccount and Anmelden', async () => {
    serve({ 'POST /v1/billing/store/sync': ok({ status: 'owned_elsewhere' }) });
    await show();
    await screen.findByTestId('pay');
    await fireEvent.press(screen.getByTestId('restore'));
    expect(
      await screen.findByText(t('storeErrOtherAccount', { store: t('storeNameApple') })),
    ).toBeTruthy();
    expect(onSecure).not.toHaveBeenCalled();
    expect(peekFlag('mustSecure')).toBeFalsy();
    await fireEvent.press(screen.getByText(t('obHaveAccount')));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/anmelden'));
    // After the sign-in as the purchase's owner the store purchases are restored once (spec §7.1).
    expect(await getFlag('restoreAfterSignIn')).toBe(true);
  });

  it('a restore that finds nothing says so', async () => {
    serve({ 'POST /v1/billing/store/sync': ok({ status: 'pending' }) });
    await show();
    await screen.findByTestId('pay');
    await fireEvent.press(screen.getByTestId('restore'));
    expect(await screen.findByText(t('restoreNone'))).toBeTruthy();
    expect(onSecure).not.toHaveBeenCalled();
  });

  it('Stripe-only build: a pay tap without a session goes to the e-mail sign-up', async () => {
    mockStore = false;
    await show();
    await screen.findByTestId('pay');
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onNeedAccount).toHaveBeenCalledTimes(1));
    await settle();
    expect(count('POST /v1/account/provisional')).toBe(0);
    expect(count('GET /v1/app/signup-mode')).toBe(0);
    expect(count('POST /v1/billing/checkout')).toBe(0);
    expect(await getSession()).toBeNull();
  });

  it('switch off: a pay tap without a session goes to the e-mail sign-up', async () => {
    serve({ 'GET /v1/app/signup-mode': ok({ payFirst: false, couponsEnabled: false }) });
    await show();
    await screen.findByTestId('pay');
    await tick();
    await fireEvent.press(screen.getByTestId('plan-lifetime'));
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onNeedAccount).toHaveBeenCalledTimes(1));
    await settle();
    expect(count('POST /v1/account/provisional')).toBe(0);
    expect(purchases.loginPurchases).not.toHaveBeenCalled();
    expect(await getSession()).toBeNull();
  });

  it('the server refusing a new account (switch just turned off, or too many) leads to the e-mail sign-up', async () => {
    for (const refusal of [
      { status: 404, body: { error: 'pay_first_off' } },
      { status: 429, body: { error: 'rate_limited', retryAfterSeconds: 60 } },
    ]) {
      jest.clearAllMocks();
      resetSignupModeForTests();
      serve({ 'POST /v1/account/provisional': () => refusal });
      const view = await show();
      await screen.findByTestId('pay');
      await tick();
      await fireEvent.press(screen.getByTestId('pay'));
      await waitFor(() => expect(onNeedAccount).toHaveBeenCalledTimes(1));
      await settle();
      // No error dead end: no message, nothing stored, no store sheet.
      expect(screen.queryByText(t('error'))).toBeNull();
      expect(await getSession()).toBeNull();
      expect(count('POST /v1/billing/store/prepare')).toBe(0);
      expect(purchases.purchaseYearly).not.toHaveBeenCalled();
      await view.unmount();
    }
  });

  it('a full session buys as before', async () => {
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
    });
    await show();
    await screen.findByTestId('pay');
    await waitFor(() => expect(purchases.yearlyPackage).toHaveBeenCalled());
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(purchases.purchaseYearly).toHaveBeenCalledWith(YEAR_PKG, A_ID);
    expect(onSecure).not.toHaveBeenCalled();
    expect(onNeedAccount).not.toHaveBeenCalled();
    expect(count('POST /v1/account/provisional')).toBe(0);
    expect(count('GET /v1/app/signup-mode')).toBe(0);
    expect(peekFlag('mustSecure')).toBeFalsy();
    expect(await getSession()).toBe(A_TOKEN);
  });

  it('a full session whose store packages fail: button disabled and storeUnavailable, as before (final review F1)', async () => {
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
    });
    purchases.yearlyPackage.mockImplementationOnce(async () => {
      mockOrder.push('package:year');
      throw new Error('store down');
    });
    await show();
    expect(await screen.findByText(t('storeUnavailable'))).toBeTruthy();
    await tick();
    await settle();
    // Disabled with the banner, exactly as before pay first: no tap that re-logs RevenueCat in.
    expect(screen.getByTestId('pay').props.accessibilityState?.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('pay'));
    await settle();
    expect(count('POST /v1/billing/store/prepare')).toBe(0);
    expect(purchases.purchaseYearly).not.toHaveBeenCalled();
    // The packages were read at once, never after a login by the form.
    const read = mockOrder.indexOf('package:year');
    expect(read).toBeGreaterThanOrEqual(0);
    const firstLogin = mockOrder.findIndex((e) => e.startsWith('login:'));
    expect(firstLogin === -1 || firstLogin > read).toBe(true);
    expect(purchases.loginPurchases.mock.calls.length).toBeLessThanOrEqual(1); // the AuthProvider's
    expect(onSecure).not.toHaveBeenCalled();
    expect(onNeedAccount).not.toHaveBeenCalled();
  });

  it('a paywall left open under a sign-in buys for that account through today’s path (task 13)', async () => {
    await show();
    await screen.findByTestId('pay');
    await settle();
    // Signed in meanwhile (the paywall's „Anmelden“, then back), before the form heard of it.
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
    });
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(purchases.purchaseYearly).toHaveBeenCalledWith(YEAR_PKG, A_ID);
    expect(sent('POST /v1/billing/store/prepare')?.bearer).toBe(`Bearer ${A_TOKEN}`);
    // Never the pay-first path: no provisional account, no device flag, no „Konto sichern“.
    expect(count('POST /v1/account/provisional')).toBe(0);
    expect(onSecure).not.toHaveBeenCalled();
    expect(onNeedAccount).not.toHaveBeenCalled();
    expect(peekFlag('mustSecure')).toBeFalsy();
    expect(purchases.loginPurchases).not.toHaveBeenCalledWith(P_ID);
    expect(await getSession()).toBe(A_TOKEN);
  });

  it('… also after a cancelled pay-first tap made a provisional account (task 13)', async () => {
    purchases.purchaseYearly.mockResolvedValueOnce('canceled');
    await show();
    await screen.findByTestId('pay');
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByTestId('pay-canceled')).toBeTruthy();
    expect(await getSession()).toBe(P_TOKEN);
    // „Anmelden“ as the existing customer replaced the provisional session.
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
    });
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(purchases.purchaseYearly).toHaveBeenLastCalledWith(YEAR_PKG, A_ID);
    expect(count('POST /v1/account/provisional')).toBe(0);
    expect(onSecure).not.toHaveBeenCalled();
    expect(peekFlag('mustSecure')).toBeFalsy();
  });

  it('… and shows the plan that account already has instead of selling a second one (task 13)', async () => {
    await show();
    await screen.findByTestId('pay');
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'GET /v1/billing/subscription': ok({
        subscription: {
          plan: 'standard',
          status: 'active',
          provider: 'app_store',
          interval: 'annual',
          cancelAtPeriodEnd: false,
          currentPeriodEnd: '2027-11-19T00:00:00Z',
        },
        hadSubscription: true,
      }),
    });
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByTestId('already-subscribed')).toBeTruthy();
    expect(purchases.purchaseYearly).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalledWith('paywall_buy_year');
    expect(count('POST /v1/billing/store/prepare')).toBe(0);
    expect(count('POST /v1/account/provisional')).toBe(0);
    expect(onPaid).not.toHaveBeenCalled();
    expect(onSecure).not.toHaveBeenCalled();
  });

  /** Android with a 25 % coupon checked without a session (so for the provisional account P). */
  const couponForP = async () => {
    Platform.OS = 'android';
    serve({ 'GET /v1/app/signup-mode': ok({ payFirst: true, couponsEnabled: true }) });
    sdk.getProducts.mockResolvedValue([
      {
        subscriptionOptions: [
          {
            tags: ['ps-coupon-25'],
            pricingPhases: [{ price: { formatted: '14,99 €', amountMicros: 14_990_000 } }],
          },
          {
            tags: ['ps-coupon-30'],
            pricingPhases: [{ price: { formatted: '13,99 €', amountMicros: 13_990_000 } }],
          },
        ],
      },
    ]);
    await show();
    await fireEvent.press(await screen.findByTestId('coupon-link'));
    await fireEvent.changeText(screen.getByLabelText('Gutscheincode'), 'alex25');
    await fireEvent.press(screen.getByLabelText('Prüfen'));
    expect(await screen.findByText('ALEX25 · 25 % Rabatt')).toBeTruthy();
    expect(await getSession()).toBe(P_TOKEN);
  };
  /** The same code checked for A answers with its own offer (another discount for that account). */
  const CHECK_A = {
    ...CHECK,
    pct: 30,
    offers: [
      {
        ...CHECK.offers[0],
        priceCents: 1399,
        android: { kind: 'option', tag: 'ps-coupon-30' },
      },
    ],
  };

  it('… checks a coupon held for the provisional account again: it still applies (task 13 review)', async () => {
    await couponForP();
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'GET /v1/app/config': ok({ couponsEnabled: true }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
      'POST /v1/billing/promo/check': ok(CHECK_A),
    });
    await tick();
    // The button carried the coupon price checked for P: this tap buys nothing and says why.
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByText(t('couponSessionChanged'))).toBeTruthy();
    expect(t('couponSessionChanged')).toBe(
      'Sie sind jetzt angemeldet. Wir haben den Gutschein für Ihr Konto neu geprüft. Bitte prüfen Sie den Preis und tippen Sie erneut.',
    );
    // Checked again for A, under A's session: A's coupon and the price that will be charged.
    expect(sent('POST /v1/billing/promo/check')?.bearer).toBe(`Bearer ${A_TOKEN}`);
    expect(count('POST /v1/billing/promo/check')).toBe(1);
    expect(screen.getByText('ALEX25 · 30 % Rabatt')).toBeTruthy();
    expect(screen.queryByText('ALEX25 · 25 % Rabatt')).toBeNull();
    await waitFor(() =>
      expect(flat(screen.getByTestId('pay').props.accessibilityLabel)).toBe(
        'Zahlungspflichtig bestellen – 13,99 € / Jahr',
      ),
    );
    expect(sdk.purchaseSubscriptionOption).not.toHaveBeenCalled();
    expect(count('POST /v1/billing/store/prepare')).toBe(0);
    expect(track).not.toHaveBeenCalledWith('paywall_buy_year');
    // The next tap buys with the coupon for A, through today's path.
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(sdk.purchaseSubscriptionOption).toHaveBeenCalledTimes(1);
    expect(sdk.purchaseSubscriptionOption.mock.calls[0][0].tags).toEqual(['ps-coupon-30']);
    expect(track).toHaveBeenCalledWith('paywall_buy_year');
    expect(onSecure).not.toHaveBeenCalled();
    expect(peekFlag('mustSecure')).toBeFalsy();
  });

  it('a Stripe paywall left open under a sign-in asks the sticker question first and says so (task 13 review)', async () => {
    mockStore = false;
    await show();
    await screen.findByTestId('pay');
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'GET /v1/billing/subscription': ok({ subscription: null, hadSubscription: true }),
    });
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByText(pt('checkout.stickerRequired'))).toBeTruthy();
    expect(screen.getByText(pt('checkout.stickerQuestion'))).toBeTruthy();
    expect(count('POST /v1/billing/checkout')).toBe(0);
    expect(count('POST /v1/portal/subscriptions/renew')).toBe(0);
    expect(count('POST /v1/account/provisional')).toBe(0);
    expect(onNeedAccount).not.toHaveBeenCalled();
    expect(track).not.toHaveBeenCalledWith('paywall_buy_year');
  });

  it('… and when it no longer applies for the signed-in account says why (task 13 review)', async () => {
    await couponForP();
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'GET /v1/app/config': ok({ couponsEnabled: true }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
      'POST /v1/billing/promo/check': () => ({
        status: 409,
        body: { error: 'promo_not_new_customer' },
      }),
    });
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByText(t('promo_not_new_customer'))).toBeTruthy();
    expect(screen.queryByText('ALEX25 · 25 % Rabatt')).toBeNull();
    expect(screen.queryByText(t('couponSessionChanged'))).toBeNull();
    expect(flat(screen.getByTestId('pay').props.accessibilityLabel)).toBe(flat(yearLabel()));
    expect(purchases.purchaseYearly).not.toHaveBeenCalled();
    expect(sdk.purchaseSubscriptionOption).not.toHaveBeenCalled();
    expect(count('POST /v1/billing/store/prepare')).toBe(0);
    expect(track).not.toHaveBeenCalledWith('paywall_buy_year');
    // The next tap buys at the normal price for A, through today's path.
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(purchases.purchaseYearly).toHaveBeenCalledWith(YEAR_PKG, A_ID);
    expect(onSecure).not.toHaveBeenCalled();
  });

  it('… and when the signed-in account could not be read, says the coupon is unavailable, not that it was checked (final review F2)', async () => {
    await couponForP();
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': () => ({ status: 500, body: { error: 'internal' } }),
      'GET /v1/app/config': ok({ couponsEnabled: true }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
    });
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByText(t('promo_unavailable'))).toBeTruthy();
    expect(screen.queryByText(t('couponSessionChanged'))).toBeNull();
    // The coupon is gone and nothing was bought or checked for anyone on this tap.
    expect(screen.queryByText('ALEX25 · 25 % Rabatt')).toBeNull();
    expect(flat(screen.getByTestId('pay').props.accessibilityLabel)).toBe(flat(yearLabel()));
    expect(count('POST /v1/billing/promo/check')).toBe(0);
    expect(count('POST /v1/billing/store/prepare')).toBe(0);
    expect(sdk.purchaseSubscriptionOption).not.toHaveBeenCalled();
    expect(purchases.purchaseYearly).not.toHaveBeenCalled();
    expect(onSecure).not.toHaveBeenCalled();
  });

  it('a session saved as full that the server still calls provisional: the read never logs RevenueCat in (final review F3)', async () => {
    await show();
    await screen.findByTestId('pay');
    await settle();
    // A session noted as full on this phone, but the server says the account is not secured.
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: P_ID, email: null, provisional: true }),
      'POST /v1/billing/store/prepare': ok({ appUserId: P_ID }),
    });
    purchases.purchaseYearly.mockResolvedValueOnce('canceled');
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByTestId('pay-canceled')).toBeTruthy();
    // Rule A1: RevenueCat never got the provisional id from the form's read of the account.
    expect(purchases.loginPurchases).not.toHaveBeenCalledWith(P_ID);
  });

  it('a coupon checked on a paywall left open under a sign-in is checked and bought for that account (task 13)', async () => {
    Platform.OS = 'android';
    serve({ 'GET /v1/app/signup-mode': ok({ payFirst: true, couponsEnabled: true }) });
    sdk.getProducts.mockResolvedValue([
      {
        subscriptionOptions: [
          {
            tags: ['ps-coupon-25'],
            pricingPhases: [{ price: { formatted: '14,99 €', amountMicros: 14_990_000 } }],
          },
        ],
      },
    ]);
    await show();
    await fireEvent.press(await screen.findByTestId('coupon-link'));
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'GET /v1/app/config': ok({ couponsEnabled: true }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
    });
    await fireEvent.changeText(screen.getByLabelText('Gutscheincode'), 'alex25');
    await fireEvent.press(screen.getByLabelText('Prüfen'));
    expect(await screen.findByText('ALEX25 · 25 % Rabatt')).toBeTruthy();
    expect(sent('POST /v1/billing/promo/check')?.bearer).toBe(`Bearer ${A_TOKEN}`);
    expect(count('POST /v1/account/provisional')).toBe(0);
    // None of the pay-first account steps: no second account read; RevenueCat only for A.
    expect(count('GET /v1/me')).toBe(1);
    expect(purchases.loginPurchases.mock.calls).toEqual([[A_ID]]);
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(sdk.purchaseSubscriptionOption).toHaveBeenCalledTimes(1);
    expect(onSecure).not.toHaveBeenCalled();
    expect(peekFlag('mustSecure')).toBeFalsy();
  });

  it('a restore on a paywall left open under a sign-in restores for that account (task 13)', async () => {
    await show();
    await screen.findByTestId('pay');
    await setSession(A_TOKEN);
    serve({ 'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }) });
    await fireEvent.press(screen.getByTestId('restore'));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(purchases.restoreStorePurchases).toHaveBeenCalledWith(A_ID);
    expect(count('POST /v1/account/provisional')).toBe(0);
    expect(onSecure).not.toHaveBeenCalled();
    expect(peekFlag('mustSecure')).toBeFalsy();
    // `restore_tap` counts the pay-first path only.
    expect(track).not.toHaveBeenCalledWith('restore_tap');
  });

  it('the form follows a sign-in while it stays mounted: the account’s own state at once (task 13)', async () => {
    let auth!: ReturnType<typeof useOptionalAuth>;
    const Probe = () => {
      auth = useOptionalAuth();
      return null;
    };
    await render(
      <AuthProvider>
        <Probe />
        <CheckoutForm onPaid={onPaid} onSecure={onSecure} onNeedAccount={onNeedAccount} />
      </AuthProvider>,
    );
    await screen.findByTestId('pay');
    await settle();
    expect(purchases.yearlyPackage).not.toHaveBeenCalled();
    // One read at mount, also though the auth state settled after the form mounted.
    expect(count('GET /v1/legal/checkout-texts')).toBe(1);
    serve({ 'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }) });
    await act(async () => auth!.adoptSession(A_TOKEN));
    // The full account's reads and its store packages, without a tap.
    await waitFor(() => expect(purchases.yearlyPackage).toHaveBeenCalled());
    await waitFor(() => expect(count('GET /v1/billing/subscription')).toBeGreaterThan(0));
    expect(count('POST /v1/account/provisional')).toBe(0);
  });

  it('after a sign-in under the form RevenueCat runs for the account before its packages are read (task 13 review)', async () => {
    // The store SDK throws while it is not set up (react-native-purchases getOfferings).
    let configured = false;
    const login = purchases.loginPurchases.getMockImplementation();
    const year = purchases.yearlyPackage.getMockImplementation();
    const life = purchases.lifetimePackage.getMockImplementation();
    purchases.loginPurchases.mockImplementation(async (id: string) => {
      mockOrder.push(`login:${id}`);
      configured = true;
    });
    purchases.yearlyPackage.mockImplementation(async () => {
      if (!configured) throw new Error('no singleton instance');
      mockOrder.push('package:year');
      return YEAR_PKG;
    });
    purchases.lifetimePackage.mockImplementation(async () => {
      if (!configured) throw new Error('no singleton instance');
      return LIFE_PKG;
    });
    try {
      let auth!: ReturnType<typeof useOptionalAuth>;
      const Probe = () => {
        auth = useOptionalAuth();
        return null;
      };
      await render(
        <AuthProvider>
          <Probe />
          <CheckoutForm onPaid={onPaid} onSecure={onSecure} onNeedAccount={onNeedAccount} />
        </AuthProvider>,
      );
      await screen.findByTestId('pay');
      await settle();
      // „Schon Kunde? Anmelden“ before any pay, coupon or restore tap: RevenueCat never ran here.
      expect(configured).toBe(false);
      serve({
        'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
        'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
      });
      await act(async () => auth!.adoptSession(A_TOKEN));
      await waitFor(() => expect(mockOrder).toContain('package:year'));
      expect(mockOrder.indexOf(`login:${A_ID}`)).toBeLessThan(mockOrder.indexOf('package:year'));
      await settle();
      expect(screen.queryByText(t('storeUnavailable'))).toBeNull();
      await tick();
      expect(screen.getByTestId('pay').props.accessibilityState?.disabled).toBeFalsy();
      await fireEvent.press(screen.getByTestId('pay'));
      await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
      expect(purchases.purchaseYearly).toHaveBeenCalledWith(YEAR_PKG, A_ID);
      expect(onSecure).not.toHaveBeenCalled();
    } finally {
      purchases.loginPurchases.mockImplementation(login);
      purchases.yearlyPackage.mockImplementation(year);
      purchases.lifetimePackage.mockImplementation(life);
    }
  });

  it('a store package the paywall could not read is read again by the pay tap (task 13 review)', async () => {
    // The paywall opened without a session; the sign-in happened under it (final review F1: a paywall
    // that opens with a full session keeps the button disabled, as before).
    let auth!: ReturnType<typeof useOptionalAuth>;
    const Probe = () => {
      auth = useOptionalAuth();
      return null;
    };
    await render(
      <AuthProvider>
        <Probe />
        <CheckoutForm onPaid={onPaid} onSecure={onSecure} onNeedAccount={onNeedAccount} />
      </AuthProvider>,
    );
    await screen.findByTestId('pay');
    await settle();
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
    });
    // After the sign-in and on the first tap the store gives no package; on the second tap it does.
    purchases.yearlyPackage.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    await act(async () => auth!.adoptSession(A_TOKEN));
    expect(await screen.findByText(t('storeUnavailable'))).toBeTruthy();
    await tick();
    // The paywall leaves the button enabled: the tap logs RevenueCat in and reads the packages again.
    expect(screen.getByTestId('pay').props.accessibilityState?.disabled).toBeFalsy();
    await fireEvent.press(screen.getByTestId('pay'));
    expect(
      await screen.findByText(t('storeErrNotAvailable', { store: t('storeNameApple') })),
    ).toBeTruthy();
    expect(purchases.purchaseYearly).not.toHaveBeenCalled();
    expect(count('POST /v1/billing/store/prepare')).toBe(0);
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onPaid).toHaveBeenCalledTimes(1));
    expect(purchases.purchaseYearly).toHaveBeenCalledWith(YEAR_PKG, A_ID);
    expect(purchases.loginPurchases).toHaveBeenCalledWith(A_ID);
  });

  it('after a sign-in and a sign-out under the form, a pay-first tap makes a new provisional account (task 13)', async () => {
    const P2_TOKEN = 'provisional-token-00000000000000000003';
    const P2_ID = '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a33';
    let auth!: ReturnType<typeof useOptionalAuth>;
    const Probe = () => {
      auth = useOptionalAuth();
      return null;
    };
    purchases.purchaseYearly.mockResolvedValueOnce('canceled');
    await render(
      <AuthProvider>
        <Probe />
        <CheckoutForm onPaid={onPaid} onSecure={onSecure} onNeedAccount={onNeedAccount} />
      </AuthProvider>,
    );
    await screen.findByTestId('pay');
    await tick();
    // A cancelled pay-first tap made P …
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByTestId('pay-canceled')).toBeTruthy();
    // … then a sign-in as A, then „Abmelden“, all while the form stays mounted.
    serve({ 'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }) });
    await act(async () => auth!.adoptSession(A_TOKEN));
    await waitFor(() => expect(purchases.yearlyPackage).toHaveBeenCalled());
    await act(async () => auth!.signOut());
    expect(await getSession()).toBeNull();
    serve({
      'POST /v1/account/provisional': ok({
        token: P2_TOKEN,
        expiresAt: '2028-01-24T10:00:00.000Z',
        userId: P2_ID,
      }),
      'POST /v1/billing/store/prepare': ok({ appUserId: P2_ID }),
    });
    await settle();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(onSecure).toHaveBeenCalledTimes(1));
    // A new account for the next person, never the first one's id.
    expect(count('POST /v1/account/provisional')).toBe(1);
    expect(purchases.purchaseYearly).toHaveBeenLastCalledWith(YEAR_PKG, P2_ID);
    expect(await getSession()).toBe(P2_TOKEN);
  });

  it('a second tap while the store sheet is open does nothing (task 13)', async () => {
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
    });
    // The store sheet stays open.
    purchases.purchaseYearly.mockImplementationOnce(() => new Promise(() => undefined));
    await show();
    await screen.findByTestId('pay');
    await waitFor(() => expect(purchases.yearlyPackage).toHaveBeenCalled());
    await tick();
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(purchases.purchaseYearly).toHaveBeenCalledTimes(1));
    // „Käufe wiederherstellen“ stays enabled for a full session: its tap must not start a second flow.
    expect(screen.getByTestId('restore').props.accessibilityState?.disabled).toBeFalsy();
    await fireEvent.press(screen.getByTestId('restore'));
    await settle();
    expect(purchases.restoreStorePurchases).not.toHaveBeenCalled();
    expect(purchases.purchaseYearly).toHaveBeenCalledTimes(1);
    expect(count('POST /v1/billing/store/prepare')).toBe(1);
  });

  it('a pay tap while a restore is on its way does nothing (task 13)', async () => {
    await setSession(A_TOKEN);
    serve({
      'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
      'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }),
    });
    // The store's restore never answers.
    purchases.restoreStorePurchases.mockImplementationOnce(() => new Promise(() => undefined));
    await show();
    await screen.findByTestId('pay');
    await waitFor(() => expect(purchases.yearlyPackage).toHaveBeenCalled());
    await tick();
    await fireEvent.press(screen.getByTestId('restore'));
    await waitFor(() => expect(purchases.restoreStorePurchases).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('pay').props.accessibilityState?.disabled).toBeFalsy();
    await fireEvent.press(screen.getByTestId('pay'));
    await settle();
    expect(purchases.purchaseYearly).not.toHaveBeenCalled();
    expect(count('POST /v1/billing/store/prepare')).toBe(0);
  });

  it('a provisional session’s paywall asks only what the server allows it (no 403 bounce)', async () => {
    // A provisional session reaches only the allowlist (spec §5.2); anything else would answer 403
    // `account_not_secured` and bounce between the paywall and „Konto sichern“.
    const ALLOWED = new Set([
      'GET /v1/legal/checkout-texts',
      'GET /v1/app/signup-mode',
      'GET /v1/billing/subscription',
      'GET /v1/me',
      'GET /v1/me/profile',
      'GET /v1/app/config',
      'POST /v1/billing/store/prepare',
      'POST /v1/billing/store/sync',
      'POST /v1/billing/promo/check',
      'POST /v1/billing/promo/release',
    ]);
    Platform.OS = 'android';
    await setSession(P_TOKEN, 'provisional');
    serve({
      'GET /v1/app/signup-mode': ok({ payFirst: true, couponsEnabled: true }),
      'POST /v1/billing/store/sync': ok({ status: 'pending' }),
    });
    sdk.getProducts.mockResolvedValue([]);
    const view = await show();
    await screen.findByTestId('pay');
    await fireEvent.press(screen.getByTestId('restore'));
    expect(await screen.findByText(t('restoreNone'))).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('coupon-link'));
    await fireEvent.changeText(screen.getByLabelText('Gutscheincode'), 'alex25');
    await fireEvent.press(screen.getByLabelText('Prüfen'));
    expect(await screen.findByText('ALEX25 · 25 % Rabatt')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Entfernen'));
    await tick();
    purchases.purchaseYearly.mockResolvedValueOnce('canceled');
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByTestId('pay-canceled')).toBeTruthy();
    await view.unmount();
    await settle();
    // The existing provisional account is used, never a second one.
    expect(count('POST /v1/account/provisional')).toBe(0);
    expect(purchases.restoreStorePurchases).toHaveBeenCalledWith(P_ID);
    expect(calls.map((c) => c.key).filter((k) => !ALLOWED.has(k))).toEqual([]);
  });
});
