import { act, render, screen } from '@testing-library/react-native';
import { AppState, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Gate, gateTarget } from '@/app/_layout';
import { MovePurchaseBanner } from '@/components/move-purchase-banner';
import { AlertsProvider } from '@/lib/alerts-store';
import { api } from '@/lib/api';
import { AuthProvider, useAuth } from '@/lib/auth';
import { demoState, endDemo, startDemo } from '@/lib/demo-mode';
import { t } from '@/lib/i18n';
import { LockProvider } from '@/lib/lock';
import { resetPayFirstForTests, resetSignupModeForTests } from '@/lib/pay-first';
import { clearAccountFlags, peekFlag, setFlag } from '@/lib/prefs';
import {
  effectiveSecure,
  ProfileProvider,
  SECURE_WAIT_MS,
  useProfile,
  type SecureState,
} from '@/lib/profile';
import { clearSession, getSession, setSession } from '@/lib/session';

/**
 * Pay first (plan 2026-12-20, task 11): the gate keeps a purchase without a verified e-mail on
 * „Konto sichern“, over the demo, every link landing, notification tap and screen; a provisional
 * session without a contract follows the session-less rules (the paywall is public).
 */

let mockSegments: string[] = [''];
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
/* eslint-disable @typescript-eslint/no-require-imports -- lazy requires inside the jest.mock factory */
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
  Stack: Object.assign(
    ({ children }: { children?: unknown }) =>
      require('react').createElement(
        require('react-native').View,
        { testID: 'stack-child' },
        children,
      ),
    { Screen: () => null },
  ),
  usePathname: () => '/',
  useSegments: () => mockSegments,
  ThemeProvider: ({ children }: { children?: unknown }) => children,
  DefaultTheme: { dark: false, colors: {}, fonts: {} },
}));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('@/lib/funnel', () => ({ track: jest.fn() }));
jest.mock('@/lib/push', () => ({
  ...jest.requireActual('@/lib/push'),
  registerDevice: jest.fn(async () => true),
}));
let mockStore = true;
jest.mock('@/lib/purchases', () => ({
  ...jest.requireActual('@/lib/purchases'),
  isStoreBillingAvailable: () => mockStore,
  loginPurchases: jest.fn(async () => undefined),
  syncStorePurchases: jest.fn(async () => undefined),
}));

const push = jest.requireMock('@/lib/push') as { registerDevice: jest.Mock };
const purchases = jest.requireMock('@/lib/purchases') as { syncStorePurchases: jest.Mock };

const P_TOKEN = 'provisional-token-00000000000000000001';
const A_TOKEN = 'session-token-0000000000000000000002';
const P_ID = '7d0c1e1a-5b8f-4d2e-9a61-0c3b2f6e8a11';
const A_ID = '2b9e4f70-1c3d-4a5b-8e6f-7a8b9c0d1e22';

