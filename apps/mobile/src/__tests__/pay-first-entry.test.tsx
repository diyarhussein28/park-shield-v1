import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import Plans from '@/app/tarif';
import Welcome from '@/app/willkommen';
import { AuthProvider } from '@/lib/auth';
import { setLang, t } from '@/lib/i18n';
import {
  resetPayFirstForTests,
  resetSignupModeForTests,
  SIGNUP_MODE_TIMEOUT_MS,
} from '@/lib/pay-first';
import { clearAccountFlags, getFlag, peekFlag } from '@/lib/prefs';
import { clearSession, getSession, setSession } from '@/lib/session';

/**
 * Pay first (plan 2026-12-20, task 13): the entry points. With the switch on and store billing the last
 * welcome slide leads to the paywall, which is then step 1 of 3 without an account: a visible
 * „Schon Kunde oder Gratiszugang? Anmelden“, „Später“ (the e-mail sign-up, owner decision §12 Q1), the
 * demo, and a purchase that goes on to „Konto sichern“. Switch off or no store billing: today's order.
 */

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockScreenCanGoBack = false;
let mockParams: Record<string, string> = {};
type MockHeader = { headerRight?: () => unknown };
let mockHeader: MockHeader = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({
    canGoBack: () => mockScreenCanGoBack,
    addListener: () => () => undefined,
  }),
  // Like expo-router, <Stack.Screen options> merges into the screen's options.
  Stack: {
    Screen: ({ options }: { options?: MockHeader }) => {
      const { useLayoutEffect } = jest.requireActual('react');
      useLayoutEffect(() => {
        mockHeader = { ...mockHeader, ...options };
      });
      return null;
    },
  },
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
    dismissTo: jest.fn(),
    canGoBack: () => mockScreenCanGoBack,
  }),
}));
jest.mock('expo-linking', () => ({ createURL: (p: string) => `parkshield://${p}` }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/funnel', () => ({ track: jest.fn() }));
jest.mock('@/lib/ad-measurement', () => ({ HAS_ANALYTICS: false }));
jest.mock('@/lib/push', () => ({
  ...jest.requireActual('@/lib/push'),
  registerDevice: jest.fn(async () => true),
  unregisterDevice: jest.fn(async () => undefined),
}));
let mockStore = true;
const YEAR_PKG = { product: { priceString: '19,99 €', price: 19.99 } };
jest.mock('@/lib/purchases', () => ({
  ...jest.requireActual('@/lib/purchases'),
  isStoreBillingAvailable: () => mockStore,
  loginPurchases: jest.fn(async () => undefined),
  logoutPurchases: jest.fn(async () => undefined),
  yearlyPackage: jest.fn(async () => YEAR_PKG),
  lifetimePackage: jest.fn(async () => null),
  purchaseYearly: jest.fn(async () => 'purchased'),
  restoreStorePurchases: jest.fn(async () => undefined),
  syncStorePurchases: jest.fn(async () => undefined),
}));

const { track } = jest.requireMock('@/lib/funnel') as { track: jest.Mock };
const purchases = jest.requireMock('@/lib/purchases') as { purchaseYearly: jest.Mock };

const P_TOKEN = 'provisional-token-00000000000000000001';
const A_TOKEN = 'session-token-0000000000000000000002';
const P_ID = '7d0c1e1a-5b8f-4d2e-9a61-0c3b2f6e8a11';
const A_ID = '2b9e4f70-1c3d-4a5b-8e6f-7a8b9c0d1e22';
const TEXTS = {
  immediateStart: { version: 3, text: 'Ich verlange den sofortigen Beginn.' },
  terms: { version: 2, text: 'Es gelten unsere AGB.' },
  renewalRule: 'Verlängert sich um ein Jahr.',
};

type Answer = { status?: number; body?: unknown };
type Route = () => Answer | Promise<Answer>;
const ok =
  (body: unknown): Route =>
  () => ({ body });
const calls: { key: string; bearer: string | undefined }[] = [];
let routes: Record<string, Route> = {};
/** The fake API: `METHOD /path` (without the query) → answer. Unknown routes answer `{}`. */
function serve(more: Record<string, Route> = {}) {
  calls.length = 0;
  routes = {
    'GET /v1/legal/checkout-texts': ok(TEXTS),
    'GET /v1/app/signup-mode': ok({ payFirst: true, couponsEnabled: false }),
    'GET /v1/app/demo/status': ok({ enabled: true }),
    'POST /v1/account/provisional': ok({
      token: P_TOKEN,
      expiresAt: '2028-01-24T10:00:00.000Z',
      userId: P_ID,
    }),
    'POST /v1/billing/store/prepare': ok({ appUserId: P_ID }),
    'POST /v1/billing/store/sync': ok({ status: 'active' }),
    'GET /v1/billing/subscription': ok({ subscription: null, hadSubscription: false }),
    'GET /v1/me': ok({ id: A_ID, email: 'kim@example.de', provisional: false }),
    ...more,
  };
  global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url.replace('https://api.test', '').split('?')[0]}`;
    const bearer = (init.headers as Record<string, string> | undefined)?.authorization;
    calls.push({ key, bearer });
    const a = routes[key] ? await routes[key]() : { body: {} };
    const status = a.status ?? 200;
    return { ok: status < 300, status, json: async () => a.body ?? {} } as Response;
  }) as unknown as typeof fetch;
}
const count = (key: string) => calls.filter((c) => c.key === key).length;
/** Requests that work without a session (the rest would answer 401). */
const PUBLIC = new Set([
  'GET /v1/legal/checkout-texts',
  'GET /v1/app/signup-mode',
  'GET /v1/app/demo/status',
]);

/** Lets pending requests and effects finish inside act. */
const settle = (ms = 30) =>
  act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });

const showPaywall = () =>
  render(
    <AuthProvider>
      <Plans />
    </AuthProvider>,
  );
const toLastSlide = async () => {
  await fireEvent.press(screen.getByTestId('ob-next'));
  await fireEvent.press(screen.getByTestId('ob-next'));
};

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockStore = true;
  mockScreenCanGoBack = false;
  mockParams = {};
  mockHeader = {};
  setLang('de');
  resetSignupModeForTests();
  resetPayFirstForTests();
  await clearSession();
  await clearAccountFlags();
  serve();
});

describe('the welcome slides (pay first, plan task 13)', () => {
  it('the last welcome slide leads to the paywall when pay-first is on', async () => {
    await render(<Welcome />);
    await toLastSlide();
    await fireEvent.press(screen.getByTestId('ob-start'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/tarif'));
    expect(mockReplace).not.toHaveBeenCalledWith('/registrieren');
    // Past the welcome slides either way: a later sign-out of a pay-first account lands on the sign-in.
    expect(await getFlag('onboarded')).toBe(true);
    // „Ich habe schon ein Konto“ still opens the sign-in.
    await fireEvent.press(screen.getByTestId('ob-signin'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/anmelden'));
  });

  it('the last welcome slide leads to the e-mail sign-up when it is off or the build has no store billing', async () => {
    serve({ 'GET /v1/app/signup-mode': ok({ payFirst: false, couponsEnabled: false }) });
    const off = await render(<Welcome />);
    await toLastSlide();
    await fireEvent.press(screen.getByTestId('ob-start'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/registrieren'));
    expect(mockReplace).not.toHaveBeenCalledWith('/tarif');
    await off.unmount();

    // A build without store billing (Expo Go, no key): the mode is not even asked.
    jest.clearAllMocks();
    resetSignupModeForTests();
    serve();
    mockStore = false;
    await render(<Welcome />);
    await toLastSlide();
    await fireEvent.press(screen.getByTestId('ob-start'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/registrieren'));
    expect(mockReplace).not.toHaveBeenCalledWith('/tarif');
    expect(count('GET /v1/app/signup-mode')).toBe(0);
  });

  it('a tap before the mode arrived waits for it', async () => {
    let answer!: () => void;
    const late = new Promise<void>((r) => (answer = r));
    serve({
      'GET /v1/app/signup-mode': async () => {
        await late;
        return { body: { payFirst: true, couponsEnabled: false } };
      },
    });
    await render(<Welcome />);
    await toLastSlide();
    await fireEvent.press(screen.getByTestId('ob-start'));
    await settle();
    expect(mockReplace).not.toHaveBeenCalled();
    await act(async () => answer());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/tarif'));
    expect(mockReplace).not.toHaveBeenCalledWith('/registrieren');
  });
});

describe('the welcome tap while the mode is on its way (task 13 review)', () => {
  /** A signup mode that answers only when `answer()` is called. */
  const lateMode = (body = { payFirst: true, couponsEnabled: false }) => {
    let answer!: () => void;
    const late = new Promise<void>((r) => (answer = r));
    serve({
      'GET /v1/app/signup-mode': async () => {
        await late;
        return { body };
      },
    });
    return () => answer();
  };

  it('shows that it works, holds the other choices and replaces once', async () => {
    const answer = lateMode();
    await render(<Welcome />);
    await toLastSlide();
    await fireEvent.press(screen.getByTestId('ob-start'));
    expect(screen.getByTestId('ob-start').props.accessibilityState).toEqual({
      disabled: true,
      busy: true,
    });
    expect(screen.getByTestId('ob-signin').props.accessibilityState?.disabled).toBe(true);
    expect(screen.getByTestId('ob-demo').props.accessibilityState?.disabled).toBe(true);
    // Repeat taps and the held choices start nothing.
    await fireEvent.press(screen.getByTestId('ob-start'));
    await fireEvent.press(screen.getByTestId('ob-signin'));
    await fireEvent.press(screen.getByTestId('ob-demo'));
    await settle();
    expect(mockReplace).not.toHaveBeenCalled();
    await act(async () => answer());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/tarif'));
    await settle();
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('ob-start').props.accessibilityState?.busy).toBe(false);
    expect(screen.getByTestId('ob-signin').props.accessibilityState?.disabled).toBe(false);
  });

  it('a mode that never answers leads to the e-mail sign-up after the timeout', async () => {
    serve({ 'GET /v1/app/signup-mode': () => new Promise<Answer>(() => undefined) });
    jest.useFakeTimers();
    try {
      await render(<Welcome />);
      await toLastSlide();
      await fireEvent.press(screen.getByTestId('ob-start'));
      await act(async () => {
        jest.advanceTimersByTime(SIGNUP_MODE_TIMEOUT_MS - 100);
      });
      expect(mockReplace).not.toHaveBeenCalled();
      await act(async () => {
        jest.advanceTimersByTime(200);
      });
      await act(async () => {
        await jest.runOnlyPendingTimersAsync();
      });
      expect(mockReplace).toHaveBeenCalledWith('/registrieren');
      expect(mockReplace).not.toHaveBeenCalledWith('/tarif');
    } finally {
      jest.useRealTimers();
    }
  });

  it('another choice made during the wait wins', async () => {
    const answer = lateMode();
    await render(<Welcome />);
    await toLastSlide();
    await fireEvent.press(screen.getByTestId('ob-start'));
    // Back to the first slide and its „Anmelden“ at the top.
    await fireEvent(screen.getByTestId('ob-pager'), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 0, y: 0 } },
    });
    await fireEvent.press(screen.getByTestId('ob-top-signin'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/anmelden'));
    await act(async () => answer());
    await settle();
    expect(mockReplace).not.toHaveBeenCalledWith('/tarif');
    expect(mockReplace).toHaveBeenCalledTimes(1);
  });

  it('a mode answer after the screen is gone moves nothing', async () => {
    const answer = lateMode();
    const view = await render(<Welcome />);
    await toLastSlide();
    await fireEvent.press(screen.getByTestId('ob-start'));
    await view.unmount();
    await act(async () => answer());
    await settle();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('the paywall without an account (pay first, plan task 13)', () => {
  it('the paywall without an account shows step 1 of 3, Anmelden, Später and the demo', async () => {
    await showPaywall();
    expect(await screen.findByTestId('paywall-signin')).toBeTruthy();
    // Pay first: the plan is the first of the same three steps, „Konto sichern“ comes next.
    expect(screen.getByLabelText(t('signUpStep', { step: 1, total: 3 }))).toBeTruthy();
    expect(screen.getByText(t('stepCount', { step: 1, total: 3 }))).toBeTruthy();
    expect(screen.getByTestId('next-hint')).toHaveTextContent(
      t('nextHint', { text: t('signUpNextSecure') }),
    );
    expect(t('signUpNextSecure')).toBe('Konto sichern – mit Ihrer E-Mail-Adresse');
    expect(t('paywallSignIn')).toBe('Schon Kunde oder Gratiszugang? Anmelden');
    expect(screen.getByText(t('paywallSignIn'))).toBeTruthy();
    expect(screen.getByTestId('paywall-later')).toBeTruthy();
    expect(screen.getByTestId('paywall-demo')).toBeTruthy();
    // The § 312j button and both plans (2026-12-20: one button for the chosen plan).
    expect(screen.getByTestId('pay')).toBeTruthy();
    expect(screen.getByTestId('plan-year')).toBeTruthy();
    expect(screen.getByTestId('plan-lifetime')).toBeTruthy();
    // „Erst ausprobieren: Demo ansehen“ is a text link under the form, „Später“ after it.
    const ids: string[] = [];
    const walk = (n: { props: { testID?: string }; children: unknown[] | null }) => {
      if (n.props.testID) ids.push(n.props.testID);
      for (const ch of n.children ?? []) if (ch && typeof ch === 'object') walk(ch as typeof n);
    };
    walk(screen.toJSON() as unknown as Parameters<typeof walk>[0]);
    expect(ids.indexOf('pay')).toBeLessThan(ids.indexOf('paywall-demo'));
    expect(ids.indexOf('paywall-demo')).toBeLessThan(ids.indexOf('paywall-later'));
    // No way back (straight from the welcome slides): the ✕ does what „Später“ does.
    expect(mockHeader.headerRight).toBeDefined();
  });

  it('Anmelden counts paywall_signin_tap and opens sign-in', async () => {
    await showPaywall();
    await fireEvent.press(await screen.findByTestId('paywall-signin'));
    expect(track).toHaveBeenCalledWith('paywall_signin_tap');
    expect(mockPush).toHaveBeenCalledWith('/anmelden');
  });

  it('Später without an account opens the e-mail sign-up', async () => {
    await showPaywall();
    await fireEvent.press(await screen.findByTestId('paywall-later'));
    expect(track).toHaveBeenCalledWith('paywall_later');
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/registrieren'));
    // No reminder question without an account (owner decision: the e-mail sign-up instead).
    expect(Alert.alert).not.toHaveBeenCalled();

    // The ✕ in the header does the same.
    jest.clearAllMocks();
    await render(<>{mockHeader.headerRight?.() as ReactElement}</>);
    await fireEvent.press(screen.getByTestId('paywall-close'));
    expect(track).toHaveBeenCalledWith('paywall_later');
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/registrieren'));
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('asks no session route at mount without a session', async () => {
    await showPaywall();
    await screen.findByTestId('paywall-signin');
    await screen.findByTestId('pay');
    await settle();
    expect(count('GET /v1/billing/subscription')).toBe(0);
    expect(count('GET /v1/me')).toBe(0);
    expect(calls.map((c) => c.key).filter((k) => !PUBLIC.has(k))).toEqual([]);
    expect(calls.every((c) => c.bearer === undefined)).toBe(true);
    expect(await getSession()).toBeNull();
  });

  it('a purchase goes on to „Konto sichern“', async () => {
    await showPaywall();
    await screen.findByTestId('paywall-signin');
    await fireEvent.press(await screen.findByTestId('immediate-start'));
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/konto-sichern'));
    expect(purchases.purchaseYearly).toHaveBeenCalledWith(YEAR_PKG, P_ID);
    expect(peekFlag('mustSecure')).toBe(true);
    expect(mockReplace).not.toHaveBeenCalledWith('/benachrichtigung-einrichten');
  });

  it('the server refusing a new account sends the tap to the e-mail sign-up', async () => {
    serve({
      'POST /v1/account/provisional': () => ({ status: 404, body: { error: 'pay_first_off' } }),
    });
    await showPaywall();
    await screen.findByTestId('paywall-signin');
    await fireEvent.press(await screen.findByTestId('immediate-start'));
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/registrieren'));
    expect(purchases.purchaseYearly).not.toHaveBeenCalled();
    expect(await getSession()).toBeNull();
  });

  it('a provisional account without a contract keeps the pay-first paywall, also with the switch off', async () => {
    await setSession(P_TOKEN, 'provisional');
    serve({
      'GET /v1/app/signup-mode': ok({ payFirst: false, couponsEnabled: false }),
      'GET /v1/me': ok({ id: P_ID, email: null, provisional: true }),
    });
    await showPaywall();
    expect(await screen.findByTestId('paywall-signin')).toBeTruthy();
    expect(screen.getByLabelText(t('signUpStep', { step: 1, total: 3 }))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('paywall-later'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/registrieren'));
  });
});

describe('the paywall keeps today’s order (pay first not active)', () => {
  const expectToday = async () => {
    await screen.findByTestId('pay');
    await settle();
    expect(screen.queryByTestId('paywall-signin')).toBeNull();
    expect(screen.queryByLabelText(t('signUpStep', { step: 1, total: 3 }))).toBeNull();
    expect(screen.queryByTestId('paywall-later')).toBeNull();
    expect(mockHeader.headerRight).toBeUndefined();
  };

  it('switch off, signed out: no pay-first parts', async () => {
    serve({ 'GET /v1/app/signup-mode': ok({ payFirst: false, couponsEnabled: false }) });
    await showPaywall();
    await expectToday();
  });

  it('a build without store billing, signed out: no pay-first parts and no mode request', async () => {
    mockStore = false;
    await showPaywall();
    await expectToday();
    expect(count('GET /v1/app/signup-mode')).toBe(0);
  });

  it('a full session: no pay-first parts, the mode is not asked, and a purchase goes on as before', async () => {
    await setSession(A_TOKEN);
    serve({ 'POST /v1/billing/store/prepare': ok({ appUserId: A_ID }) });
    await showPaywall();
    await expectToday();
    expect(count('GET /v1/app/signup-mode')).toBe(0);
    await waitFor(() => expect(count('GET /v1/billing/subscription')).toBeGreaterThan(0));
    await fireEvent.press(screen.getByTestId('immediate-start'));
    await waitFor(() =>
      expect(screen.getByTestId('pay').props.accessibilityState?.disabled).toBeFalsy(),
    );
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/benachrichtigung-einrichten'));
    expect(purchases.purchaseYearly).toHaveBeenCalledWith(YEAR_PKG, A_ID);
    expect(mockReplace).not.toHaveBeenCalledWith('/konto-sichern');
    expect(count('POST /v1/account/provisional')).toBe(0);
  });
});
