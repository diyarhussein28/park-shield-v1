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
import { demoActive, useDemo } from './demo-mode';
import { api } from './api';
import { useAuth } from './auth';
import { getSessionKind } from './session';

/** The sign-up data (GET/PUT /v1/me/profile). The phone is the verified SMS number, masked. */
export interface ProfileData {
  firstName: string;
  lastName: string;
  street: string;
  postalCode: string;
  city: string;
  country: string;
}

/**
 * Pay first (spec 2026-12-20 §5.3): `required` = a provisional account with any contract row still owes
 * a verified e-mail („Konto sichern“, no way out); `move_purchase` = a verified account joined a
 * provisional purchase whose store transfer is not done yet (a banner on Start); otherwise `none`.
 */
export type SecureState = 'none' | 'required' | 'move_purchase';
const SECURE_STATES: readonly SecureState[] = ['none', 'required', 'move_purchase'];
/** A missing, odd or failed answer is `none` (an older server; never wait forever). */
const secureOf = (r: { secure?: SecureState } | null): SecureState =>
  r?.secure && SECURE_STATES.includes(r.secure) ? r.secure : 'none';
/**
 * How long the gate waits for the first `secure` answer (it waits only for a provisional session): a
 * request that hangs counts as `none` after this, like a failed one (never wait forever). The answer
 * still counts when it comes.
 */
export const SECURE_WAIT_MS = 5_000;

export interface ProfileResponse {
  /** null for a provisional account (pay first: bought, no e-mail yet). */
  email: string | null;
  complete: boolean;
  /** Never had a contract: the profile is part of the sign-up. */
  newAccount?: boolean;
  profile: (ProfileData & { source: 'signup' | 'completed_later'; completedAt: string }) | null;
  /** The verified mobile number, masked (e.g. „+49 ••• 4567“). */
  phone: string | null;
  /**
   * A verified mobile number exists (required since 2026-11-21: the escalation SMS). Older API answers
   * without the field count as verified, so an outdated server never locks the app.
   */
  phoneVerified?: boolean;
  /** Pay first: the account has no verified e-mail yet. Missing from older servers. */
  provisional?: boolean;
  /** Pay first: see SecureState. Missing from older servers (= `none`). */
  secure?: SecureState;
}

/**
 * The state the gate routes by: the device flag `mustSecure` (set right after the store purchase,
 * before the server synced) counts only for a provisional session (plan decision 7); otherwise the
 * server's word. Only a provisional account can owe the e-mail, so a full session is never `required`
 * (an answer still cached from the provisional session it replaced must not lock it).
 */
export function effectiveSecure(s: {
  server: SecureState | undefined;
  mustSecure: boolean;
  provisional: boolean | undefined;
}): SecureState | undefined {
  if (s.provisional && s.mustSecure) return 'required';
  if (s.provisional === false && s.server === 'required') return 'none';
  return s.server;
}

interface ProfileState {
  /** undefined while loading (or signed out). */
  data: ProfileResponse | null | undefined;
  complete: boolean | undefined;
  /** undefined while loading; true when offline (never block on a failed request). */
  phoneVerified: boolean | undefined;
  newAccount: boolean | undefined;
  /**
   * Pay first: the real session's state (the demo's data does not change it). undefined while loading
   * or signed out; `none` when the request failed or the server is older (never wait forever).
   */
  secure: SecureState | undefined;
  reload: () => Promise<void>;
  save: (input: ProfileData) => Promise<ProfileResponse>;
}

const Ctx = createContext<ProfileState | null>(null);

/**
 * Whether the signed-in account has its name and address (owner decision 2026-11-20: every account
 * needs them; old accounts complete them on the first open after the update, blocking) and a verified
 * mobile number (owner decision 2026-11-21, same blocking completion).
 */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const { signedIn, provisional } = useAuth();
  // The read-only demo (2026-12-18) switches the data source: load again on every switch.
  const demo = useDemo().active;
  const [data, setData] = useState<ProfileResponse | null | undefined>(undefined);
  const [secure, setSecure] = useState<SecureState | undefined>(undefined);
  const waitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopWait = useCallback(() => {
    if (waitTimer.current) clearTimeout(waitTimer.current);
    waitTimer.current = null;
  }, []);
  useEffect(() => stopWait, [stopWait]);

  const reload = useCallback(async () => {
    // Inside the demo `api()` answers from the demo data: only a real answer says what the real
    // session owes (pay first; the gate keeps „Konto sichern“ over the demo).
    const real = !demoActive();
    let timer: ReturnType<typeof setTimeout> | null = null;
    if (real) {
      // A stuck request never keeps the gate waiting (SECURE_WAIT_MS); a state already known stays.
      stopWait();
      timer = setTimeout(() => {
        waitTimer.current = null;
        setSecure((s) => s ?? 'none');
      }, SECURE_WAIT_MS);
      waitTimer.current = timer;
    }
    try {
      const r = await api<ProfileResponse>('/v1/me/profile');
      setData(r);
      if (real) setSecure(secureOf(r));
    } catch {
      // Offline: do not block the app (alerts must stay reachable); retried on the next load.
      setData(null);
      if (real) setSecure('none');
    } finally {
      if (timer && waitTimer.current === timer) stopWait();
    }
    // A demo that started before the first real answer (its push): a provisional session may still
    // owe „Konto sichern“, and that must win over the demo. Its real word is read beside the demo data.
    if (!real && (await getSessionKind()) === 'provisional')
      setSecure(
        secureOf(
          await api<ProfileResponse>('/v1/me/profile', { outsideDemo: true }).catch(() => null),
        ),
      );
  }, [stopWait]);

  // Also when the session's kind changes (pay first: „Konto sichern“ made it full, or joined another
  // account): the provisional account's answer no longer applies.
  useEffect(() => {
    if (!signedIn) {
      stopWait();
      setData(undefined);
      setSecure(undefined);
      return;
    }
    void reload();
  }, [signedIn, provisional, demo, reload, stopWait]);

  const save = useCallback(async (input: ProfileData) => {
    const r = await api<ProfileResponse>('/v1/me/profile', { method: 'PUT', body: input });
    setData(r);
    return r;
  }, []);

  const value = useMemo(
    () => ({
      data,
      complete: data === undefined ? undefined : (data?.complete ?? true),
      phoneVerified: data === undefined ? undefined : data?.phoneVerified !== false,
      // undefined while loading, so the gate waits; offline (null) counts as an existing account.
      newAccount: data === undefined ? undefined : Boolean(data?.newAccount),
      secure,
      reload,
      save,
    }),
    [data, secure, reload, save],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** The profile where a provider exists (null elsewhere, e.g. a form rendered on its own). */
export const useOptionalProfile = (): ProfileState | null => useContext(Ctx);

export function useProfile(): ProfileState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useProfile outside ProfileProvider');
  return v;
}
