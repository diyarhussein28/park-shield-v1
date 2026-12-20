import * as Notifications from 'expo-notifications';
import { api, ApiError, setNotSecuredHandler, setUnauthorizedHandler } from './api';
import { tokenFromLink } from './auth';
import { minutesSince } from './chat';
import { ACK_ACTION } from './config';
import { format, messages } from './i18n';
import { looksPersonal } from './personal';
import { handleResponse, requestPermission } from './push';
import type * as PurchasesModule from './purchases';
import { clearSession, getSession, getSessionKind, setSession, setSessionKind } from './session';
import type * as SessionModule from './session';

const ok = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 300, status, json: async () => body } as Response);

beforeEach(async () => {
  global.fetch = jest.fn(() => ok({}));
  await clearSession();
});

const ALERT = '3f1e6a3c-1b2d-4c5e-8f90-1a2b3c4d5e6f';
const response = (actionIdentifier: string, data: Record<string, unknown> = { alertId: ALERT }) =>
  ({
    actionIdentifier,
    notification: { request: { content: { data } } },
  }) as unknown as Notifications.NotificationResponse;

describe('i18n', () => {
  it('German and English have the same keys and no empty text', () => {
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.de).sort());
    for (const v of [...Object.values(messages.de), ...Object.values(messages.en)]) {
      expect(v.trim()).not.toBe('');
    }
  });

  it('formats values and plurals', () => {
    expect(format('{count, plural, one {# Foto} other {# Fotos}}', { count: 1 })).toBe('1 Foto');
    expect(format('{count, plural, one {# Foto} other {# Fotos}}', { count: 2 })).toBe('2 Fotos');
    expect(format('Hallo {name}', { name: 'Kim' })).toBe('Hallo Kim');
  });
});

describe('sign-in links', () => {
  const token = 'AbC123dEf456gHi789jKl012mNo345pQr678sTu901v';
  it('reads the token from the fragment of every link form', () => {
    expect(tokenFromLink(`https://park-shield.de/app/anmelden#t=${token}`)).toBe(token);
    expect(tokenFromLink(`parkshield://anmelden#t=${token}`)).toBe(token);
    expect(tokenFromLink(`parkshield://anmelden?t=${token}`)).toBe(token);
    expect(tokenFromLink('https://park-shield.de/app/anmelden')).toBeNull();
    expect(tokenFromLink(`https://park-shield.de/x#t=short`)).toBeNull();
    expect(tokenFromLink(null)).toBeNull();
  });
});

describe('API client', () => {
  it('sends the session as bearer token, never as a cookie', async () => {
    await setSession('session-token-0000000000000000000001');
    await api('/v1/app/alerts');
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://api.test/v1/app/alerts');
    expect(init.headers.authorization).toBe('Bearer session-token-0000000000000000000001');
    expect(init.headers.cookie).toBeUndefined();
  });

  it('signs out when the API says the session is gone', async () => {
    await setSession('session-token-0000000000000000000001');
    const gone = jest.fn();
    setUnauthorizedHandler(gone);
    global.fetch = jest.fn(() => ok({ error: 'not_signed_in' }, 401));
    await expect(api('/v1/app/alerts')).rejects.toThrow('not_signed_in');
    expect(gone).toHaveBeenCalled();
  });

  // Pay first (plan 2026-12-20, spec §5.2): a provisional session reaches only the allowlist; every other
  // route answers 403 `account_not_secured`. That is no sign-out: the session stays, „Konto sichern“ follows.
  it('403 account_not_secured keeps the session and calls the not-secured handler', async () => {
    await setSession('provisional-token-00000000000000000001', 'provisional');
    const gone = jest.fn();
    const notSecured = jest.fn();
    setUnauthorizedHandler(gone);
    setNotSecuredHandler(notSecured);
    global.fetch = jest.fn(() => ok({ error: 'account_not_secured' }, 403));
    const err = await api('/v1/vehicles').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(403);
    expect(notSecured).toHaveBeenCalledTimes(1);
    expect(gone).not.toHaveBeenCalled();
    expect(await getSession()).toBe('provisional-token-00000000000000000001');
    expect(await getSessionKind()).toBe('provisional');
    // Any other 403 is an ordinary error (demo_read_only, forbidden, …): no detour.
    global.fetch = jest.fn(() => ok({ error: 'forbidden' }, 403));
    await expect(api('/v1/vehicles')).rejects.toThrow('forbidden');
    expect(notSecured).toHaveBeenCalledTimes(1);
  });

  // Decision 9: „Konto sichern“ for an existing account (E3) swaps the token while other requests are in
  // flight; the old token is revoked on the server, so their late 401 must not end the new session.
  it('a 401 for a token that is no longer the session does not sign out', async () => {
    await setSession('provisional-token-00000000000000000001', 'provisional');
    const gone = jest.fn();
    setUnauthorizedHandler(gone);
    global.fetch = jest.fn(async () => {
      await setSession('session-token-0000000000000000000002');
      return ok({ error: 'not_signed_in' }, 401);
    });
    await expect(api('/v1/me/profile')).rejects.toThrow('not_signed_in');
    expect(gone).not.toHaveBeenCalled();
    expect(await getSession()).toBe('session-token-0000000000000000000002');
    // The same answer for the current token still signs out.
    global.fetch = jest.fn(() => ok({ error: 'not_signed_in' }, 401));
    await expect(api('/v1/me/profile')).rejects.toThrow('not_signed_in');
    expect(gone).toHaveBeenCalledTimes(1);
  });
});

