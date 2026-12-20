import { act, render, waitFor } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { AlertsProvider } from '@/lib/alerts-store';
import { api } from '@/lib/api';
import { AuthProvider, useAuth } from '@/lib/auth';
import {
  peekOwnedElsewhere,
  peekSignInIntent,
  setOwnedElsewhere,
  setSignInIntent,
} from '@/lib/pay-first';
import { clearAccountFlags, getFlag, setFlag } from '@/lib/prefs';
import { clearSession, getSession, getSessionKind, setSession } from '@/lib/session';

jest.mock('expo-linking', () => ({ createURL: (p: string) => `parkshield://${p}` }));
jest.mock('@/lib/push', () => ({
  ...jest.requireActual('@/lib/push'),
  registerDevice: jest.fn(async () => true),
  unregisterDevice: jest.fn(async () => undefined),
}));
jest.mock('@/lib/purchases', () => ({
  ...jest.requireActual('@/lib/purchases'),
  isStoreBillingAvailable: () => true,
  loginPurchases: jest.fn(async () => undefined),
  logoutPurchases: jest.fn(async () => undefined),
  restoreStorePurchases: jest.fn(async () => undefined),
}));

const push = jest.requireMock('@/lib/push') as { registerDevice: jest.Mock };
const purchases = jest.requireMock('@/lib/purchases') as {
  loginPurchases: jest.Mock;
  logoutPurchases: jest.Mock;
  restoreStorePurchases: jest.Mock;
};

const P_TOKEN = 'provisional-token-00000000000000000001';
const A_TOKEN = 'session-token-0000000000000000000002';
const P_ID = '7d0c1e1a-5b8f-4d2e-9a61-0c3b2f6e8a11';
const A_ID = '2b9e4f70-1c3d-4a5b-8e6f-7a8b9c0d1e22';

