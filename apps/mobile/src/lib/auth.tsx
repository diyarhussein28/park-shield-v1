import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { demoActive, endDemo, useDemo } from './demo-mode';
import { api, setUnauthorizedHandler } from './api';
import { lang } from './i18n';
import { clearAccountFlags } from './prefs';
import { loginPurchases, logoutPurchases } from './purchases';
import { registerDevice, unregisterDevice } from './push';
import { cancelReminders } from './subscribe-reminders';
import { removeAllVehiclePhotos } from './vehicle-photo';
import { clearSession, getSession, setSession } from './session';

interface Auth {
  /**
   * undefined while the Keychain/Keystore is read. Also true while the read-only demo runs (2026-12-18):
   * the app shows its real screens then, with the demo data.
   */
  signedIn: boolean | undefined;
  /** A real session on this phone (the demo does not count). */
  account: boolean | undefined;
  /** Sends the sign-in e-mail (6-digit code + link to the bridge page) with the app's return address. */
  requestCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  /** Redeems a link token from the bridge page (auth/callback); the same token only once. */
  consumeLink: (token: string) => Promise<void>;
  /** Legacy links of older e-mails (/app/anmelden#t=…). */
  consume: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<Auth | null>(null);

const PLATFORM = Platform.OS === 'ios' ? 'ios' : 'android';
/**
 * Link tokens redeemed in this app run (memory only). A token that arrives again gets the first
 * attempt's outcome, success or failure, instead of a second request.
 */
const redeemed = new Map<string, Promise<void>>();

/** The one-time token from a sign-in link (fragment `#t=…` of /app/anmelden or parkshield://anmelden). */
export function tokenFromLink(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /[#?&]t=([A-Za-z0-9_-]{20,100})(?:&|$)/.exec(url);
  return m?.[1] ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    void getSession().then((s) => setSignedIn(Boolean(s)));
    setUnauthorizedHandler(() => {
      void clearSession()
        .then(() => logoutPurchases())
        .then(() => setSignedIn(false));
    });
  }, []);

  // The store SDK (RevenueCat) runs as this account's user id, never as an anonymous id (A1). After a
  // sign-in and when a saved session is restored at start.
  useEffect(() => {
    if (!signedIn) return;
    void api<{ id?: string }>('/v1/me')
      .then((me) => (me.id ? loginPurchases(me.id) : undefined))
      .catch(() => undefined);
  }, [signedIn]);

  const start = useCallback(async (token: string) => {
    await setSession(token);
    setSignedIn(true);
    await registerDevice().catch(() => false);
  }, []);

  const requestCode = useCallback(async (email: string) => {
    await api('/v1/auth/email/request', {
      body: {
        email: email.trim(),
        locale: lang(),
        redirectUri: Linking.createURL('auth/callback'),
      },
      auth: false,
    });
  }, []);

  const verifyCode = useCallback(
    async (email: string, code: string) => {
      const r = await api<{ token: string }>('/v1/auth/email/verify-code', {
        body: { email: email.trim(), code, platform: PLATFORM },
        auth: false,
      });
      await start(r.token);
    },
    [start],
  );

  const consumeLink = useCallback(
    async (token: string) => {
      // A link can arrive twice (cold start and the running app, or a double tap): redeem it once.
      let attempt = redeemed.get(token);
      if (!attempt) {
        attempt = api<{ token: string }>('/v1/auth/email/verify-link', {
          body: { token, platform: PLATFORM },
          auth: false,
        }).then((r) => start(r.token));
        redeemed.set(token, attempt);
      }
      return attempt;
    },
    [start],
  );

  const consume = useCallback(
    async (token: string) => {
      const r = await api<{ token: string }>('/v1/app/auth/consume', {
        body: { token, platform: PLATFORM },
        auth: false,
      });
      await start(r.token);
    },
    [start],
  );

  /**
   * „Abmelden“ (2026-11-22): the push token is removed on the server, the session is revoked there,
   * the tokens leave the Keychain/Keystore, and every personal thing on this phone goes (flags, car
   * photos). Signing out flips `signedIn`, which clears the in-memory stores (alerts, profile, lock).
   * Only the app language stays. The caller resets navigation to the first onboarding slide.
   */
  const signOut = useCallback(async () => {
    // Inside the read-only demo „Abmelden“ only leaves the demo: the real session, the push token and
    // everything on this phone stay (review 2026-12-18).
    if (demoActive()) {
      endDemo();
      return;
    }
    await unregisterDevice();
    await api('/v1/auth/logout', { body: {} }).catch(() => undefined);
    await clearSession();
    await logoutPurchases();
    await clearAccountFlags();
    // Subscribe reminders already in the OS schedule (design 2026-12-15 §A4): the next person on this
    // phone never agreed to them.
    await cancelReminders();
    try {
      removeAllVehiclePhotos();
    } catch {
      // nothing stored
    }
    redeemed.clear();
    setSignedIn(false);
  }, []);

  const demo = useDemo().active;
  const value = useMemo(
    () => ({
      signedIn: demo ? true : signedIn,
      account: signedIn,
      requestCode,
      verifyCode,
      consumeLink,
      consume,
      signOut,
    }),
    [demo, signedIn, requestCode, verifyCode, consumeLink, consume, signOut],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): Auth {
  const a = useContext(Ctx);
  if (!a) throw new Error('useAuth outside AuthProvider');
  return a;
}