describe('store sync (plan decision 11)', () => {
  type PurchasesMock = {
    configure: jest.Mock;
    syncPurchases: jest.Mock;
    restorePurchases: jest.Mock;
  };
  const load = () => {
    let mod!: typeof PurchasesModule;
    let sdk!: PurchasesMock;
    jest.isolateModules(() => {
      /* eslint-disable @typescript-eslint/no-require-imports */
      sdk = (require('react-native-purchases') as { default: PurchasesMock }).default;
      mod = require('./purchases') as typeof PurchasesModule;
      /* eslint-enable @typescript-eslint/no-require-imports */
    });
    return { mod, sdk };
  };

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY;
  });

  it('runs RevenueCat as the user and syncs without the restore prompt', async () => {
    process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY = 'appl_public_test_key';
    const { mod, sdk } = load();
    await mod.syncStorePurchases('2b9e4f70-1c3d-4a5b-8e6f-7a8b9c0d1e22');
    expect(sdk.configure).toHaveBeenCalledWith({
      apiKey: 'appl_public_test_key',
      appUserID: '2b9e4f70-1c3d-4a5b-8e6f-7a8b9c0d1e22',
    });
    expect(sdk.syncPurchases).toHaveBeenCalledTimes(1);
    expect(sdk.restorePurchases).not.toHaveBeenCalled();
  });

  it('without store billing nothing is configured or synced', async () => {
    const { mod, sdk } = load();
    await mod.syncStorePurchases('2b9e4f70-1c3d-4a5b-8e6f-7a8b9c0d1e22');
    expect(sdk.configure).not.toHaveBeenCalled();
    expect(sdk.syncPurchases).not.toHaveBeenCalled();
  });
});

describe('session kind', () => {
  it('stores the kind next to the token and clears both', async () => {
    const store = (jest.requireMock('expo-secure-store') as { __store: Map<string, string> })
      .__store;
    expect(await getSessionKind()).toBeNull();
    await setSession('provisional-token-00000000000000000001', 'provisional');
    expect(await getSessionKind()).toBe('provisional');
    expect(store.get('ps.sessionKind')).toBe('provisional');
    await setSessionKind('full');
    expect(await getSessionKind()).toBe('full');
    expect(await getSession()).toBe('provisional-token-00000000000000000001');
    await setSession('session-token-0000000000000000000002');
    expect(await getSessionKind()).toBe('full');
    await clearSession();
    expect(await getSession()).toBeNull();
    expect(await getSessionKind()).toBeNull();
    expect(store.has('ps.session')).toBe(false);
    expect(store.has('ps.sessionKind')).toBe(false);
  });

  it('a new session counts at once, before the Keychain writes finish (decision 9)', async () => {
    const secure = jest.requireMock('expo-secure-store') as { setItemAsync: jest.Mock };
    await setSession('provisional-token-00000000000000000001', 'provisional');
    secure.setItemAsync.mockClear();
    let release!: () => void;
    secure.setItemAsync.mockImplementationOnce(
      () =>
        new Promise<void>((r) => {
          release = r;
        }),
    );
    const saving = setSession('session-token-0000000000000000000002', 'full');
    // The kind write still hangs: the new token and its kind already count.
    expect(await getSession()).toBe('session-token-0000000000000000000002');
    expect(await getSessionKind()).toBe('full');
    release();
    await saving;
    // On disk the kind is written before the token (an app killed in between keeps the old token).
    expect(secure.setItemAsync.mock.calls.map(([k]: [string]) => k)).toEqual([
      'ps.sessionKind',
      'ps.session',
    ]);
  });

  it('a late 401 for the replaced token does not sign out while the new one is being saved', async () => {
    const secure = jest.requireMock('expo-secure-store') as { setItemAsync: jest.Mock };
    await setSession('provisional-token-00000000000000000001', 'provisional');
    const signOut = jest.fn();
    setUnauthorizedHandler(signOut);
    let answer!: (r: Response) => void;
    global.fetch = jest.fn(
      () =>
        new Promise<Response>((r) => {
          answer = r;
        }),
    ) as unknown as typeof fetch;
    const request = api('/v1/billing/store/sync', { body: {} }).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 0));
    // „Konto sichern“ joined an existing account: its token replaces the provisional one, and the
    // Keychain is slow.
    secure.setItemAsync.mockImplementationOnce(() => new Promise<void>(() => undefined));
    void setSession('session-token-0000000000000000000002', 'full');
    answer({ ok: false, status: 401, json: async () => ({ error: 'not_signed_in' }) } as Response);
    await request;
    expect(signOut).not.toHaveBeenCalled();
    setUnauthorizedHandler(() => undefined);
  });

  it('a failed Keychain write of the kind does not throw: the kind counts for this run', async () => {
    const secure = jest.requireMock('expo-secure-store') as { setItemAsync: jest.Mock };
    await setSession('provisional-token-00000000000000000001', 'provisional');
    secure.setItemAsync.mockRejectedValueOnce(new Error('keychain busy'));
    await expect(setSessionKind('full')).resolves.toBeUndefined();
    expect(await getSessionKind()).toBe('full');
  });

  it('a session saved by an older app version (no kind) is a full one', async () => {
    // A cold start of 1.7.0 over a session of 1.6.x: the Keychain has the token and no kind.
    let fresh!: typeof SessionModule;
    jest.isolateModules(() => {
      /* eslint-disable @typescript-eslint/no-require-imports */
      const disk = (require('expo-secure-store') as { __store: Map<string, string> }).__store;
      disk.set('ps.session', 'session-token-0000000000000000000001');
      fresh = require('./session') as typeof SessionModule;
      /* eslint-enable @typescript-eslint/no-require-imports */
    });
    expect(await fresh.getSession()).toBe('session-token-0000000000000000000001');
    expect(await fresh.getSessionKind()).toBe('full');
  });
});

