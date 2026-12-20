import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useEffect, type ReactNode } from 'react';
import { AppState, BackHandler } from 'react-native';
import { gateTarget } from '@/app/_layout';
import LockOffer from '@/app/app-sperre';
import SecureAccount from '@/app/konto-sichern';
import { api, setUnauthorizedHandler } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { peekOwnedElsewhere, peekSignInIntent, resetPayFirstForTests } from '@/lib/pay-first';
import { clearAccountFlags, getFlag, peekFlag, setFlag } from '@/lib/prefs';
import { effectiveSecure, type SecureState } from '@/lib/profile';
import { clearSession, getSession, setSession } from '@/lib/session';
import { PAY_FIRST_STEP, SIGNUP_STEPS } from '@/lib/signup-steps';

const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
type MockHeader = {
  title?: string;
  headerBackVisible?: boolean;
  gestureEnabled?: boolean;
  headerLeft?: () => unknown;
  headerRight?: () => unknown;
};
let mockHeader: MockHeader = {};
/** Whether this copy of the screen is the one in front (a link or notification may push one on top). */
let mockFocused = true;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useIsFocused: () => mockFocused,
  // Like expo-router, <Stack.Screen options> merges into the screen's options.
  Stack: {
    Screen: ({ options }: { options?: MockHeader }) => {
      const { useLayoutEffect } = jest.requireActual('react') as {
        useLayoutEffect: (effect: () => void) => void;
      };
      useLayoutEffect(() => {
        mockHeader = { ...mockHeader, ...options };
      });
      return null;
    },
  },
  useRouter: () => ({
    replace: mockReplace,
    push: jest.fn(),
    back: jest.fn(),
    navigate: jest.fn(),
    canGoBack: () => false,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/funnel', () => ({ track: jest.fn() }));
jest.mock('@/lib/purchases', () => ({
  ...jest.requireActual('@/lib/purchases'),
  isStoreBillingAvailable: () => true,
  loginPurchases: jest.fn(async () => undefined),
  restoreStorePurchases: jest.fn(async () => undefined),
}));
let mockLockEnabled = false;
jest.mock('@/lib/lock', () => ({
  useLock: () => ({ enabled: mockLockEnabled, setEnabled: jest.fn(async () => true) }),
}));
const mockReload = jest.fn(async () => undefined);
/** The server's `secure` state in the profile: after the purchase the provisional account has a contract. */
let mockServerSecure: SecureState | undefined = 'required';
jest.mock('@/lib/profile', () => ({
  ...jest.requireActual('@/lib/profile'),
  useOptionalProfile: () => ({ reload: mockReload, secure: mockServerSecure }),
}));

const P_TOKEN = 'provisional-token-00000000000000000001';
const A_TOKEN = 'session-token-0000000000000000000002';
const A_ID = '2b9e4f70-1c3d-4a5b-8e6f-7a8b9c0d1e22';

/** What happened, in order (auth, RevenueCat and the requests made with the joined account). */
const order: string[] = [];
const mockAuth = {
  signedIn: true as boolean | undefined,
  account: true as boolean | undefined,
  provisional: true as boolean | undefined,
  /** The gate's profile input (really from ProfileProvider; reset to undefined after a sign-out). */
  newAccount: false as boolean | undefined,
  // Like the real one: the same session is a full one now (E1/E2).
  secured: jest.fn(async () => {
    order.push('secured');
    setAuth({ provisional: false });
  }),
  // Like the real one: the joined account's session replaces the provisional one.
  adoptSession: jest.fn(async (token: string) => {
    order.push('adopt');
    await setSession(token, 'full');
    setAuth({ signedIn: true, account: true, provisional: false });
  }),
  signOut: jest.fn(async () => undefined),
};
// The auth state re-renders its readers like the real context does (a sign-out after a 401).
let mockAuthVersion = 0;
const mockAuthListeners = new Set<() => void>();
function setAuth(patch: Partial<typeof mockAuth>) {
  Object.assign(mockAuth, patch);
  mockAuthVersion++;
  mockAuthListeners.forEach((l) => l());
}
jest.mock('@/lib/auth', () => ({
  useAuth: () => {
    const { useSyncExternalStore } = jest.requireActual('react') as {
      useSyncExternalStore: (s: (l: () => void) => () => void, get: () => number) => number;
    };
    useSyncExternalStore(
      (l) => {
        mockAuthListeners.add(l);
        return () => mockAuthListeners.delete(l);
      },
      () => mockAuthVersion,
    );
    return mockAuth;
  },
}));

/**
 * expo-router 58 does not navigate synchronously: `router.replace` is queued and drained in a later
 * commit, so `useSegments()` keeps the old screen meanwhile. Here every replace is queued and applied
 * when the test lets time pass (`settle`, inside act; the last one wins), so every commit before that
 * still sees the old screen. More than 50 navigations stop queueing, so a loop fails by assertion
 * instead of hanging the run.
 */
let mockSegment = 'konto-sichern';
let navigations = 0;
const queued: unknown[] = [];
const segmentOf = (to: unknown) => {
  const path = typeof to === 'string' ? to : (to as { pathname: string }).pathname;
  return path === '/' ? '(tabs)' : path.slice(1);
};
/** Lands on the last queued screen; called inside act only. */
function drainNavigation() {
  const last = queued.at(-1);
  if (last === undefined) return;
  queued.length = 0;
  mockSegment = segmentOf(last);
  setAuth({});
}
function navigateTo(to: unknown) {
  if (++navigations > 50) return;
  queued.push(to);
}
let mockOnboarded = true;

/**
 * The root layout's gate with the real `gateTarget`, `effectiveSecure`, the sign-in intent and the
 * owned-elsewhere hold, on the stale segment until the queue drains. Like ProfileProvider, a sign-out
 * resets the profile (`newAccount`) in the next commit, and the gate runs once more on that, still on
 * the old screen (review 2026-12-20).
 */
function GateLike({ children }: { children: ReactNode }) {
  // Subscribed through useAuth (setAuth re-renders it); the profile input comes from the mock state.
  const { signedIn, provisional } = useAuth();
  const newAccount = mockAuth.newAccount;
  const first = mockSegment;
  const secure = effectiveSecure({
    server: signedIn ? mockServerSecure : undefined,
    mustSecure: peekFlag('mustSecure') ?? false,
    provisional,
  });
  useEffect(() => {
    if (signedIn === false && newAccount !== undefined) setAuth({ newAccount: undefined });
  }, [signedIn, newAccount]);
  useEffect(() => {
    const target = gateTarget({
      signedIn: Boolean(signedIn),
      first,
      onboarded: mockOnboarded,
      newAccount,
      lockEnabled: true,
      payFirst: true,
      provisional,
      secure,
      signInIntent: peekSignInIntent(),
      ownedElsewhere: peekOwnedElsewhere(),
    });
    if (target) mockReplace(target);
  }, [signedIn, newAccount, first, provisional, secure]);
  return <>{children}</>;
}

const purchases = jest.requireMock('@/lib/purchases') as {
  loginPurchases: jest.Mock;
  restoreStorePurchases: jest.Mock;
};

type Answer = { status?: number; body?: unknown } | 'network';
type Route = (init: RequestInit) => Answer | Promise<Answer>;
const calls: { key: string; body: unknown; auth?: string }[] = [];
const bearer = (init: RequestInit) =>
  (init.headers as Record<string, string> | undefined)?.authorization;

/** The fake API: `METHOD /path` → answer. Unknown routes answer `{}`. */
function serve(routes: Record<string, Route>) {
  calls.length = 0;
  global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url.replace('https://api.test', '')}`;
    calls.push({
      key,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      auth: bearer(init),
    });
    if (key === 'POST /v1/billing/store/sync' && bearer(init) === `Bearer ${A_TOKEN}`)
      order.push('sync');
    const a = routes[key] ? await routes[key](init) : { body: {} };
    if (a === 'network') throw new TypeError('Network request failed');
    const status = a.status ?? 200;
    return { ok: status < 300, status, json: async () => a.body ?? {} } as Response;
  }) as unknown as typeof fetch;
}
const count = (key: string) => calls.filter((c) => c.key === key).length;

const REQUEST = 'POST /v1/account/secure/request';
const VERIFY = 'POST /v1/account/secure/verify';
const SYNC = 'POST /v1/billing/store/sync';
const requested: Route = () => ({ status: 202, body: { ok: true } });
const active: Route = () => ({ body: { status: 'active' } });

/** Lets pending requests and effects finish inside act, then lands on a queued screen. */
const settle = (ms = 50) =>
  act(async () => {
    await new Promise((r) => setTimeout(r, ms));
    drainNavigation();
    await new Promise((r) => setTimeout(r, 0));
  });

async function askCode(email = 'kim@example.de') {
  await fireEvent.changeText(screen.getByLabelText(t('email')), email);
  await fireEvent.press(screen.getByLabelText(t('sendCode')));
  await screen.findByText(t('codeTitle'));
}
async function typeCode(code = '482913') {
  await fireEvent.changeText(screen.getByLabelText(t('codeLabel')), code);
  // The check, a follow-up question and the screen's answer all land inside act.
  await settle(120);
}
const showScreen = async () => {
  await render(
    <GateLike>
      <SecureAccount />
    </GateLike>,
  );
  await screen.findByLabelText(t('signUpStep', { step: 2, total: 3 }));
};
const FACE_ID_OFFER = { pathname: '/app-sperre', params: { next: 'alerts' } };
const SIGN_IN_KIM = { pathname: '/anmelden', params: { email: 'kim@example.de' } };
/** The last navigation wins: where the person ends up. */
const landedOn = () => mockReplace.mock.calls.at(-1)?.[0];
/** Ended there: the last queued navigation, and the queue has drained onto that screen. */
async function expectLandedOn(target: unknown) {
  for (let i = 0; i < 20; i++) {
    await settle(30);
    if (queued.length === 0 && mockSegment === segmentOf(target)) break;
  }
  expect(landedOn()).toEqual(target);
  expect(mockSegment).toBe(segmentOf(target));
  await settle(60);
  expect(landedOn()).toEqual(target);
  expect(navigations).toBeLessThan(10);
}

/** React's act warnings would mean an update the test did not wait for: the output stays clean. */
let consoleError: jest.SpyInstance;
afterEach(() => {
  const actWarnings = consoleError.mock.calls.filter(([m]) =>
    /not wrapped in act|not configured to support act/.test(String(m)),
  );
  consoleError.mockRestore();
  expect(actWarnings).toEqual([]);
});

beforeEach(async () => {
  jest.clearAllMocks();
  consoleError = jest.spyOn(console, 'error');
  order.length = 0;
  mockParams = {};
  mockHeader = {};
  mockLockEnabled = false;
  mockFocused = true;
  mockSegment = 'konto-sichern';
  mockOnboarded = true;
  navigations = 0;
  queued.length = 0;
  mockServerSecure = 'required';
  resetPayFirstForTests();
  mockReplace.mockImplementation(navigateTo);
  setAuth({ signedIn: true, account: true, provisional: true, newAccount: false });
  await clearSession();
  await clearAccountFlags();
  await setSession(P_TOKEN, 'provisional');
  // Like the real AuthProvider: a 401 for the current session drops it, a few steps later.
  setUnauthorizedHandler(() => {
    void clearSession().then(() =>
      setAuth({ signedIn: false, account: false, provisional: false }),
    );
  });
  purchases.loginPurchases.mockImplementation(async (id: string) => {
    order.push(`login:${id}`);
  });
  purchases.restoreStorePurchases.mockImplementation(async (id: string) => {
    order.push(`restore:${id}`);
  });
  serve({ [SYNC]: active, [REQUEST]: requested });
});

describe('„Konto sichern“ after the purchase (pay first)', () => {
  it('shows step 2 of 3, the title and the purchase line', async () => {
    expect(PAY_FIRST_STEP.secure).toBe(2);
    expect(SIGNUP_STEPS).toBe(3);
    await render(<SecureAccount />);
    expect(await screen.findByLabelText('Schritt 2 von 3')).toBeTruthy();
    expect(screen.getByText('Fast geschafft – Konto sichern')).toBeTruthy();
    expect(
      screen.getByText(
        'Ihr Kauf ist erfolgt. Die Vertragsbestätigung senden wir an diese E-Mail-Adresse.',
      ),
    ).toBeTruthy();
    expect(track).toHaveBeenCalledWith('secure_view');
  });

  it('shows no way out', async () => {
    await showScreen();
    const noExit = () => {
      expect(screen.queryByLabelText(t('back'))).toBeNull();
      for (const id of [
        'paywall-later',
        'paywall-close',
        'auth-demo',
        'paywall-demo',
        'to-signin',
        'to-signup',
      ])
        expect(screen.queryByTestId(id)).toBeNull();
      expect(screen.queryByLabelText(t('signOut'))).toBeNull();
      expect(screen.queryByLabelText(t('demoOpen'))).toBeNull();
      expect(screen.queryByLabelText(t('paywallLater'))).toBeNull();
      // „Anmelden“ would be a way to another account; the code button says „Bestätigen“.
      expect(screen.queryByLabelText(t('obHaveAccount'))).toBeNull();
    };
    noExit();
    expect(mockHeader.headerBackVisible).toBe(false);
    expect(mockHeader.gestureEnabled).toBe(false);
    expect(mockHeader.headerLeft?.()).toBeNull();
    expect(mockHeader.headerRight).toBeUndefined();
    await askCode();
    noExit();
    expect(screen.getByLabelText(t('secureSubmit'))).toBeTruthy();
    // The secure mail carries the code only, no link to tap.
    expect(screen.queryByText(t('codeHint'))).toBeNull();
  });

  it('swallows the Android back button', async () => {
    type OnBack = Parameters<typeof BackHandler.addEventListener>[1];
    const handlers: OnBack[] = [];
    const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, h) => {
      if (event === 'hardwareBackPress') handlers.push(h);
      return { remove: jest.fn() };
    });
    try {
      await showScreen();
      expect(handlers.length).toBeGreaterThan(0);
      for (const h of handlers) expect(h({} as Parameters<OnBack>[0])).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it('sends the code to the secure endpoints', async () => {
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ body: { outcome: 'attached' } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    const request = calls.find((c) => c.key === REQUEST)!;
    expect(request.body).toEqual({ email: 'kim@example.de' });
    expect(request.auth).toBe(`Bearer ${P_TOKEN}`);
    const verify = calls.find((c) => c.key === VERIFY)!;
    expect(verify.body).toEqual({ code: '482913', platform: 'ios' });
    expect(verify.auth).toBe(`Bearer ${P_TOKEN}`);
    expect(calls.filter((c) => c.key.includes('/v1/auth/email'))).toEqual([]);
    expect(track).toHaveBeenCalledWith('secure_code_sent');
  });

  it('attached: the session becomes full and the Face ID offer follows', async () => {
    await setFlag('mustSecure', true);
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ body: { outcome: 'attached' } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(FACE_ID_OFFER));
    expect(mockAuth.secured).toHaveBeenCalledTimes(1);
    expect(mockAuth.adoptSession).not.toHaveBeenCalled();
    expect(await getFlag('mustSecure')).toBe(false);
    expect(mockReload).toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith('secure_done');
    expect(track).not.toHaveBeenCalledWith('secure_existing');
    expect(mockReplace).not.toHaveBeenCalledWith('/');
    expect(mockReplace).toHaveBeenCalledTimes(1);
    // The profile (its `secure` state) is fresh before the next screen asks the gate.
    expect(mockReload.mock.invocationCallOrder[0]).toBeLessThan(
      mockReplace.mock.invocationCallOrder[0]!,
    );
  });

  it('attached with the app lock on goes straight to the notification set-up', async () => {
    mockLockEnabled = true;
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ body: { outcome: 'replaced_empty' } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/benachrichtigung-einrichten'));
    expect(mockAuth.secured).toHaveBeenCalledTimes(1);
    // E2 replaced an empty account: counted as an existing address.
    expect(track).toHaveBeenCalledWith('secure_done');
    expect(track).toHaveBeenCalledWith('secure_existing');
  });

  it('joined_existing: switches to the existing account, restores and syncs', async () => {
    await setFlag('mustSecure', true);
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({
        body: {
          outcome: 'joined_existing',
          token: A_TOKEN,
          expiresAt: '2028-01-24T10:00:00.000Z',
        },
      }),
      'GET /v1/me': (init) =>
        bearer(init) === `Bearer ${A_TOKEN}`
          ? { body: { id: A_ID, provisional: false } }
          : { status: 401, body: { error: 'not_signed_in' } },
    });
    await showScreen();
    await askCode();
    await typeCode();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(FACE_ID_OFFER));
    expect(order).toEqual(['adopt', `login:${A_ID}`, `restore:${A_ID}`, 'sync']);
    expect(mockAuth.adoptSession).toHaveBeenCalledWith(A_TOKEN);
    expect(mockAuth.secured).not.toHaveBeenCalled();
    expect(await getSession()).toBe(A_TOKEN);
    expect(await getFlag('mustSecure')).toBe(false);
    expect(track).toHaveBeenCalledWith('secure_done');
    expect(track).toHaveBeenCalledWith('secure_existing');
    expect(mockReload).toHaveBeenCalled();
  });

  it('joined_existing: a failed restore still syncs and continues', async () => {
    purchases.restoreStorePurchases.mockRejectedValueOnce(new Error('store unavailable'));
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ body: { outcome: 'joined_existing', token: A_TOKEN } }),
      'GET /v1/me': () => ({ body: { id: A_ID, provisional: false } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(FACE_ID_OFFER));
    expect(order).toContain('sync');
  });

  it('email_unavailable returns to the e-mail step with its message', async () => {
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ status: 400, body: { error: 'email_unavailable' } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    expect(await screen.findByText(t('secureEmailUnavailable'))).toBeTruthy();
    expect(screen.getByLabelText(t('email'))).toBeTruthy();
    expect(screen.queryByLabelText(t('codeLabel'))).toBeNull();
    expect(mockAuth.secured).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('a wrong code says so and keeps the code step', async () => {
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ status: 400, body: { error: 'code_wrong', attemptsLeft: 4 } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    expect(await screen.findByText(t('codeInvalid'))).toBeTruthy();
    expect(screen.getByLabelText(t('codeLabel'))).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('owned_elsewhere clears mustSecure and offers Anmelden', async () => {
    await setFlag('mustSecure', true);
    serve({ [SYNC]: () => ({ body: { status: 'owned_elsewhere' } }) });
    await render(<SecureAccount />);
    expect(await screen.findByText(t('storeErrOtherAccount', { store: 'Apple' }))).toBeTruthy();
    expect(await getFlag('mustSecure')).toBe(false);
    // Nothing to secure on this account: the purchase belongs to another one.
    expect(screen.queryByLabelText(t('email'))).toBeNull();
    // The gate keeps the person here (no contract on this account, so no `required`): task 11.
    expect(peekOwnedElsewhere()).toBe('banner');
    await fireEvent.press(screen.getByLabelText(t('obHaveAccount')));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/anmelden'));
    expect(await getFlag('restoreAfterSignIn')).toBe(true);
    expect(peekOwnedElsewhere()).toBe('signIn');
    expect(count(SYNC)).toBe(1);
  });

  it('owned_elsewhere keeps the person on „Konto sichern“ until „Anmelden“, then the sign-in holds', async () => {
    await setFlag('mustSecure', true);
    // Nothing on this provisional account: the purchase belongs to another (verified) one.
    mockServerSecure = 'none';
    serve({ [SYNC]: () => ({ body: { status: 'owned_elsewhere' } }) });
    await render(
      <GateLike>
        <SecureAccount />
      </GateLike>,
    );
    expect(await screen.findByText(t('storeErrOtherAccount', { store: 'Apple' }))).toBeTruthy();
    expect(await getFlag('mustSecure')).toBe(false);
    // The gate runs again (now without `required`): still here, never the paywall.
    await act(async () => setAuth({ newAccount: true }));
    await settle();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockSegment).toBe('konto-sichern');
    await fireEvent.press(screen.getByLabelText(t('obHaveAccount')));
    // A gate run on the stale screen before the navigation lands has the same target.
    await act(async () => setAuth({ newAccount: false }));
    await expectLandedOn('/anmelden');
    expect(mockReplace).not.toHaveBeenCalledWith('/tarif');
    expect(mockAuth.provisional).toBe(true);
    expect(await getFlag('restoreAfterSignIn')).toBe(true);
  });

  it('a purchase the store still holds back (Ask to Buy) offers „Zurück zum Tarif“ when the server has no contract', async () => {
    jest.useFakeTimers();
    try {
      await setFlag('mustSecure', true);
      mockServerSecure = 'none';
      serve({ [SYNC]: () => ({ body: { status: 'pending' } }) });
      await render(<SecureAccount />);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      // While the screen still checks: no way out.
      expect(screen.queryByLabelText(t('securePendingBack'))).toBeNull();
      for (let i = 0; i < 6; i++)
        await act(async () => {
          await jest.advanceTimersByTimeAsync(2000);
        });
      expect(count(SYNC)).toBe(6);
      // The server's word is read fresh before the way out shows.
      expect(mockReload).toHaveBeenCalled();
      expect(t('securePendingBack')).toBe('Zurück zum Tarif');
      const back = screen.getByLabelText(t('securePendingBack'));
      // The e-mail form stays: a verified address is still possible.
      expect(screen.getByLabelText(t('email'))).toBeTruthy();
      await fireEvent.press(back);
      expect(await getFlag('mustSecure')).toBe(false);
      expect(mockReplace).toHaveBeenCalledWith('/tarif');
      expect(mockReplace).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('no way back to the plan while the server has a contract, or once the store says active', async () => {
    jest.useFakeTimers();
    try {
      serve({ [SYNC]: () => ({ body: { status: 'pending' } }) });
      const view = await render(<SecureAccount />);
      for (let i = 0; i < 8; i++)
        await act(async () => {
          await jest.advanceTimersByTimeAsync(2000);
        });
      expect(count(SYNC)).toBe(6);
      expect(screen.queryByLabelText(t('securePendingBack'))).toBeNull();
      await view.unmount();

      mockServerSecure = 'none';
      serve({ [SYNC]: () => ({ body: { status: 'active' } }) });
      await render(<SecureAccount />);
      for (let i = 0; i < 8; i++)
        await act(async () => {
          await jest.advanceTimersByTimeAsync(2000);
        });
      expect(screen.queryByLabelText(t('securePendingBack'))).toBeNull();
      expect(mockReplace).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('a full session that lands here clears the flag and leaves to Start', async () => {
    setAuth({ provisional: false });
    await setFlag('mustSecure', true);
    await render(<SecureAccount />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
    expect(await getFlag('mustSecure')).toBe(false);
    expect(track).not.toHaveBeenCalledWith('secure_view');
    expect(count(SYNC)).toBe(0);
  });

  it('409 already_secured (the answer of an earlier try was lost) continues as secured', async () => {
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ status: 409, body: { error: 'already_secured' } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(FACE_ID_OFFER));
    expect(mockAuth.secured).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('secure_done');
  });

  it('409 on the code request continues as secured without counting a sent code', async () => {
    serve({
      [SYNC]: active,
      [REQUEST]: () => ({ status: 409, body: { error: 'already_secured' } }),
    });
    await showScreen();
    await fireEvent.changeText(screen.getByLabelText(t('email')), 'kim@example.de');
    await fireEvent.press(screen.getByLabelText(t('sendCode')));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(FACE_ID_OFFER));
    await settle();
    expect(mockAuth.secured).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('secure_done');
    expect(track).not.toHaveBeenCalledWith('secure_code_sent');
  });

  it('too many code requests or checks say so (429)', async () => {
    serve({
      [SYNC]: active,
      [REQUEST]: () => ({ status: 429, body: { error: 'rate_limited', retryAfterSeconds: 600 } }),
    });
    await showScreen();
    await fireEvent.changeText(screen.getByLabelText(t('email')), 'kim@example.de');
    await fireEvent.press(screen.getByLabelText(t('sendCode')));
    expect(await screen.findByText(t('tooManyTries'))).toBeTruthy();

    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ status: 429, body: { error: 'rate_limited', retryAfterSeconds: 600 } }),
    });
    await askCode();
    await typeCode();
    expect(await screen.findByText(t('tooManyTries'))).toBeTruthy();
    expect(screen.getByLabelText(t('codeLabel'))).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('a late owned_elsewhere answer wins over a code check that just started', async () => {
    await setFlag('mustSecure', true);
    let releaseSync!: () => void;
    serve({
      [REQUEST]: requested,
      [SYNC]: () =>
        new Promise<Answer>((r) => {
          releaseSync = () => r({ body: { status: 'owned_elsewhere' } });
        }),
      [VERIFY]: () => ({ body: { outcome: 'attached' } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    expect(count(VERIFY)).toBe(0);
    await act(async () => releaseSync());
    expect(await screen.findByText(t('storeErrOtherAccount', { store: 'Apple' }))).toBeTruthy();
    await settle();
    expect(count(VERIFY)).toBe(0);
    expect(await getFlag('mustSecure')).toBe(false);
    expect(mockAuth.secured).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('a failed answer after the code (carried from review)', () => {
  /** Every gate run had the one target: never the bare sign-in or the welcome slides. */
  const noBareSignIn = () => {
    expect(mockReplace).not.toHaveBeenCalledWith('/anmelden');
    expect(mockReplace).not.toHaveBeenCalledWith('/willkommen');
    expect(mockReplace).not.toHaveBeenCalledWith('/');
  };

  it('a 500 after joining an existing account leads to the sign-in with the address', async () => {
    await setFlag('mustSecure', true);
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ status: 500, body: { error: 'internal' } }),
      // The provisional session was revoked by the join (E3).
      'GET /v1/me': () => ({ status: 401, body: { error: 'not_signed_in' } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    await expectLandedOn(SIGN_IN_KIM);
    // Signed out, and the gate ran again on the profile reset while the queue was still on this screen.
    expect(mockAuth.account).toBe(false);
    expect(mockAuth.newAccount).toBeUndefined();
    noBareSignIn();
    expect(peekSignInIntent()).toBe('kim@example.de');
    expect(await getFlag('restoreAfterSignIn')).toBe(true);
    expect(await getFlag('mustSecure')).toBe(false);
    expect(mockAuth.secured).not.toHaveBeenCalled();
    expect(mockAuth.adoptSession).not.toHaveBeenCalled();
    // E3 happened: the step counts as done, with an existing account.
    expect(track).toHaveBeenCalledWith('secure_done');
    expect(track).toHaveBeenCalledWith('secure_existing');
  });

  it('the same before the first onboarding flag: never the welcome slides', async () => {
    mockOnboarded = false;
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => 'network',
      'GET /v1/me': () => ({ status: 401, body: { error: 'not_signed_in' } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    await expectLandedOn(SIGN_IN_KIM);
    noBareSignIn();
  });

  it('a bare 401 on the code check leads to the sign-in with the address, not counted as secured', async () => {
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ status: 401, body: { error: 'not_signed_in' } }),
    });
    await showScreen();
    await askCode('kim@example.de');
    await typeCode();
    await expectLandedOn(SIGN_IN_KIM);
    noBareSignIn();
    expect(await getFlag('restoreAfterSignIn')).toBe(true);
    expect(track).not.toHaveBeenCalledWith('secure_done');
    expect(track).not.toHaveBeenCalledWith('secure_existing');
  });

  it('no answer and no follow-up answer: a later 401 on a new code request leads to the sign-in with the address', async () => {
    serve({
      // Not settled yet: a store check would resume after a failed code check.
      [SYNC]: () => ({ body: { status: 'pending' } }),
      [REQUEST]: requested,
      [VERIFY]: () => 'network',
      'GET /v1/me': () => 'network',
    });
    await showScreen();
    await askCode('kim@example.de');
    const syncsBefore = count(SYNC);
    await typeCode();
    expect(await screen.findByText(t('error'))).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
    // The outcome is unknown: no store check runs meanwhile.
    await settle(100);
    expect(count(SYNC)).toBe(syncsBefore);
    // The join had happened: the provisional session is revoked. Another address, a new code: 401.
    serve({ [REQUEST]: () => ({ status: 401, body: { error: 'not_signed_in' } }) });
    await fireEvent.press(screen.getByLabelText(t('codeOtherEmail')));
    await fireEvent.changeText(screen.getByLabelText(t('email')), 'other@example.de');
    await fireEvent.press(screen.getByLabelText(t('sendCode')));
    await expectLandedOn(SIGN_IN_KIM);
    noBareSignIn();
    expect(mockAuth.account).toBe(false);
    expect(await getFlag('restoreAfterSignIn')).toBe(true);
    expect(await getFlag('mustSecure')).toBe(false);
  });

  it('no answer and no follow-up answer: a 401 on a request this screen did not make leads to the sign-in with the address', async () => {
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => 'network',
      'GET /v1/me': () => 'network',
    });
    await showScreen();
    await askCode('kim@example.de');
    await typeCode();
    expect(await screen.findByText(t('error'))).toBeTruthy();
    // The gate's device registration on a return to the foreground, say: the revoked session answers 401.
    serve({ 'POST /v1/app/devices': () => ({ status: 401, body: { error: 'not_signed_in' } }) });
    await act(async () => {
      await api('/v1/app/devices', { body: { token: 'fcm' } }).catch(() => undefined);
    });
    await expectLandedOn(SIGN_IN_KIM);
    noBareSignIn();
    expect(await getFlag('restoreAfterSignIn')).toBe(true);
    expect(await getFlag('mustSecure')).toBe(false);
    expect(track).toHaveBeenCalledWith('secure_existing');
  });

  it('a 401 on a foreign request while the code is checked leads to the sign-in with this address', async () => {
    let releaseVerify!: (a: Answer) => void;
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () =>
        new Promise<Answer>((r) => {
          releaseVerify = r;
        }),
      'POST /v1/app/devices': () => ({ status: 401, body: { error: 'not_signed_in' } }),
    });
    await showScreen();
    await askCode('kim@example.de');
    await typeCode();
    expect(count(VERIFY)).toBe(1);
    // The join (E3) revoked this session; another request learns it before the check's answer.
    await act(async () => {
      await api('/v1/app/devices', { body: { token: 'fcm' } }).catch(() => undefined);
    });
    await expectLandedOn(SIGN_IN_KIM);
    expect(peekSignInIntent()).toBe('kim@example.de');
    noBareSignIn();
    // The check's own answer for the revoked session: the sign-in stays the target.
    await act(async () => releaseVerify({ status: 401, body: { error: 'not_signed_in' } }));
    await expectLandedOn(SIGN_IN_KIM);
    noBareSignIn();
    expect(await getFlag('restoreAfterSignIn')).toBe(true);
    expect(mockAuth.secured).not.toHaveBeenCalled();
  });

  it('… and the join answering with its session switches to it and clears the sign-in intent', async () => {
    let releaseVerify!: (a: Answer) => void;
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () =>
        new Promise<Answer>((r) => {
          releaseVerify = r;
        }),
      'POST /v1/app/devices': () => ({ status: 401, body: { error: 'not_signed_in' } }),
      'GET /v1/me': () => ({ body: { id: A_ID, provisional: false } }),
    });
    await showScreen();
    await askCode('kim@example.de');
    await typeCode();
    await act(async () => {
      await api('/v1/app/devices', { body: { token: 'fcm' } }).catch(() => undefined);
    });
    await expectLandedOn(SIGN_IN_KIM);
    await act(async () => releaseVerify({ body: { outcome: 'joined_existing', token: A_TOKEN } }));
    await expectLandedOn(FACE_ID_OFFER);
    expect(mockAuth.adoptSession).toHaveBeenCalledWith(A_TOKEN);
    expect(peekSignInIntent()).toBeNull();
    expect(order).toEqual(['adopt', `login:${A_ID}`, `restore:${A_ID}`, 'sync']);
  });

  it('… and a session dropped meanwhile never turns full on a stray answer', async () => {
    let releaseVerify!: (a: Answer) => void;
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () =>
        new Promise<Answer>((r) => {
          releaseVerify = r;
        }),
      'POST /v1/app/devices': () => ({ status: 401, body: { error: 'not_signed_in' } }),
    });
    await showScreen();
    await askCode('kim@example.de');
    await typeCode();
    await act(async () => {
      await api('/v1/app/devices', { body: { token: 'fcm' } }).catch(() => undefined);
    });
    await act(async () => releaseVerify({ body: { outcome: 'attached' } }));
    await expectLandedOn(SIGN_IN_KIM);
    expect(mockAuth.secured).not.toHaveBeenCalled();
    expect(peekSignInIntent()).toBe('kim@example.de');
  });

  it('a 401 on a foreign request without an unanswered code check leaves it to the gate', async () => {
    serve({ [SYNC]: active, 'POST /v1/app/devices': () => ({ status: 401, body: {} }) });
    await showScreen();
    await act(async () => {
      await api('/v1/app/devices', { body: { token: 'fcm' } }).catch(() => undefined);
    });
    await expectLandedOn('/anmelden');
    expect(peekSignInIntent()).toBeNull();
    expect(await getFlag('restoreAfterSignIn')).toBe(false);
  });

  it('no answer, then a new code request that the server answers: the store check resumes and the screen carries on', async () => {
    serve({
      [SYNC]: () => ({ body: { status: 'pending' } }),
      [REQUEST]: requested,
      [VERIFY]: () => 'network',
      'GET /v1/me': () => 'network',
    });
    await showScreen();
    await askCode('kim@example.de');
    await typeCode();
    expect(await screen.findByText(t('error'))).toBeTruthy();
    const syncsBefore = count(SYNC);
    // The session lives (a new code was sent): the store check runs again.
    await fireEvent.press(screen.getByLabelText(t('codeOtherEmail')));
    await askCode('other@example.de');
    await waitFor(() => expect(count(SYNC)).toBe(syncsBefore + 1));
    serve({ [VERIFY]: () => ({ status: 401, body: { error: 'not_signed_in' } }) });
    await typeCode();
    // A 401 on the code check itself still means E3 for this check's address.
    await expectLandedOn({ pathname: '/anmelden', params: { email: 'other@example.de' } });
  });

  it('a lost answer after the address was attached continues as secured', async () => {
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => 'network',
      'GET /v1/me': () => ({ body: { id: 'p', provisional: false } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(FACE_ID_OFFER));
    expect(mockAuth.secured).toHaveBeenCalledTimes(1);
  });

  it('a server error before anything changed keeps the code step with an error', async () => {
    serve({
      [SYNC]: active,
      [REQUEST]: requested,
      [VERIFY]: () => ({ status: 500, body: { error: 'internal' } }),
      'GET /v1/me': () => ({ body: { id: 'p', provisional: true } }),
    });
    await showScreen();
    await askCode();
    await typeCode();
    expect(await screen.findByText(t('error'))).toBeTruthy();
    expect(screen.getByLabelText(t('codeLabel'))).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockAuth.secured).not.toHaveBeenCalled();
  });
});

describe('the store check on this screen', () => {
  it('sends no other request while the code is checked', async () => {
    const appHandlers: ((s: string) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, h) => {
      appHandlers.push(h as (s: string) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    try {
      let releaseSync!: () => void;
      let releaseVerify!: () => void;
      serve({
        [REQUEST]: requested,
        // The first store check is still on its way when the code is typed.
        [SYNC]: () =>
          new Promise<Answer>((r) => {
            releaseSync = () => r({ body: { status: 'pending' } });
          }),
        [VERIFY]: () =>
          new Promise<Answer>((r) => {
            releaseVerify = () => r({ body: { outcome: 'attached' } });
          }),
      });
      await showScreen();
      await askCode();
      expect(count(SYNC)).toBe(1);
      await typeCode();
      // The code waits for the store check already on its way …
      expect(count(VERIFY)).toBe(0);
      await act(async () => releaseSync());
      await settle();
      expect(count(VERIFY)).toBe(1);
      // … and while it is checked, nothing else starts: no store check, not even back in the foreground.
      await act(async () => appHandlers.forEach((h) => h('active')));
      await settle();
      expect(count(SYNC)).toBe(1);
      await act(async () => releaseVerify());
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(FACE_ID_OFFER));
      expect(count(SYNC)).toBe(1);
    } finally {
      spy.mockImplementation(
        () => ({ remove: jest.fn() }) as unknown as ReturnType<typeof AppState.addEventListener>,
      );
    }
  });

  it('checks the purchase up to six times, every two seconds, and again back in the foreground', async () => {
    const appHandlers: ((s: string) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, h) => {
      appHandlers.push(h as (s: string) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    jest.useFakeTimers();
    try {
      serve({ [SYNC]: () => ({ body: { status: 'pending' } }) });
      await render(<SecureAccount />);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(count(SYNC)).toBe(1);
      for (let i = 0; i < 8; i++)
        await act(async () => {
          await jest.advanceTimersByTimeAsync(2000);
        });
      expect(count(SYNC)).toBe(6);
      // Back from the store or the mail app: one more series.
      await act(async () => appHandlers.forEach((h) => h('active')));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(count(SYNC)).toBe(7);
      // An active purchase ends the checks.
      serve({ [SYNC]: active });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(2000);
      });
      expect(count(SYNC)).toBe(1);
      for (let i = 0; i < 4; i++)
        await act(async () => {
          await jest.advanceTimersByTimeAsync(2000);
        });
      expect(count(SYNC)).toBe(1);
      // Already active: coming back to the app checks nothing more.
      await act(async () => appHandlers.forEach((h) => h('active')));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(2000);
      });
      expect(count(SYNC)).toBe(1);
    } finally {
      jest.useRealTimers();
      spy.mockImplementation(
        () => ({ remove: jest.fn() }) as unknown as ReturnType<typeof AppState.addEventListener>,
      );
    }
  });
});

describe('a copy of the screen that is not in front (task 11 review)', () => {
  it('does nothing: no checks, no back button, no navigation', async () => {
    const appHandlers: ((s: string) => void)[] = [];
    const appSpy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, h) => {
      appHandlers.push(h as (s: string) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    type OnBack = Parameters<typeof BackHandler.addEventListener>[1];
    const backHandlers: OnBack[] = [];
    const backSpy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, h) => {
      if (event === 'hardwareBackPress') backHandlers.push(h);
      return { remove: jest.fn() };
    });
    try {
      mockFocused = false;
      await setFlag('mustSecure', true);
      serve({ [SYNC]: active });
      await render(<SecureAccount />);
      await settle();
      await act(async () => appHandlers.forEach((h) => h('active')));
      await settle();
      expect(count(SYNC)).toBe(0);
      expect(backHandlers).toEqual([]);
      expect(track).not.toHaveBeenCalledWith('secure_view');
      // The copy in front secured the account: this one never navigates on its own.
      await act(async () => setAuth({ provisional: false }));
      await settle();
      expect(mockReplace).not.toHaveBeenCalled();
      expect(await getFlag('mustSecure')).toBe(true);
    } finally {
      backSpy.mockRestore();
      appSpy.mockImplementation(
        () => ({ remove: jest.fn() }) as unknown as ReturnType<typeof AppState.addEventListener>,
      );
    }
  });

  it('starts the checks once it comes to the front, and stops them when it leaves it', async () => {
    jest.useFakeTimers();
    try {
      mockFocused = false;
      serve({ [SYNC]: () => ({ body: { status: 'pending' } }) });
      await render(<SecureAccount />);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(count(SYNC)).toBe(0);
      mockFocused = true;
      await act(async () => setAuth({}));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(count(SYNC)).toBe(1);
      expect(track).toHaveBeenCalledWith('secure_view');
      // Another screen is pushed on top: the series stops.
      mockFocused = false;
      await act(async () => setAuth({}));
      for (let i = 0; i < 4; i++)
        await act(async () => {
          await jest.advanceTimersByTimeAsync(2000);
        });
      expect(count(SYNC)).toBe(1);
      // Back in front (the gate went back to it): checks again, the screen view counted once.
      mockFocused = true;
      await act(async () => setAuth({}));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(count(SYNC)).toBe(2);
      expect((track as jest.Mock).mock.calls.filter(([s]) => s === 'secure_view')).toHaveLength(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('the Face ID offer after „Konto sichern“', () => {
  it('next=alerts on the Face ID offer continues to the notification set-up', async () => {
    mockParams = { next: 'alerts' };
    await render(<LockOffer />);
    await fireEvent.press(await screen.findByTestId('lock-no'));
    expect(mockReplace).toHaveBeenCalledWith('/benachrichtigung-einrichten');
  });

  it('switching Face ID on continues there too', async () => {
    mockParams = { next: 'alerts' };
    await render(<LockOffer />);
    await fireEvent.press(await screen.findByTestId('lock-yes'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/benachrichtigung-einrichten'));
  });
});