type Handler = (init: RequestInit) => unknown;
/** The fake API: `METHOD /path` → answer (or a function of the request). Unknown routes answer `{}`. */
function serve(routes: Record<string, unknown>) {
  global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url.replace('https://api.test', '')}`;
    const hit = routes[key];
    const body = typeof hit === 'function' ? (hit as Handler)(init) : (hit ?? {});
    return { ok: true, status: 200, json: async () => body } as Response;
  }) as unknown as typeof fetch;
}
const calls = () =>
  (global.fetch as jest.Mock).mock.calls.map(
    ([u, i]: [string, RequestInit | undefined]) =>
      `${i?.method ?? 'GET'} ${u.replace('https://api.test', '')}`,
  );
const bearer = (init: RequestInit) =>
  (init.headers as Record<string, string> | undefined)?.authorization;

/** Lets pending requests and effects finish inside act. */
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });

let auth: ReturnType<typeof useAuth> | null = null;
function Probe() {
  const a = useAuth();
  useEffect(() => {
    auth = a;
  });
  return <Text>{String(a.signedIn)}</Text>;
}
const show = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );

beforeEach(async () => {
  jest.clearAllMocks();
  auth = null;
  await clearSession();
  await clearAccountFlags();
});

describe('provisional sessions (pay first, plan task 9)', () => {
  it('startProvisional stores a provisional session and never registers the device or RevenueCat', async () => {
    serve({
      'POST /v1/account/provisional': {
        token: P_TOKEN,
        expiresAt: '2028-01-24T10:00:00.000Z',
        userId: P_ID,
      },
    });
    await show();
    await waitFor(() => expect(auth?.signedIn).toBe(false));
    expect(auth!.provisional).toBe(false);

    let made: { userId: string } | undefined;
    await act(async () => {
      made = await auth!.startProvisional();
    });
    expect(made).toEqual({ userId: P_ID });
    expect(await getSession()).toBe(P_TOKEN);
    expect(await getSessionKind()).toBe('provisional');
    expect(auth!.signedIn).toBe(true);
    expect(auth!.account).toBe(true);
    expect(auth!.provisional).toBe(true);

    const [, init] = (global.fetch as jest.Mock).mock.calls.find(([u]: [string]) =>
      u.endsWith('/v1/account/provisional'),
    ) as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ platform: 'ios', locale: 'de' });
    expect(bearer(init)).toBeUndefined();

    await settle();
    expect(push.registerDevice).not.toHaveBeenCalled();
    expect(purchases.loginPurchases).not.toHaveBeenCalled();
    expect(calls().filter((c) => c.includes('/v1/app/devices'))).toEqual([]);
  });

  it('a double tap creates one provisional account', async () => {
    let made = 0;
    serve({
      'POST /v1/account/provisional': () => {
        made += 1;
        return { token: P_TOKEN, expiresAt: '2028-01-24T10:00:00.000Z', userId: P_ID };
      },
    });
    await show();
    await waitFor(() => expect(auth?.signedIn).toBe(false));
    let both: { userId: string }[] = [];
    await act(async () => {
      both = await Promise.all([auth!.startProvisional(), auth!.startProvisional()]);
    });
    expect(made).toBe(1);
    expect(both).toEqual([{ userId: P_ID }, { userId: P_ID }]);
    expect(await getSession()).toBe(P_TOKEN);
  });

  it('a pay-first account counts as onboarded: a later sign-out of it leads to the sign-in', async () => {
    serve({
      'POST /v1/account/provisional': {
        token: P_TOKEN,
        expiresAt: '2028-01-24T10:00:00.000Z',
        userId: P_ID,
      },
    });
    await show();
    await waitFor(() => expect(auth?.signedIn).toBe(false));
    expect(await getFlag('onboarded')).toBe(false);
    await act(async () => {
      await auth!.startProvisional();
    });
    expect(await getFlag('onboarded')).toBe(true);
  });

  it('a refused provisional account stores nothing and may be tried again', async () => {
    let refuse = true;
    global.fetch = jest.fn(async (url: string) => {
      if (url.endsWith('/v1/account/provisional') && refuse)
        return {
          ok: false,
          status: 429,
          json: async () => ({ error: 'rate_limited' }),
        } as Response;
      return {
        ok: true,
        status: 200,
        json: async () => ({ token: P_TOKEN, expiresAt: '2028-01-24T10:00:00.000Z', userId: P_ID }),
      } as Response;
    }) as unknown as typeof fetch;
    await show();
    await waitFor(() => expect(auth?.signedIn).toBe(false));
    await act(async () => {
      await expect(auth!.startProvisional()).rejects.toMatchObject({ status: 429 });
    });
    expect(await getSession()).toBeNull();
    expect(await getFlag('onboarded')).toBe(false);
    refuse = false;
    await act(async () => {
      await auth!.startProvisional();
    });
    expect(await getSession()).toBe(P_TOKEN);
  });

  it('does not log RevenueCat in for a provisional session at start', async () => {
    await setSession(P_TOKEN, 'provisional');
    // The flag waits for a full sign-in; a provisional session never restores.
    await setFlag('restoreAfterSignIn', true);
    serve({ 'GET /v1/me': { id: P_ID, email: null, provisional: true } });
    const first = await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    expect(auth!.signedIn).toBe(true);
    await settle();
    expect(purchases.loginPurchases).not.toHaveBeenCalled();
    expect(purchases.restoreStorePurchases).not.toHaveBeenCalled();
    expect(push.registerDevice).not.toHaveBeenCalled();
    expect(await getSessionKind()).toBe('provisional');
    expect(await getFlag('restoreAfterSignIn')).toBe(true);
    await first.unmount();

    // The saved kind alone is enough: an answer without the field never logs RevenueCat in.
    serve({ 'GET /v1/me': { id: P_ID } });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await settle();
    expect(purchases.loginPurchases).not.toHaveBeenCalled();
  });

  it('logs RevenueCat in for a full session at start, as before', async () => {
    await setSession(A_TOKEN);
    serve({ 'GET /v1/me': { id: A_ID, email: 'kim@example.de', provisional: false } });
    await show();
    await waitFor(() => expect(purchases.loginPurchases).toHaveBeenCalledWith(A_ID));
    expect(auth!.provisional).toBe(false);
    expect(purchases.restoreStorePurchases).not.toHaveBeenCalled();
  });

  it('follows the server when the saved kind is behind: secured meanwhile, or provisional', async () => {
    // Killed between „Konto sichern“ and the device note: the server already says full.
    await setSession(P_TOKEN, 'provisional');
    serve({ 'GET /v1/me': { id: P_ID, email: 'kim@example.de', provisional: false } });
    const first = await show();
    await waitFor(() => expect(auth?.provisional).toBe(false));
    expect(await getSessionKind()).toBe('full');
    await waitFor(() => expect(purchases.loginPurchases).toHaveBeenCalledWith(P_ID));
    expect(push.registerDevice).toHaveBeenCalled();
    await first.unmount();

    // A session the server calls provisional is never logged in to RevenueCat.
    jest.clearAllMocks();
    await setSession(P_TOKEN, 'full');
    serve({ 'GET /v1/me': { id: P_ID, email: null, provisional: true } });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await settle();
    expect(await getSessionKind()).toBe('provisional');
    expect(purchases.loginPurchases).not.toHaveBeenCalled();
  });

  it('secured() makes the session full and registers the device', async () => {
    await setSession(P_TOKEN, 'provisional');
    let mockServerProvisional = true;
    serve({ 'GET /v1/me': () => ({ id: P_ID, provisional: mockServerProvisional }) });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await settle();
    expect(purchases.loginPurchases).not.toHaveBeenCalled();

    mockServerProvisional = false;
    await act(() => auth!.secured());
    expect(await getSession()).toBe(P_TOKEN);
    expect(await getSessionKind()).toBe('full');
    expect(auth!.signedIn).toBe(true);
    expect(auth!.provisional).toBe(false);
    expect(push.registerDevice).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(purchases.loginPurchases).toHaveBeenCalledWith(P_ID));
  });

  it('adoptSession() switches to the existing account (E3): full, device, RevenueCat as that account', async () => {
    await setSession(P_TOKEN, 'provisional');
    serve({
      'GET /v1/me': (init: RequestInit) =>
        bearer(init) === `Bearer ${A_TOKEN}`
          ? { id: A_ID, provisional: false }
          : { id: P_ID, provisional: true },
    });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await act(() => auth!.adoptSession(A_TOKEN));
    expect(await getSession()).toBe(A_TOKEN);
    expect(await getSessionKind()).toBe('full');
    expect(auth!.provisional).toBe(false);
    expect(push.registerDevice).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(purchases.loginPurchases).toHaveBeenCalledWith(A_ID));
    expect(purchases.loginPurchases).not.toHaveBeenCalledWith(P_ID);
  });

  it('restores and syncs once after a sign-in when restoreAfterSignIn is set', async () => {
    await setFlag('restoreAfterSignIn', true);
    serve({
      'POST /v1/auth/email/verify-code': { token: A_TOKEN },
      'GET /v1/me': { id: A_ID, email: 'kim@example.de', provisional: false },
      'POST /v1/billing/store/sync': { status: 'active' },
    });
    const first = await show();
    await waitFor(() => expect(auth?.signedIn).toBe(false));
    await act(() => auth!.verifyCode('kim@example.de', '123456'));
    await waitFor(() => expect(purchases.restoreStorePurchases).toHaveBeenCalledWith(A_ID));
    await waitFor(() =>
      expect(calls().filter((c) => c === 'POST /v1/billing/store/sync')).toHaveLength(1),
    );
    // RevenueCat runs as the signed-in account before the store re-sends the purchases.
    expect(purchases.loginPurchases).toHaveBeenCalledWith(A_ID);
    expect(purchases.loginPurchases.mock.invocationCallOrder[0]).toBeLessThan(
      purchases.restoreStorePurchases.mock.invocationCallOrder[0]!,
    );
    expect(await getFlag('restoreAfterSignIn')).toBe(false);
    await settle();
    expect(purchases.restoreStorePurchases).toHaveBeenCalledTimes(1);
    await first.unmount();

    // Once: the next start with the same session does not restore again.
    await show();
    await waitFor(() => expect(purchases.loginPurchases).toHaveBeenCalledTimes(2));
    await settle();
    expect(purchases.restoreStorePurchases).toHaveBeenCalledTimes(1);
    expect(calls().filter((c) => c === 'POST /v1/billing/store/sync')).toHaveLength(1);
  });

  it('a failed restore still syncs and clears the flag', async () => {
    await setFlag('restoreAfterSignIn', true);
    purchases.restoreStorePurchases.mockRejectedValueOnce(new Error('store unavailable'));
    await setSession(A_TOKEN);
    serve({ 'GET /v1/me': { id: A_ID, provisional: false } });
    await show();
    await waitFor(() =>
      expect(calls().filter((c) => c === 'POST /v1/billing/store/sync')).toHaveLength(1),
    );
    expect(await getFlag('restoreAfterSignIn')).toBe(false);
  });

  it('„Konto sichern“ never restores through the sign-in path: secured() and adoptSession() clear the flag', async () => {
    // E1/E2: the same account keeps its purchase; nothing to restore.
    await setSession(P_TOKEN, 'provisional');
    await setFlag('restoreAfterSignIn', true);
    let mockServerProvisional = true;
    serve({
      'GET /v1/me': (init: RequestInit) =>
        bearer(init) === `Bearer ${A_TOKEN}`
          ? { id: A_ID, provisional: false }
          : { id: P_ID, provisional: mockServerProvisional },
      'POST /v1/billing/store/sync': { status: 'active' },
    });
    const first = await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await settle();
    mockServerProvisional = false;
    await act(() => auth!.secured());
    await waitFor(() => expect(purchases.loginPurchases).toHaveBeenCalledWith(P_ID));
    await settle();
    expect(purchases.restoreStorePurchases).not.toHaveBeenCalled();
    expect(calls()).not.toContain('POST /v1/billing/store/sync');
    expect(await getFlag('restoreAfterSignIn')).toBe(false);
    await first.unmount();

    // E3: the screen restores itself, once; the provider must not add a second Apple prompt.
    jest.clearAllMocks();
    await setSession(P_TOKEN, 'provisional');
    await setFlag('restoreAfterSignIn', true);
    mockServerProvisional = true;
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await act(() => auth!.adoptSession(A_TOKEN));
    await waitFor(() => expect(purchases.loginPurchases).toHaveBeenCalledWith(A_ID));
    await settle();
    expect(purchases.restoreStorePurchases).not.toHaveBeenCalled();
    expect(await getFlag('restoreAfterSignIn')).toBe(false);
  });

  it('a failed Keychain write after the server secured the account does not stop the app', async () => {
    const secure = jest.requireMock('expo-secure-store') as { setItemAsync: jest.Mock };
    await setSession(P_TOKEN, 'provisional');
    let mockServerProvisional = true;
    serve({ 'GET /v1/me': () => ({ id: P_ID, provisional: mockServerProvisional }) });
    const first = await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await settle();
    mockServerProvisional = false;
    secure.setItemAsync.mockRejectedValueOnce(new Error('keychain busy'));
    await act(() => auth!.secured());
    expect(auth!.provisional).toBe(false);
    expect(push.registerDevice).toHaveBeenCalledTimes(1);
    await first.unmount();

    // E3: every Keychain write fails; this run still continues as the joined account.
    jest.clearAllMocks();
    await setSession(P_TOKEN, 'provisional');
    serve({
      'GET /v1/me': (init: RequestInit) =>
        bearer(init) === `Bearer ${A_TOKEN}`
          ? { id: A_ID, provisional: false }
          : { id: P_ID, provisional: true },
    });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    secure.setItemAsync.mockRejectedValueOnce(new Error('keychain busy'));
    secure.setItemAsync.mockRejectedValueOnce(new Error('keychain busy'));
    await act(() => auth!.adoptSession(A_TOKEN));
    expect(await getSession()).toBe(A_TOKEN);
    expect(auth!.provisional).toBe(false);
    await waitFor(() => expect(purchases.loginPurchases).toHaveBeenCalledWith(A_ID));
  });

  it('a 401 always ends signed out, even when the Keychain delete fails', async () => {
    const secure = jest.requireMock('expo-secure-store') as { deleteItemAsync: jest.Mock };
    await setSession(P_TOKEN, 'provisional');
    serve({ 'GET /v1/me': { id: P_ID, provisional: true } });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await settle();
    secure.deleteItemAsync.mockRejectedValueOnce(new Error('keychain busy'));
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ error: 'not_signed_in' }),
    })) as unknown as typeof fetch;
    await act(async () => {
      await api('/v1/billing/store/sync', { body: {} }).catch(() => undefined);
    });
    await waitFor(() => expect(auth!.signedIn).toBe(false));
    expect(auth!.account).toBe(false);
  });

  it('a 401 for the provisional session clears mustSecure (plan task 11)', async () => {
    await setSession(P_TOKEN, 'provisional');
    await setFlag('mustSecure', true);
    serve({ 'GET /v1/me': { id: P_ID, provisional: true } });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await settle();
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ error: 'not_signed_in' }),
    })) as unknown as typeof fetch;
    await act(async () => {
      await api('/v1/billing/store/sync', { body: {} }).catch(() => undefined);
    });
    await waitFor(() => expect(auth!.signedIn).toBe(false));
    expect(await getFlag('mustSecure')).toBe(false);
  });

  it('a 401 ends the owned-elsewhere hold but keeps the sign-in intent', async () => {
    await setSession(P_TOKEN, 'provisional');
    serve({ 'GET /v1/me': { id: P_ID, provisional: true } });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await settle();
    setOwnedElsewhere('banner');
    setSignInIntent('kim@example.de');
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ error: 'not_signed_in' }),
    })) as unknown as typeof fetch;
    await act(async () => {
      await api('/v1/billing/store/sync', { body: {} }).catch(() => undefined);
    });
    await waitFor(() => expect(auth!.signedIn).toBe(false));
    expect(peekOwnedElsewhere()).toBeNull();
    expect(peekSignInIntent()).toBe('kim@example.de');
  });

  it('a 401 whose sign-out meets a new session keeps the new one (the swap race)', async () => {
    const secure = jest.requireMock('expo-secure-store') as {
      deleteItemAsync: jest.Mock;
      __store: Map<string, string>;
    };
    await setSession(P_TOKEN, 'provisional');
    serve({ 'GET /v1/me': { id: P_ID, provisional: true } });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await settle();
    // The sign-out's Keychain delete is slow; meanwhile „Konto sichern“ adopts the joined account (E3).
    let finishDelete!: () => void;
    secure.deleteItemAsync.mockImplementationOnce(
      (k: string) =>
        new Promise<void>((r) => {
          finishDelete = () => {
            secure.__store.delete(k);
            r();
          };
        }),
    );
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ error: 'not_signed_in' }),
    })) as unknown as typeof fetch;
    await act(async () => {
      await api('/v1/billing/store/sync', { body: {} }).catch(() => undefined);
    });
    serve({ 'GET /v1/me': { id: A_ID, provisional: false } });
    await act(() => auth!.adoptSession(A_TOKEN));
    await act(async () => finishDelete());
    await settle();
    expect(auth!.signedIn).toBe(true);
    expect(auth!.provisional).toBe(false);
    expect(await getSession()).toBe(A_TOKEN);
    expect(await getSessionKind()).toBe('full');
    expect(purchases.logoutPurchases).not.toHaveBeenCalled();
    // The new session is on disk too (the late delete did not wipe it): the next start keeps it.
    expect(secure.__store.get('ps.session')).toBe(A_TOKEN);
    expect(secure.__store.get('ps.sessionKind')).toBe('full');
  });

  it('a sign-in link is not redeemed while the purchase still needs „Konto sichern“', async () => {
    const LINK = 'link-token-0000000000000000000003';
    // The device flag (set after the purchase on this phone).
    await setSession(P_TOKEN, 'provisional');
    await setFlag('mustSecure', true);
    serve({
      'GET /v1/me': { id: P_ID, provisional: true },
      'POST /v1/auth/email/verify-link': { token: A_TOKEN },
      'POST /v1/app/auth/consume': { token: A_TOKEN },
    });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await act(() => auth!.consumeLink(LINK));
    await act(() => auth!.consume(LINK));
    expect(calls()).not.toContain('POST /v1/auth/email/verify-link');
    expect(calls()).not.toContain('POST /v1/app/auth/consume');
    expect(await getSession()).toBe(P_TOKEN);
    expect(auth!.provisional).toBe(true);

    // The server's word without the flag (another phone bought, the Keychain kept the session).
    await setFlag('mustSecure', false);
    serve({
      'GET /v1/me/profile': { email: null, provisional: true, secure: 'required' },
      'POST /v1/auth/email/verify-link': { token: A_TOKEN },
    });
    await act(() => auth!.consumeLink(LINK));
    expect(calls()).not.toContain('POST /v1/auth/email/verify-link');
    expect(await getSession()).toBe(P_TOKEN);

    // Nothing bought on this provisional account: the link signs in as before, and the same link was
    // never spent by the refused tries.
    serve({
      'GET /v1/me/profile': { email: null, provisional: true, secure: 'none' },
      'POST /v1/auth/email/verify-link': { token: A_TOKEN },
      'GET /v1/me': { id: A_ID, provisional: false },
    });
    await act(() => auth!.consumeLink(LINK));
    expect(calls()).toContain('POST /v1/auth/email/verify-link');
    expect(await getSession()).toBe(A_TOKEN);
    expect(auth!.provisional).toBe(false);
  });

  it('signing out clears the sign-in intent (pay first)', async () => {
    await setSession(A_TOKEN);
    serve({ 'GET /v1/me': { id: A_ID, provisional: false } });
    await show();
    await waitFor(() => expect(auth?.signedIn).toBe(true));
    setSignInIntent('kim@example.de');
    setOwnedElsewhere('signIn');
    await act(() => auth!.signOut());
    expect(peekSignInIntent()).toBeNull();
    expect(peekOwnedElsewhere()).toBeNull();
    expect(auth!.signedIn).toBe(false);
  });

  it('signing in as the purchase’s owner ends the owned-elsewhere hold (plan task 11)', async () => {
    await setSession(P_TOKEN, 'provisional');
    serve({
      'GET /v1/me': (init: RequestInit) =>
        bearer(init) === `Bearer ${A_TOKEN}`
          ? { id: A_ID, provisional: false }
          : { id: P_ID, provisional: true },
      'POST /v1/auth/email/verify-code': { token: A_TOKEN },
    });
    await show();
    await waitFor(() => expect(auth?.provisional).toBe(true));
    setOwnedElsewhere('signIn');
    await act(() => auth!.verifyCode('kim@example.de', '123456'));
    expect(peekOwnedElsewhere()).toBeNull();
    expect(auth!.provisional).toBe(false);
  });

  it('the alerts store does not load for a provisional session', async () => {
    await setSession(P_TOKEN, 'provisional');
    let mockServerProvisional = true;
    serve({
      'GET /v1/me': () => ({ id: P_ID, provisional: mockServerProvisional }),
      'GET /v1/app/alerts': { alerts: [], next: null, pushReady: true, unseenCount: 0 },
    });
    await render(
      <AuthProvider>
        <AlertsProvider>
          <Probe />
        </AlertsProvider>
      </AuthProvider>,
    );
    await waitFor(() => expect(auth?.provisional).toBe(true));
    await settle();
    expect(calls()).not.toContain('GET /v1/app/alerts');

    // Secured: the same session is a full one and the list loads.
    mockServerProvisional = false;
    await act(() => auth!.secured());
    await waitFor(() => expect(calls()).toContain('GET /v1/app/alerts'));
  });
});