describe('push responses', () => {
  it('„Ich komme" on the notification acknowledges once and opens the alert', async () => {
    await setSession('session-token-0000000000000000000001');
    const open = jest.fn();
    expect(await handleResponse(response(ACK_ACTION), open)).toBe('acknowledged');
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe(`https://api.test/v1/app/alerts/${ALERT}/ack`);
    expect(JSON.parse(init.body)).toEqual({ reply: 'coming' });
    expect(open).toHaveBeenCalledWith(ALERT, 'alert');
  });

  it('a tap opens the alert without acknowledging; foreign data is ignored', async () => {
    const open = jest.fn();
    expect(await handleResponse(response(Notifications.DEFAULT_ACTION_IDENTIFIER), open)).toBe(
      'opened',
    );
    expect(global.fetch).not.toHaveBeenCalled();
    expect(await handleResponse(response('x', { alertId: '../../v1/me' }), open)).toBe('ignored');
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('an iOS remote push without `body` still opens its alert (ids from the raw payload)', async () => {
    const open = jest.fn();
    const remote = {
      actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
      notification: {
        request: {
          content: { data: null },
          trigger: { type: 'push', payload: { aps: {}, alertId: ALERT, type: 'blocking' } },
        },
      },
    } as unknown as Notifications.NotificationResponse;
    expect(await handleResponse(remote, open)).toBe('opened');
    expect(open).toHaveBeenCalledWith(ALERT, 'alert');
  });

  it('a tap on a chat push opens the chat, not the alert', async () => {
    const open = jest.fn();
    const chat = response(Notifications.DEFAULT_ACTION_IDENTIFIER, {
      alertId: ALERT,
      type: 'blocking',
      kind: 'chat',
    });
    expect(await handleResponse(chat, open)).toBe('opened');
    expect(open).toHaveBeenCalledWith(ALERT, 'chat');
  });

  it('iOS answering without its dialog is no refusal: no e-mail hint, the button stays', async () => {
    await setSession('session-token-0000000000000000000001');
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({
      granted: false,
      canAskAgain: true,
    });
    expect(await requestPermission()).toBe('undetermined');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('a denied permission tells the API (e-mail hint) and keeps the banner state', async () => {
    await setSession('session-token-0000000000000000000001');
    expect(await requestPermission()).toBe('denied');
    const [url] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://api.test/v1/app/push-denied');
  });
});

describe('chat helpers', () => {
  it('warns before personal data in owner messages', () => {
    expect(looksPersonal('Ruf mich an: 0151 23456789')).toBe(true);
    expect(looksPersonal('kim@example.de')).toBe(true);
    expect(looksPersonal('Ich wohne in der Hauptstraße 12')).toBe(true);
    expect(looksPersonal('Ich bin in 2 Minuten am Fahrzeug.')).toBe(false);
  });

  it('computes "zuletzt vor X Min."', () => {
    const now = Date.parse('2026-11-19T12:10:00Z');
    expect(minutesSince('2026-11-19T12:03:00Z', now)).toBe(7);
    expect(minutesSince(null, now)).toBeNull();
  });
});
