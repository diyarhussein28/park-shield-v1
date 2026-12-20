import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as Linking from 'expo-linking';
import { Platform } from 'react-native';
import { demoActive, endDemo, useDemo } from './demo-mode';
import { api, setUnauthorizedHandler } from './api';
import { lang } from './i18n';
import { clearOwnedElsewhere, clearSignInIntent } from './pay-first';
import { clearAccountFlags, getFlag, setFlag } from './prefs';
import { loginPurchases, logoutPurchases, restoreStorePurchases } from './purchases';
import { registerDevice, unregisterDevice } from './push';
import { cancelReminders } from './subscribe-reminders';
import { removeAllVehiclePhotos } from './vehicle-photo';
import {
  clearSession,
  getSession,
  getSessionKind,
  setSession,
  setSessionKind,
  type SessionKind,
} from './session';

interface Auth {
  /**
   * undefined while the Keychain/Keystore is read. Also true while the read-only demo runs (2026-12-18):
   * the app shows its real screens then, with the demo data.
   */
  signedIn: boolean | undefined;
  /** A real session on this phone (the demo does not count). */
  account: boolean | undefined;
  /**
   * Pay first (plan 2026-12-20): the real session is a provisional one (bought or about to buy, no
   * verified e-mail yet). undefined exactly while `account` is; false without a session. The demo does
   * not change it.
   */
  provisional: boolean | undefined;
  /** Sends the sign-in e-mail (6-digit code + link to the bridge page) with the app's return address. */
  requestCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  /**
   * Redeems a link token from the bridge page (auth/callback); the same token only once. `held`: not
   * redeemed, a purchase on this phone still owes „Konto sichern“ (the gate shows it; stay put).
   */
  consumeLink: (token: string) => Promise<LinkResult>;
  /** Legacy links of older e-mails (/app/anmelden#t=…); `held` as for consumeLink. */
  consume: (token: string) => Promise<LinkResult>;
  /**
   * Pay first: creates the provisional account (`POST /v1/account/provisional`) on the first pay, coupon
   * or restore tap and keeps its session. No device registration and no RevenueCat here: the caller logs
   * RevenueCat in after `store/prepare` (rule A1). A second call while one is on its way gets the same
   * account (a double tap). Errors (404 `pay_first_off`, 429) propagate; nothing is stored then.
   */
  startProvisional: () => Promise<{ userId: string }>;
  /** „Konto sichern“ attached the address to this account (E1/E2): the same token is a full session. */
  secured: () => Promise<void>;
  /** „Konto sichern“ joined an existing account (E3): its new session replaces the provisional one. */
  adoptSession: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
}

/** A sign-in link: redeemed (signed in), or held back for „Konto sichern“ (pay first). */
export type LinkResult = 'signed_in' | 'held';

const Ctx = createContext<Auth | null>(null);

const PLATFORM = Platform.OS === 'ios' ? 'ios' : 'android';
/**
 * Link tokens redeemed in this app run (memory only). A token that arrives again gets the first
 * attempt's outcome, success or failure, instead of a second request.
 */
const redeemed = new Map<string, Promise<LinkResult>>();

/**
 * Pay first: a provisional session whose purchase still owes „Konto sichern“ never switches to another
 * account by a sign-in link (the purchase would stay without its e-mail and its confirmation unsent);
 * the gate shows „Konto sichern“ instead. The device flag first (set right after the purchase), else
 * the server's word. A refused link stays unspent.
 */
async function purchaseNeedsSecuring(): Promise<boolean> {
  if ((await getSessionKind()) !== 'provisional') return false;
  if (await getFlag('mustSecure')) return true;
  const p = await api<{ secure?: string }>('/v1/me/profile').catch(() => null);
  return p?.secure === 'required';
}

