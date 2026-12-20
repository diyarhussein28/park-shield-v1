import * as SecureStore from 'expo-secure-store';

const KEY = 'ps.session';
const KIND_KEY = 'ps.sessionKind';
const DEVICE_KEY = 'ps.fcmToken';

/**
 * The session token lives only in the iOS Keychain / Android Keystore (expo-secure-store), never in
 * plain storage. THIS_DEVICE_ONLY: it is not part of a backup and never moves to another phone.
 */
const OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

/**
 * Pay first (plan 2026-12-20): `provisional` = an account without an e-mail that bought (or is about to
 * buy) in the store and still has to verify an address on „Konto sichern“; the API answers it only on an
 * allowlist (403 `account_not_secured` elsewhere). Every other session is `full`.
 */
export type SessionKind = 'full' | 'provisional';

let cached: string | null | undefined;
let cachedKind: SessionKind | undefined;

export async function getSession(): Promise<string | null> {
  if (cached !== undefined) return cached;
  cached = await SecureStore.getItemAsync(KEY, OPTS);
  return cached;
}

/**
 * The kind of the saved session, null without one. A session saved by an app before 1.7.0 has no kind
 * and is a full one (only `provisional` written by this app means provisional).
 */
export async function getSessionKind(): Promise<SessionKind | null> {
  if (!(await getSession())) return null;
  if (cachedKind === undefined) {
    const saved = await SecureStore.getItemAsync(KIND_KEY, OPTS).catch(() => null);
    cachedKind = saved === 'provisional' ? 'provisional' : 'full';
  }
  return cachedKind;
}

/**
 * Notes the kind of the saved session (after „Konto sichern“ the same token is a full one). A failed
 * Keychain write never throws: the server has already decided, this run keeps the kind in memory, and
 * the next start follows the server's word (`GET /v1/me` says `provisional`, AuthProvider).
 */
export async function setSessionKind(kind: SessionKind): Promise<void> {
  cachedKind = kind;
  await SecureStore.setItemAsync(KIND_KEY, kind, OPTS).catch(() => undefined);
}

/**
 * Saves a session. In memory at once, before any Keychain write (plan decision 9): „Konto sichern“ for
 * an existing account swaps the token while other answers may still arrive, and an answer for the
 * replaced token must no longer count as the current session's. On disk the kind is written first: an
 * app killed between the two writes keeps at worst the old token under the new kind, and the server's
 * answer for that token decides (a revoked one is a 401).
 */
export async function setSession(token: string, kind: SessionKind = 'full'): Promise<void> {
  cached = token;
  cachedKind = kind;
  await setSessionKind(kind);
  await SecureStore.setItemAsync(KEY, token, OPTS);
}

export async function clearSession(): Promise<void> {
  cached = null;
  cachedKind = undefined;
  await SecureStore.deleteItemAsync(KEY, OPTS);
  await SecureStore.deleteItemAsync(KIND_KEY, OPTS);
}

/** The FCM token registered for this install (needed to unregister on sign-out). */
export const getDeviceToken = () => SecureStore.getItemAsync(DEVICE_KEY, OPTS);
export const setDeviceToken = (t: string) => SecureStore.setItemAsync(DEVICE_KEY, t, OPTS);
export const clearDeviceToken = () => SecureStore.deleteItemAsync(DEVICE_KEY, OPTS);