type Answer = { status?: number; body?: unknown };
type Route = () => Answer | Promise<Answer>;
const calls: string[] = [];
/** What a full session's alert list loads at start (the alerts store). */
const DEFAULTS: Record<string, Route> = {
  'GET /v1/app/alerts': () => ({
    body: { alerts: [], next: null, pushReady: true, unseenCount: 0 },
  }),
};
/** The fake API: `METHOD /path` → answer. Unknown routes answer `{}`. */
function serve(routes: Record<string, Route>) {
  calls.length = 0;
  const all = { ...DEFAULTS, ...routes };
  global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url.replace('https://api.test', '')}`;
    calls.push(key);
    const a = all[key] ? await all[key]() : { body: {} };
    const status = a.status ?? 200;
    return { ok: status < 300, status, json: async () => a.body ?? {} } as Response;
  }) as unknown as typeof fetch;
}
const count = (key: string) => calls.filter((c) => c === key).length;
const profile = (secure: SecureState | undefined, more: object = {}): Route => {
  return () => ({
    body: {
      email: secure === 'required' ? null : 'kim@example.de',
      complete: true,
      newAccount: false,
      profile: null,
      phone: null,
      ...(secure ? { secure } : {}),
      ...more,
    },
  });
};
/** A request that never answers (the server has not said anything yet). */
const never: Route = () => new Promise<Answer>(() => undefined);

const settle = (ms = 30) =>
  act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });

const showGate = () =>
  render(
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
      <AuthProvider>
        <ProfileProvider>
          <LockProvider>
            <AlertsProvider>
              <Gate />
            </AlertsProvider>
          </LockProvider>
        </ProfileProvider>
      </AuthProvider>
    </SafeAreaInsetsContext.Provider>,
  );
/**
 * Where the gate sent the person, each target once (the mock's segment never changes, so every
 * re-run of the gate, e.g. when the lock flag is read, repeats the same target).
 */
const routedTo = () => [
  ...new Set(
    [...mockRouter.replace.mock.calls, ...mockRouter.dismissTo.mock.calls].map(([to]) => to),
  ),
];
/** The last place the gate sent the person (replace or dismissTo, by call order). */
const lastRoute = () =>
  [
    ...mockRouter.replace.mock.calls.map(
      (c, i) => [mockRouter.replace.mock.invocationCallOrder[i]!, c[0]] as const,
    ),
    ...mockRouter.dismissTo.mock.calls.map(
      (c, i) => [mockRouter.dismissTo.mock.invocationCallOrder[i]!, c[0]] as const,
    ),
  ]
    .sort((a, b) => a[0] - b[0])
    .at(-1)?.[1];

beforeEach(async () => {
  jest.clearAllMocks();
  endDemo();
  resetPayFirstForTests();
  resetSignupModeForTests();
  mockStore = true;
  mockSegments = [''];
  await clearSession();
  await clearAccountFlags();
  serve({});
});

describe('the gate (pay first, plan task 11)', () => {
  const base = {
    signedIn: true,
    first: '(tabs)',
    onboarded: true,
    newAccount: false as boolean | undefined,
    lockEnabled: true as boolean | undefined,
  };
  const P = { ...base, provisional: true };

  it('required wins over demo, link landings and every screen', () => {
    for (const first of [
      '(tabs)',
      'tarif',
      'alerts',
      'app',
      'auth',
      'willkommen',
      'anmelden',
      'registrieren',
      'demo',
      'messung',
      'chat',
      'fahrzeug',
      'app-sperre',
      '',
    ])
      expect(gateTarget({ ...P, first, secure: 'required', demo: true, askMeasure: true })).toBe(
        '/konto-sichern',
      );
    // A sign-in intent or the owned-elsewhere hold never opens a way out either.
    expect(
      gateTarget({
        ...P,
        first: 'anmelden',
        secure: 'required',
        signInIntent: 'kim@example.de',
        ownedElsewhere: 'signIn',
      }),
    ).toBe('/konto-sichern');
    expect(gateTarget({ ...P, first: 'konto-sichern', secure: 'required', demo: true })).toBeNull();
    expect(gateTarget({ ...P, first: 'konto-sichern', secure: 'required' })).toBeNull();
  });

  it('required wins on a cold start', () => {
    const cold = {
      signedIn: true,
      provisional: true,
      secure: 'required' as const,
      first: '',
      onboarded: false,
      newAccount: undefined,
      lockEnabled: undefined,
    };
    expect(gateTarget(cold)).toBe('/konto-sichern');
    expect(gateTarget({ ...cold, onboarded: true, askMeasure: true })).toBe('/konto-sichern');
  });

  it('waits for the server state of a provisional session', () => {
    for (const first of [
      '',
      '(tabs)',
      'willkommen',
      'tarif',
      'konto-sichern',
      'anmelden',
      'alerts',
    ])
      for (const onboarded of [true, false])
        expect(gateTarget({ ...P, first, onboarded, secure: undefined })).toBeNull();
  });

  it('a provisional account without a contract behaves like no session and may stay on /tarif', () => {
    const none = { ...P, secure: 'none' as const };
    expect(gateTarget({ ...none, first: 'tarif' })).toBeNull();
    for (const first of [
      'willkommen',
      'anmelden',
      'registrieren',
      'app',
      'auth',
      'demo',
      'messung',
    ])
      expect(gateTarget({ ...none, first })).toBeNull();
    // Screens that need an account: the sign-in or the welcome slides, as without a session.
    expect(gateTarget({ ...none, first: '(tabs)' })).toBe('/anmelden');
    expect(gateTarget({ ...none, first: 'alerts', onboarded: false })).toBe('/willkommen');
    // Never the signed-in rules (Face ID offer, the paywall flow, Start).
    expect(gateTarget({ ...none, first: 'anmelden', newAccount: true })).toBeNull();
    expect(gateTarget({ ...none, first: 'registrieren', lockEnabled: false })).toBeNull();
    // Pay first starts on the paywall: it is public without a session too (with the switch on).
    expect(gateTarget({ ...base, signedIn: false, first: 'tarif', payFirst: true })).toBeNull();
    // A provisional session keeps the paywall whatever the switch says.
    expect(gateTarget({ ...none, first: 'tarif', payFirst: false })).toBeNull();
  });

  it('the paywall is public without a session only while pay first is on (switch off: as today)', () => {
    const out = { ...base, signedIn: false, first: 'tarif' };
    expect(gateTarget({ ...out, payFirst: false })).toBe('/anmelden');
    expect(gateTarget({ ...out, payFirst: false, onboarded: false })).toBe('/willkommen');
    expect(gateTarget({ ...out, payFirst: false, onboarded: false, askMeasure: true })).toBe(
      '/messung',
    );
    expect(gateTarget({ ...out, payFirst: true })).toBeNull();
    // While the signup mode loads: stay put.
    expect(gateTarget({ ...out, payFirst: undefined })).toBeNull();
    // Other public screens never depend on it.
    expect(gateTarget({ ...out, first: 'willkommen', payFirst: false })).toBeNull();
  });

  it('a provisional account on /konto-sichern without a contract goes to /tarif', () => {
    expect(gateTarget({ ...P, secure: 'none', first: 'konto-sichern' })).toBe('/tarif');
    // Signed out there: like any screen that needs an account (decision 10: not public).
    expect(gateTarget({ ...base, signedIn: false, first: 'konto-sichern' })).toBe('/anmelden');
    expect(gateTarget({ ...base, signedIn: false, onboarded: false, first: 'konto-sichern' })).toBe(
      '/willkommen',
    );
  });

  it('a verified new account still goes to the Face ID offer and the paywall', () => {
    const fresh = {
      ...base,
      provisional: false,
      secure: 'none' as const,
      newAccount: true,
      first: 'registrieren',
    };
    expect(gateTarget({ ...fresh, lockEnabled: false })).toEqual({
      pathname: '/app-sperre',
      params: { next: 'tarif' },
    });
    expect(gateTarget(fresh)).toEqual({ pathname: '/tarif', params: { flow: 'signup' } });
    expect(gateTarget({ ...fresh, first: 'anmelden', newAccount: false })).toBe('/');
    // A full session never waits for `secure` (an older server does not send it).
    expect(gateTarget({ ...fresh, secure: undefined })).toEqual({
      pathname: '/tarif',
      params: { flow: 'signup' },
    });
    expect(gateTarget({ ...base, secure: undefined })).toBeNull();
    // `move_purchase` is a banner on Start, never a lock.
    expect(gateTarget({ ...base, provisional: false, secure: 'move_purchase' })).toBeNull();
    expect(
      gateTarget({ ...base, provisional: false, secure: 'move_purchase', first: 'anmelden' }),
    ).toBe('/');
  });

  it('owned_elsewhere keeps „Konto sichern“ until „Anmelden“, then the sign-in holds', () => {
    const none = { ...P, secure: 'none' as const };
    // The banner with „Anmelden“: stay, and come back to it from anywhere (one target every run).
    expect(gateTarget({ ...none, first: 'konto-sichern', ownedElsewhere: 'banner' })).toBeNull();
    expect(gateTarget({ ...none, first: 'tarif', ownedElsewhere: 'banner' })).toBe(
      '/konto-sichern',
    );
    // After „Anmelden“: the sign-in, also from a stale run still on „Konto sichern“.
    expect(gateTarget({ ...none, first: 'konto-sichern', ownedElsewhere: 'signIn' })).toBe(
      '/anmelden',
    );
    for (const first of ['anmelden', 'messung', 'auth', 'app'])
      expect(gateTarget({ ...none, first, ownedElsewhere: 'signIn' })).toBeNull();
    // Only a provisional session is held.
    expect(
      gateTarget({ ...base, signedIn: false, first: 'konto-sichern', ownedElsewhere: 'banner' }),
    ).toBe('/anmelden');
    expect(
      gateTarget({ ...base, provisional: false, secure: 'none', ownedElsewhere: 'signIn' }),
    ).toBeNull();
  });

  it('the sign-in intent stays first, also for a provisional session, and lets sign-in links land', () => {
    const target = { pathname: '/anmelden', params: { email: 'kim@example.de' } };
    const intent = { signInIntent: 'kim@example.de' };
    // A provisional session without a contract (its sign-out still on the way): the sign-in, not the paywall.
    expect(gateTarget({ ...P, ...intent, secure: 'none', first: 'konto-sichern' })).toEqual(target);
    expect(
      gateTarget({
        ...P,
        ...intent,
        secure: 'none',
        first: 'konto-sichern',
        ownedElsewhere: 'banner',
      }),
    ).toEqual(target);
    // The sign-in link of the e-mail lands on /auth/callback or /app/auth/callback: it may redeem.
    for (const first of ['auth', 'app'])
      expect(gateTarget({ ...base, ...intent, signedIn: false, first })).toBeNull();
  });
});

describe('effectiveSecure', () => {
  it('mustSecure counts only for a provisional session', () => {
    // The device flag (set right after the store purchase) wins before and after the server's answer.
    expect(effectiveSecure({ server: undefined, mustSecure: true, provisional: true })).toBe(
      'required',
    );
    expect(effectiveSecure({ server: 'none', mustSecure: true, provisional: true })).toBe(
      'required',
    );
    // A full session ignores a flag left over.
    expect(effectiveSecure({ server: 'none', mustSecure: true, provisional: false })).toBe('none');
    expect(effectiveSecure({ server: undefined, mustSecure: true, provisional: false })).toBe(
      undefined,
    );
    expect(effectiveSecure({ server: 'move_purchase', mustSecure: true, provisional: false })).toBe(
      'move_purchase',
    );
    // Without the flag: the server's word.
    expect(effectiveSecure({ server: 'required', mustSecure: false, provisional: true })).toBe(
      'required',
    );
    expect(effectiveSecure({ server: 'none', mustSecure: false, provisional: true })).toBe('none');
    expect(effectiveSecure({ server: undefined, mustSecure: false, provisional: true })).toBe(
      undefined,
    );
    // Only a provisional account owes the e-mail: the provisional session's older answer never locks
    // the full session that replaced it (E3, or a sign-in).
    expect(effectiveSecure({ server: 'required', mustSecure: false, provisional: false })).toBe(
      'none',
    );
  });
});

describe('the gate in the app shell', () => {
  it('required wins on a cold start: the device flag before any server answer', async () => {
    await setSession(P_TOKEN, 'provisional');
    await setFlag('mustSecure', true);
    serve({ 'GET /v1/me/profile': never, 'GET /v1/me': never });
    await showGate();
    await settle();
    expect(routedTo()).toEqual(['/konto-sichern']);
    // Back to the one copy of the screen (or in place of this one when there is none).
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/konto-sichern');
    expect(mockRouter.replace).not.toHaveBeenCalledWith('/konto-sichern');
  });

  it('a link or notification on top of „Konto sichern“ goes back to it: one live copy', async () => {
    await setSession(P_TOKEN, 'provisional');
    await setFlag('mustSecure', true);
    // A notification tap or a link opened while the app runs pushes its screen on top.
    mockSegments = ['alerts'];
    serve({ 'GET /v1/me/profile': never, 'GET /v1/me': never });
    await showGate();
    await settle();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/konto-sichern');
    expect(mockRouter.replace).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalledWith('/konto-sichern');
  });

  it('switch off: a signed-out person on /tarif goes where the gate sent them before', async () => {
    mockSegments = ['tarif'];
    serve({
      'GET /v1/app/signup-mode': () => ({ body: { payFirst: false, couponsEnabled: false } }),
    });
    await showGate();
    await settle();
    expect(routedTo()).toEqual(['/willkommen']);
  });

  it('switch on: a signed-out person may stay on /tarif; also while the mode loads', async () => {
    mockSegments = ['tarif'];
    serve({
      'GET /v1/app/signup-mode': () => ({ body: { payFirst: true, couponsEnabled: false } }),
    });
    const view = await showGate();
    await settle();
    expect(routedTo()).toEqual([]);
    await view.unmount();

    resetSignupModeForTests();
    serve({ 'GET /v1/app/signup-mode': never });
    await showGate();
    await settle();
    expect(routedTo()).toEqual([]);
  });

  it('a build without store billing keeps today’s order (no public paywall)', async () => {
    mockStore = false;
    mockSegments = ['tarif'];
    serve({
      'GET /v1/app/signup-mode': () => ({ body: { payFirst: true, couponsEnabled: false } }),
    });
    await showGate();
    await settle();
    expect(routedTo()).toEqual(['/willkommen']);
  });

  it('a provisional session waits under a cover, with the app mounted beneath', async () => {
    await setSession(P_TOKEN, 'provisional');
    mockSegments = ['(tabs)'];
    let answer!: () => void;
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': () =>
        new Promise<Answer>((r) => {
          answer = () => r(profile('none', { provisional: true })());
        }),
    });
    await showGate();
    await settle();
    // No flash of Start: the cover lies over the navigator, which stays mounted beneath.
    expect(screen.getByTestId('gate-wait')).toBeTruthy();
    expect(screen.getByTestId('stack-child', { includeHiddenElements: true })).toBeTruthy();
    await act(async () => answer());
    await settle();
    expect(screen.queryByTestId('gate-wait')).toBeNull();
    expect(routedTo()).toEqual(['/willkommen']);
  });

  it('a demo started before the first profile answer still learns the purchase', async () => {
    await setSession(P_TOKEN, 'provisional');
    mockSegments = ['(tabs)', 'alerts'];
    startDemo();
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': profile('required', { provisional: true }),
    });
    await showGate();
    await settle(60);
    // The real word was read beside the demo data (the demo's data has no `secure`).
    expect(count('GET /v1/me/profile')).toBeGreaterThan(0);
    expect(demoState().active).toBe(false);
    expect(routedTo()).toContain('/konto-sichern');
  });

  it('a profile answer that never comes ends the wait after a few seconds', async () => {
    await setSession(P_TOKEN, 'provisional');
    mockSegments = ['(tabs)'];
    let late!: () => void;
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': () =>
        new Promise<Answer>((r) => {
          late = () => r(profile('required', { provisional: true })());
        }),
    });
    jest.useFakeTimers();
    try {
      await showGate();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(50);
      });
      expect(screen.getByTestId('gate-wait')).toBeTruthy();
      expect(routedTo()).toEqual([]);
      // A stuck request never keeps the app under the cover: after a few seconds it counts as `none`.
      await act(async () => {
        await jest.advanceTimersByTimeAsync(SECURE_WAIT_MS);
      });
      expect(screen.queryByTestId('gate-wait')).toBeNull();
      expect(routedTo()).toEqual(['/willkommen']);
      // The server's word still counts when it arrives.
      await act(async () => {
        late();
        await jest.advanceTimersByTimeAsync(50);
      });
      expect(lastRoute()).toBe('/konto-sichern');
    } finally {
      jest.useRealTimers();
    }
  });

  it('the paywall creating a provisional account shows no wait cover over itself', async () => {
    mockSegments = ['tarif'];
    serve({
      'GET /v1/app/signup-mode': () => ({ body: { payFirst: true, couponsEnabled: false } }),
      'POST /v1/account/provisional': () => ({
        body: { token: P_TOKEN, expiresAt: '2028-01-24T10:00:00.000Z', userId: P_ID },
      }),
      'GET /v1/me/profile': never,
    });
    let auth!: ReturnType<typeof useAuth>;
    function Grab() {
      auth = useAuth();
      return null;
    }
    await render(
      <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
        <AuthProvider>
          <ProfileProvider>
            <LockProvider>
              <AlertsProvider>
                <Grab />
                <Gate />
              </AlertsProvider>
            </LockProvider>
          </ProfileProvider>
        </AuthProvider>
      </SafeAreaInsetsContext.Provider>,
    );
    await settle();
    await act(async () => {
      await auth.startProvisional();
    });
    await settle();
    // The store sheet and the paywall's own busy state show the progress; the person stays.
    expect(screen.queryByTestId('gate-wait')).toBeNull();
    expect(routedTo()).toEqual([]);
  });

  it('the signup mode is asked only when it can matter: signed out, with store billing', async () => {
    // A full session never needs it.
    await setSession(A_TOKEN);
    mockSegments = ['(tabs)'];
    serve({ 'GET /v1/me': () => ({ body: { id: A_ID } }) });
    let view = await showGate();
    await settle();
    expect(count('GET /v1/app/signup-mode')).toBe(0);
    await view.unmount();

    // A build without store billing never pays first.
    await clearSession();
    mockStore = false;
    mockSegments = ['willkommen'];
    serve({});
    view = await showGate();
    await settle();
    expect(count('GET /v1/app/signup-mode')).toBe(0);
    await view.unmount();

    // Signed out with store billing: asked once.
    mockStore = true;
    serve({});
    await showGate();
    await settle();
    expect(count('GET /v1/app/signup-mode')).toBe(1);
  });

  it('app killed after „Konto sichern“ joined an existing account, before the answer: the sign-in moves the purchase', async () => {
    // The join (E3) revoked the provisional session on the server; the phone still has it and the flag.
    await setSession(P_TOKEN, 'provisional');
    await setFlag('mustSecure', true);
    await setFlag('onboarded', true);
    mockSegments = ['(tabs)'];
    const asA = async () => (await getSession()) === A_TOKEN;
    serve({
      'GET /v1/me': async () =>
        (await asA())
          ? { body: { id: A_ID, email: 'kim@example.de', provisional: false } }
          : { status: 401, body: { error: 'unauthorized' } },
      'GET /v1/me/profile': async () =>
        (await asA())
          ? profile('move_purchase')()
          : { status: 401, body: { error: 'unauthorized' } },
      'POST /v1/auth/email/verify-code': () => ({ body: { token: A_TOKEN } }),
    });
    let auth!: ReturnType<typeof useAuth>;
    function Grab() {
      auth = useAuth();
      return null;
    }
    await render(
      <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
        <AuthProvider>
          <ProfileProvider>
            <LockProvider>
              <AlertsProvider>
                <Grab />
                <Gate />
              </AlertsProvider>
            </LockProvider>
          </ProfileProvider>
        </AuthProvider>
      </SafeAreaInsetsContext.Provider>,
    );
    await settle(60);
    // The revoked session signs out; the flag of that session is gone; the sign-in follows.
    expect(await getSession()).toBeNull();
    expect(peekFlag('mustSecure')).toBe(false);
    expect(lastRoute()).toBe('/anmelden');
    expect(purchases.syncStorePurchases).not.toHaveBeenCalled();

    // Signed in as the joined account: the store purchase still sits on the merged provisional id,
    // so the transfer is tried at once (move_purchase, plan decision 11).
    await act(() => auth.verifyCode('kim@example.de', '123456'));
    await settle(60);
    expect(purchases.syncStorePurchases).toHaveBeenCalledWith(A_ID);
    expect(count('POST /v1/billing/store/sync')).toBe(1);
  });

  it('a purchase the server knows (no flag on this phone) waits for its word, then „Konto sichern“', async () => {
    await setSession(P_TOKEN, 'provisional');
    let answer!: () => void;
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': () =>
        new Promise<Answer>((r) => {
          answer = () => r(profile('required', { provisional: true })());
        }),
    });
    await showGate();
    await settle();
    // No flash through the welcome slides while the server has not answered.
    expect(routedTo()).toEqual([]);
    await act(async () => answer());
    await settle();
    expect(routedTo()).toEqual(['/konto-sichern']);
  });

  it('a provisional session without a contract waits, then follows the session-less rules', async () => {
    await setSession(P_TOKEN, 'provisional');
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': profile('none', { provisional: true }),
    });
    await showGate();
    await settle();
    expect(routedTo()).toEqual(['/willkommen']);
  });

  it('a failed profile request never keeps a provisional session waiting', async () => {
    await setSession(P_TOKEN, 'provisional');
    serve({ 'GET /v1/me/profile': () => ({ status: 503, body: {} }) });
    await showGate();
    await settle();
    expect(routedTo()).toEqual(['/willkommen']);
  });

  it('a full session with a flag left over is never locked, and an older server changes nothing', async () => {
    await setSession(A_TOKEN);
    await setFlag('mustSecure', true);
    mockSegments = ['(tabs)'];
    serve({
      'GET /v1/me': () => ({ body: { id: A_ID } }),
      // An older server: no `provisional`, no `secure`.
      'GET /v1/me/profile': profile(undefined),
    });
    await showGate();
    await settle();
    expect(routedTo()).toEqual([]);
  });

  it('the demo ends when a purchase must be secured', async () => {
    await setSession(P_TOKEN, 'provisional');
    await setFlag('mustSecure', true);
    mockSegments = ['(tabs)', 'alerts'];
    startDemo();
    await showGate();
    await settle();
    expect(routedTo()).toContain('/konto-sichern');
    // „Konto sichern“ needs the real API (the demo answers every change with demo_read_only).
    expect(demoState().active).toBe(false);
  });

  it('a provisional session never registers the device', async () => {
    const appHandlers: ((s: string) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, h) => {
      appHandlers.push(h as (s: string) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    try {
      await setSession(P_TOKEN, 'provisional');
      await setFlag('mustSecure', true);
      await showGate();
      await settle();
      await act(async () => appHandlers.forEach((h) => h('active')));
      await settle();
      expect(push.registerDevice).not.toHaveBeenCalled();
      expect(calls.filter((c) => c.includes('/v1/app/devices'))).toEqual([]);
    } finally {
      // (React Native's jest mock: a restored spy would hand out no subscription to remove.)
      spy.mockImplementation(
        () => ({ remove: jest.fn() }) as unknown as ReturnType<typeof AppState.addEventListener>,
      );
    }
  });

  it('a full session registers the device as before', async () => {
    await setSession(A_TOKEN);
    mockSegments = ['(tabs)'];
    serve({ 'GET /v1/me': () => ({ body: { id: A_ID } }) });
    await showGate();
    await settle();
    expect(push.registerDevice).toHaveBeenCalled();
  });

  it('a 403 account_not_secured leads to /konto-sichern, the session stays', async () => {
    await setSession(P_TOKEN, 'provisional');
    mockSegments = ['tarif'];
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': profile('none', { provisional: true }),
      'GET /v1/vehicles': () => ({ status: 403, body: { error: 'account_not_secured' } }),
    });
    await showGate();
    await settle();
    expect(routedTo()).toEqual([]);
    const profileReads = count('GET /v1/me/profile');
    await act(async () => {
      await api('/v1/vehicles').catch(() => undefined);
    });
    await settle();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/konto-sichern');
    expect(await getSession()).toBe(P_TOKEN);
    // The server's word is read again: a purchase that arrived meanwhile keeps the person there.
    expect(count('GET /v1/me/profile')).toBe(profileReads + 1);
  });

  it('the not-secured handler ends with the app shell', async () => {
    await setSession(P_TOKEN, 'provisional');
    mockSegments = ['tarif'];
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': profile('none', { provisional: true }),
      'GET /v1/vehicles': () => ({ status: 403, body: { error: 'account_not_secured' } }),
    });
    const view = await showGate();
    await settle();
    await view.unmount();
    jest.clearAllMocks();
    await act(async () => {
      await api('/v1/vehicles').catch(() => undefined);
    });
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });

  it('move_purchase retries the transfer once per start', async () => {
    await setSession(A_TOKEN);
    mockSegments = ['(tabs)'];
    serve({
      'GET /v1/me': () => ({ body: { id: A_ID, provisional: false } }),
      'GET /v1/me/profile': profile('move_purchase'),
    });
    const view = await showGate();
    await settle(60);
    expect(purchases.syncStorePurchases).toHaveBeenCalledTimes(1);
    expect(purchases.syncStorePurchases).toHaveBeenCalledWith(A_ID);
    expect(count('POST /v1/billing/store/sync')).toBe(1);
    // Then the profile is read again (the banner goes once the transfer is done).
    expect(count('GET /v1/me/profile')).toBe(2);
    // The order: the store first, then the server.
    expect(purchases.syncStorePurchases.mock.invocationCallOrder[0]).toBeLessThan(
      (global.fetch as jest.Mock).mock.invocationCallOrder[
        calls.indexOf('POST /v1/billing/store/sync')
      ]!,
    );
    // The same app run (a remount of the shell, a language switch): no second try.
    await view.unmount();
    await showGate();
    await settle(60);
    expect(purchases.syncStorePurchases).toHaveBeenCalledTimes(1);
    expect(count('POST /v1/billing/store/sync')).toBe(1);
    expect(routedTo()).toEqual([]);
  });

  it('move_purchase: every error is ignored', async () => {
    await setSession(A_TOKEN);
    mockSegments = ['(tabs)'];
    purchases.syncStorePurchases.mockRejectedValueOnce(new Error('store unavailable'));
    serve({
      'GET /v1/me': () => ({ body: { id: A_ID, provisional: false } }),
      'GET /v1/me/profile': profile('move_purchase'),
      'POST /v1/billing/store/sync': () => ({ status: 500, body: {} }),
    });
    await showGate();
    await settle(60);
    expect(count('POST /v1/billing/store/sync')).toBe(1);
    expect(count('GET /v1/me/profile')).toBe(2);
  });

  it('a provisional session never retries a transfer', async () => {
    await setSession(P_TOKEN, 'provisional');
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': profile('move_purchase', { provisional: true }),
    });
    await showGate();
    await settle(60);
    expect(purchases.syncStorePurchases).not.toHaveBeenCalled();
    expect(count('POST /v1/billing/store/sync')).toBe(0);
  });
});

describe('the profile’s secure state', () => {
  function Probe() {
    const { secure } = useProfile();
    return <Text testID="secure">{String(secure)}</Text>;
  }
  const showProbe = () =>
    render(
      <AuthProvider>
        <ProfileProvider>
          <Probe />
        </ProfileProvider>
      </AuthProvider>,
    );
  const secureNow = () => screen.getByTestId('secure').props.children as string;

  it('is the real session’s word, kept through the demo, and `none` for an odd or missing answer', async () => {
    await setSession(A_TOKEN);
    serve({ 'GET /v1/me/profile': profile('move_purchase') });
    const view = await showProbe();
    await settle();
    expect(secureNow()).toBe('move_purchase');
    // The demo's data (no `secure`) never stands in for the real account.
    await act(async () => startDemo());
    await settle();
    expect(secureNow()).toBe('move_purchase');
    await act(async () => endDemo());
    await view.unmount();

    serve({ 'GET /v1/me/profile': profile(undefined, { secure: 'sometimes' }) });
    await showProbe();
    await settle();
    expect(secureNow()).toBe('none');
  });

  it('a stuck later read keeps the state already known (the wait cap only fills an unknown one)', async () => {
    await setSession(P_TOKEN, 'provisional');
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': profile('required', { provisional: true }),
    });
    let reload!: () => Promise<void>;
    function Reloader() {
      reload = useProfile().reload;
      return null;
    }
    await render(
      <AuthProvider>
        <ProfileProvider>
          <Reloader />
          <Probe />
        </ProfileProvider>
      </AuthProvider>,
    );
    await settle();
    expect(secureNow()).toBe('required');
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': never,
    });
    jest.useFakeTimers();
    try {
      await act(async () => {
        void reload();
        await jest.advanceTimersByTimeAsync(SECURE_WAIT_MS + 10);
      });
      expect(secureNow()).toBe('required');
    } finally {
      jest.useRealTimers();
    }
  });

  it('is read again when the session turns full (the provisional account’s answer is void)', async () => {
    await setSession(P_TOKEN, 'provisional');
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: true } }),
      'GET /v1/me/profile': profile('required', { provisional: true }),
    });
    let auth!: ReturnType<typeof useAuth>;
    function Grab() {
      auth = useAuth();
      return null;
    }
    await render(
      <AuthProvider>
        <ProfileProvider>
          <Grab />
          <Probe />
        </ProfileProvider>
      </AuthProvider>,
    );
    await settle();
    expect(secureNow()).toBe('required');
    serve({
      'GET /v1/me': () => ({ body: { id: P_ID, provisional: false } }),
      'GET /v1/me/profile': profile('none'),
    });
    await act(() => auth.secured());
    await settle();
    expect(secureNow()).toBe('none');
  });
});

describe('the move-purchase banner', () => {
  const showBanner = () =>
    render(
      <AuthProvider>
        <ProfileProvider>
          <MovePurchaseBanner />
        </ProfileProvider>
      </AuthProvider>,
    );

  it('Start shows the move-purchase banner only while secure is move_purchase', async () => {
    await setSession(A_TOKEN);
    serve({ 'GET /v1/me/profile': profile('move_purchase') });
    const view = await showBanner();
    expect(await screen.findByText(t('movePurchaseBanner'))).toBeTruthy();
    expect(t('movePurchaseBanner')).toBe(
      'Ihr Kauf wird noch mit Ihrem Konto verbunden. Öffnen Sie ParkShield dafür auf dem Gerät, mit dem Sie gekauft haben.',
    );
    await view.unmount();

    for (const secure of ['none', undefined] as const) {
      serve({ 'GET /v1/me/profile': profile(secure) });
      const other = await showBanner();
      await settle();
      expect(screen.queryByText(t('movePurchaseBanner'))).toBeNull();
      await other.unmount();
    }
  });

  it('not inside the demo (its Start shows the demo data)', async () => {
    await setSession(A_TOKEN);
    serve({ 'GET /v1/me/profile': profile('move_purchase') });
    await showBanner();
    expect(await screen.findByText(t('movePurchaseBanner'))).toBeTruthy();
    await act(async () => startDemo());
    await settle();
    expect(screen.queryByText(t('movePurchaseBanner'))).toBeNull();
    // Back from the demo: the real account's banner again.
    await act(async () => endDemo());
    expect(await screen.findByText(t('movePurchaseBanner'))).toBeTruthy();
  });
});
