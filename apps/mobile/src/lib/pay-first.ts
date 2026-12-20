import { useEffect, useState } from 'react';
import { API_URL } from './config';

/**
 * Pay first, e-mail right after (plan 2026-12-20): with the kill switch `signup.pay_first` on and store
 * billing in this build, a person without an account buys from the paywall and verifies an e-mail on
 * „Konto sichern“ afterwards. Otherwise the app keeps today's order (e-mail first).
 */
export interface SignupMode {
  payFirst: boolean;
  /** Store coupons (`promo.store_enabled`): the paywall has no session yet to read `/v1/app/config`. */
  couponsEnabled: boolean;
}

const OFF: SignupMode = { payFirst: false, couponsEnabled: false };

/**
 * `GET /v1/app/signup-mode`, public and without the session; null on any failure (an older server's
 * 404, no network, no JSON). Called with `fetch` itself, not `api()`: the read-only demo must not answer
 * it, and no session is ever sent.
 */
async function read(): Promise<SignupMode | null> {
  try {
    const res = await fetch(`${API_URL}/v1/app/signup-mode`, {
      method: 'GET',
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return null;
    const body = (await res.json().catch(() => null)) as Partial<SignupMode> | null;
    if (!body) return null;
    return { payFirst: body.payFirst === true, couponsEnabled: body.couponsEnabled === true };
  } catch {
    return null;
  }
}

/** The signup mode from the API; every failure means e-mail first (both false). */
export async function fetchSignupMode(): Promise<SignupMode> {
  return (await read()) ?? OFF;
}

/** The answer of this app run; a failed read is not kept, so the next screen asks again. */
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

/** The signup mode, undefined until the API answered (e-mail first on any failure). */
export function useSignupMode(): SignupMode | undefined {
  const [mode, setMode] = useState<SignupMode | undefined>(known);
  useEffect(() => {
    if (known) return;
    let live = true;
    void load().then((m) => {
      if (live) setMode(m);
    });
    return () => {
      live = false;
    };
  }, []);
  return mode;
}

/** Pay first runs only with the switch on and store billing in this build (`isStoreBillingAvailable()`). */
export const payFirstActive = (mode: SignupMode | undefined, store: boolean): boolean =>
  mode?.payFirst === true && store;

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
export const clearSignInIntent = (): void => {
  signInIntent = null;
};