/** The one-time token from a sign-in link (fragment `#t=…` of /app/anmelden or parkshield://anmelden). */
export function tokenFromLink(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /[#?&]t=([A-Za-z0-9_-]{20,100})(?:&|$)/.exec(url);
  return m?.[1] ?? null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined while read; null without a session.
  const [kind, setKind] = useState<SessionKind | null | undefined>(undefined);
  /** The kind read at start is checked once against the server (`GET /v1/me` says `provisional`). */
  const checkSaved = useRef(false);
  /** One store restore at a time (restoreAfterSignIn). */
  const restoring = useRef(false);

  useEffect(() => {
    void Promise.all([getSession(), getSessionKind()]).then(([token, saved]) => {
      checkSaved.current = Boolean(token);
      setKind(token ? (saved ?? 'full') : null);
    });
    // Always ends signed out, even when the Keychain or the store SDK fails: a revoked session must never
    // keep the app on a screen that needs it (pay first: „Konto sichern“ then goes to the sign-in).
    setUnauthorizedHandler(() => {
      void clearSession()
        .catch(() => undefined)
        .then(async () => {
          // A new session was saved while this one was dropped (pay first: „Konto sichern“ adopts the
          // joined account while an answer for the revoked token arrives): it stays, and is written
          // again, since the late delete may have wiped it on disk.
          const now = await getSession();
          if (now) {
            await setSession(now, (await getSessionKind()) ?? 'full').catch(() => undefined);
            return;
          }
          await logoutPurchases().catch(() => undefined);
          // The purchase flag and the owned-elsewhere hold belonged to the dropped (provisional)
          // session (plan decision 7); the sign-in intent stays („Konto sichern“ set it for this 401).
          await setFlag('mustSecure', false);
          clearOwnedElsewhere();
          setKind(null);
        })
        .catch(() => setKind(null));
    });
  }, []);

  /**
   * The server already secured the account: nothing here may throw (a failed Keychain write only means
   * the next start asks the server again, see setSessionKind). `restoreAfterSignIn` runs only after a
   * real sign-in, never after „Konto sichern“ made the session full (E1/E2 keep the purchase on the same
   * account; E3 restores on that screen, once): a second restore is a second Apple Account prompt.
   */
  const becomeFull = useCallback(async () => {
    await setSessionKind('full');
    await setFlag('restoreAfterSignIn', false);
    checkSaved.current = false;
    setKind('full');
    await registerDevice().catch(() => false);
  }, []);

  // The store SDK (RevenueCat) runs as this account's user id, never as an anonymous id (A1). After a
  // sign-in and when a saved session is restored at start; never for a provisional session (pay first:
  // only its pay, coupon and restore taps log RevenueCat in, after `store/prepare`). The saved kind
  // follows the server's word: an app killed right after „Konto sichern“ still notes `provisional`.
  useEffect(() => {
    if (!kind) return;
    if (kind === 'provisional' && !checkSaved.current) return;
    let live = true;
    void api<{ id?: string; provisional?: boolean }>('/v1/me')
      .then(async (me) => {
        if (!live) return;
        checkSaved.current = false;
        if (kind === 'provisional') {
          if (me.provisional === false) await becomeFull();
          return;
        }
        if (me.provisional === true) {
          await setSessionKind('provisional');
          setKind('provisional');
          return;
        }
        if (!me.id) return;
        await loginPurchases(me.id);
        // The purchase belonged to this account (pay first, `owned_elsewhere`): once after its sign-in,
        // the store re-sends it under this id and the server takes it back (spec §7.1 rule 4).
        if (!(await getFlag('restoreAfterSignIn')) || !live || restoring.current) return;
        restoring.current = true; // checked and set in the same tick: one restore at a time
        try {
          await restoreStorePurchases(me.id).catch(() => undefined);
          await api('/v1/billing/store/sync', { body: {} }).catch(() => undefined);
        } finally {
          await setFlag('restoreAfterSignIn', false);
          restoring.current = false;
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [kind, becomeFull]);

  /** A real sign-in (code, link): a waiting `restoreAfterSignIn` runs once RevenueCat has the account. */
  const start = useCallback(async (token: string) => {
    await setSession(token, 'full');
    clearSignInIntent();
    checkSaved.current = false;
    setKind('full');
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
        attempt = purchaseNeedsSecuring().then(async (hold): Promise<LinkResult> => {
          if (hold) {
            redeemed.delete(token); // not spent: it may be used after „Konto sichern“
            return 'held';
          }
          const r = await api<{ token: string }>('/v1/auth/email/verify-link', {
            body: { token, platform: PLATFORM },
            auth: false,
          });
          await start(r.token);
          return 'signed_in';
        });
        redeemed.set(token, attempt);
      }
      return attempt;
    },
    [start],
  );

  const consume = useCallback(
    async (token: string): Promise<LinkResult> => {
      if (await purchaseNeedsSecuring()) return 'held';
      const r = await api<{ token: string }>('/v1/app/auth/consume', {
        body: { token, platform: PLATFORM },
        auth: false,
      });
      await start(r.token);
      return 'signed_in';
    },
    [start],
  );

  /** One account per tap: a second call while the first is on its way gets the same answer. */
  const creating = useRef<Promise<{ userId: string }> | null>(null);
  const startProvisional = useCallback(() => {
    creating.current ??= (async () => {
      const r = await api<{ token: string; expiresAt: string; userId: string }>(
        '/v1/account/provisional',
        { body: { platform: PLATFORM, locale: lang() }, auth: false },
      );
      await setSession(r.token, 'provisional');
      // Past the welcome slides (also from a link straight to the paywall): if this session ends,
      // the next stop is the sign-in, not the first slide.
      await setFlag('onboarded', true);
      checkSaved.current = false;
      setKind('provisional');
      return { userId: r.userId };
    })().finally(() => {
      creating.current = null;
    });
    return creating.current;
  }, []);

  const secured = becomeFull;

  /**
   * E3: the provisional token is revoked on the server; late 401s for it no longer sign out (api.ts,
   * the token is swapped in memory before any Keychain write). The server already joined the accounts,
   * so a failed Keychain write must not stop the switch: this run continues as the joined account. No
   * `restoreAfterSignIn` here: „Konto sichern“ restores the purchase itself, once.
   */
  const adoptSession = useCallback(async (token: string) => {
    await setSession(token, 'full').catch(() => undefined);
    await setFlag('restoreAfterSignIn', false);
    checkSaved.current = false;
    setKind('full');
    await registerDevice().catch(() => false);
  }, []);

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
    clearSignInIntent();
    setKind(null);
  }, []);

  const demo = useDemo().active;
  const signedIn = kind === undefined ? undefined : kind !== null;
  const provisional = kind === undefined ? undefined : kind === 'provisional';
  const value = useMemo(
    () => ({
      signedIn: demo ? true : signedIn,
      account: signedIn,
      provisional,
      requestCode,
      verifyCode,
      consumeLink,
      consume,
      startProvisional,
      secured,
      adoptSession,
      signOut,
    }),
    [
      demo,
      signedIn,
      provisional,
      requestCode,
      verifyCode,
      consumeLink,
      consume,
      startProvisional,
      secured,
      adoptSession,
      signOut,
    ],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): Auth {
  const a = useContext(Ctx);
  if (!a) throw new Error('useAuth outside AuthProvider');
  return a;
}

/** The auth state where a provider exists (null elsewhere, e.g. a form rendered on its own). */
export const useOptionalAuth = (): Auth | null => useContext(Ctx);
