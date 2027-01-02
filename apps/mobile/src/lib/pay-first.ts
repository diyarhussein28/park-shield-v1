import { useEffect, useState } from 'react';
import { api } from './api';
import { API_URL } from './config';
import { syncStorePurchases } from './purchases';

/**
 * Pay first, e-mail right after (plan 2026-12-20): with the kill switch `signup.pay_first` on and store
 * billing in this build, a person without an account buys from the paywall and verifies an e-mail on
 * „Konto sichern“ afterwards. Otherwise the app keeps today's order (e-mail first).
 */
export interface SignupMode {
  payFirst: boolean;
  /** Store coupons (`promo.store_enabled`): the paywall has no session yet to read `/v1/app/config`. */
  couponsEnabled: boolean;
  /** The monthly plan is sold (`plans.monthly_enabled`); false from an older server. */
  monthlyEnabled: boolean;
  /** The stores' free trial may be named (`trial.enabled`); false from an older server. */
  trialEnabled: boolean;
}

const OFF: SignupMode = {
  payFirst: false,
  couponsEnabled: false,
  monthlyEnabled: false,
  trialEnabled: false,
};

/** How long the signup mode may take; a slower answer counts as a failure (e-mail first). */
export const SIGNUP_MODE_TIMEOUT_MS = 4_000;

async function request(signal: AbortSignal): Promise<SignupMode | null> {
  try {
    const res = await fetch(`${API_URL}/v1/app/signup-mode`, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal,
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as Partial<SignupMode> | null;
    if (!body) return null;
    return {
      payFirst: body.payFirst === true,
      couponsEnabled: body.couponsEnabled === true,
      monthlyEnabled: body.monthlyEnabled === true,
      trialEnabled: body.trialEnabled === true,
    };
  } catch {
    return null;
  }
}

/**
 * `GET /v1/app/signup-mode`, public and without the session; null on any failure (an older server's
 * 404, no network, no JSON, no answer within SIGNUP_MODE_TIMEOUT_MS: the request is aborted). Called
 * with `fetch` itself, not `api()`: the read-only demo must not answer it, and no session is ever sent.
 */
async function read(): Promise<SignupMode | null> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      abort.abort();
      resolve(null);
    }, SIGNUP_MODE_TIMEOUT_MS);
  });
  try {
    return await Promise.race([request(abort.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** The signup mode from the API; every failure means e-mail first (both false). */
export async function fetchSignupMode(): Promise<SignupMode> {
  return (await read()) ?? OFF;
}

/** The answer of this app run; a failed (or timed-out) read is not kept, so the next screen asks again. */
let known: SignupMode | undefined;
let inFlight: Promise<SignupMode> | null = null;

function load(): Promise<SignupMode> {
  inFlight ??= read()
    .then((m) => {
      if (m) known = m;
      return m ?? OFF;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

/** The signup mode of this run: the answer already known, else one request shared by every caller. */
export function loadSignupMode(): Promise<SignupMode> {
  return known ? Promise.resolve(known) : load();
}

/**
 * The server refused a new provisional account with `pay_first_off`: the switch was turned off since
 * the mode was read. Screens mounted from now on follow the e-mail-first order.
 */
export function notePayFirstOff(): void {
  known = { ...(known ?? OFF), payFirst: false };
}

/**
 * The signup mode, undefined until the API answered (e-mail first on any failure). `enabled: false`
 * makes no request (and leaves it undefined): ask only where it can matter, i.e. store billing in this
 * build and no full session; a full session or a Stripe-only build never needs it.
 */
export function useSignupMode({ enabled = true }: { enabled?: boolean } = {}):
  SignupMode | undefined {
  const [mode, setMode] = useState<SignupMode | undefined>(known);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    // Also when another screen got the answer since this one first rendered: it is taken from there.
    void loadSignupMode().then((m) => {
      if (live) setMode(m);
    });
    return () => {
      live = false;
    };
  }, [enabled]);
  return mode;
}

/** Pay first runs only with the switch on and store billing in this build (`isStoreBillingAvailable()`). */
export const payFirstActive = (
  mode: Pick<SignupMode, 'payFirst'> | undefined,
  store: boolean,
): boolean => mode?.payFirst === true && store;

/** Tests: forget the answer of this run. */
export function resetSignupModeForTests(): void {
  known = undefined;
  inFlight = null;
}

/**
 * „Konto sichern“ joined an existing account (E3) but its answer was lost, and the provisional session
 * is revoked: the person signs in with this address, and the purchase follows (restoreAfterSignIn).
 * Memory only, never stored (no address on the device). The gate sends a signed-out person to
 * `/anmelden` with it, on every run (also stale ones while a navigation is still queued), and
 * `/anmelden` fills the address in. Cleared by a sign-in, a sign-out, or leaving the sign-in on purpose.
 */
let signInIntent: string | null = null;
export const setSignInIntent = (email: string): void => {
  signInIntent = email.trim() || null;
};
export const peekSignInIntent = (): string | null => signInIntent;
/**
 * Ends every pay-first hold on the sign-in: this address intent and the owned-elsewhere hold below
 * (both mean „sign in as the account that owns the purchase“). Called by a sign-in, a sign-out, and
 * leaving the sign-in on purpose.
 */
export const clearSignInIntent = (): void => {
  signInIntent = null;
  ownedElsewhere = null;
};

/**
 * „Konto sichern“ learned that the store purchase belongs to another, verified account
 * (`owned_elsewhere`): this provisional account holds no contract, so the gate would send it to the
 * paywall. `banner`: the screen shows that with „Anmelden“, and the gate keeps the person there;
 * `signIn`: „Anmelden“ was tapped, and the gate keeps the person on the sign-in (one target on every
 * run, also a stale one while the navigation is still queued). Counts only for a provisional session.
 * Memory only; cleared with the sign-in intent (clearSignInIntent).
 */
export type OwnedElsewhereStep = 'banner' | 'signIn';
let ownedElsewhere: OwnedElsewhereStep | null = null;
export const setOwnedElsewhere = (step: OwnedElsewhereStep): void => {
  ownedElsewhere = step;
};
export const peekOwnedElsewhere = (): OwnedElsewhereStep | null => ownedElsewhere;
/** The provisional session it belonged to is gone (a 401): a later one must not inherit the hold. */
export const clearOwnedElsewhere = (): void => {
  ownedElsewhere = null;
};

/** One transfer try per app run (`secure: 'move_purchase'`). */
let moveTried = false;

/**
 * `secure: 'move_purchase'`: „Konto sichern“ joined this account (E3), but the store purchase still sits
 * on the merged provisional account. Once per app run, the store re-sends it under this account's id
 * without the Apple Account prompt (`syncPurchases`, plan decision 11), the server re-owns it, and the
 * profile is read again (the Start banner goes once it is done). Every error is ignored: the banner
 * stays and the next start tries again.
 */
export async function retryMovePurchase(reload: () => Promise<void>): Promise<void> {
  if (moveTried) return;
  moveTried = true;
  const id = await api<{ id?: string }>('/v1/me')
    .then((me) => me.id)
    .catch(() => undefined);
  if (id) await syncStorePurchases(id).catch(() => undefined);
  await api('/v1/billing/store/sync', { body: {} }).catch(() => undefined);
  await reload().catch(() => undefined);
}

/** Tests: a new app run for the pay-first state kept in memory. */
export function resetPayFirstForTests(): void {
  clearSignInIntent();
  moveTried = false;
}
