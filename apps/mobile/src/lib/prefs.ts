import * as SecureStore from 'expo-secure-store';

/**
 * Small per-device flags (not secrets, but the Keychain/Keystore is the one storage the app already
 * has; THIS_DEVICE_ONLY like the session, so a new phone starts fresh).
 */
const OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

/**
 * Pay first (plan 2026-12-20): `mustSecure` = a store purchase on this phone still waits for „Konto
 * sichern“ (set before the server synced; counts only for a provisional session, decision 7);
 * `restoreAfterSignIn` = the purchase belongs to an existing account: after its sign-in the store
 * purchases are restored once.
 */
export type Flag =
  | 'onboarded'
  | 'lockEnabled'
  | 'setupDismissed'
  | 'pushAsked'
  | 'mustSecure'
  | 'restoreAfterSignIn';
const KEY: Record<Flag, string> = {
  onboarded: 'ps.onboarded',
  lockEnabled: 'ps.lock',
  setupDismissed: 'ps.setupDismissed',
  pushAsked: 'ps.pushAsked',
  mustSecure: 'ps.mustSecure',
  restoreAfterSignIn: 'ps.restoreAfterSignIn',
};

const cache = new Map<Flag, boolean>();

export async function getFlag(flag: Flag): Promise<boolean> {
  const hit = cache.get(flag);
  if (hit !== undefined) return hit;
  const v = (await SecureStore.getItemAsync(KEY[flag], OPTS).catch(() => null)) === '1';
  cache.set(flag, v);
  return v;
}

/** The value set or read in this run, if any (no Keychain read): for synchronous routing decisions. */
export const peekFlag = (flag: Flag): boolean | undefined => cache.get(flag);

export async function setFlag(flag: Flag, on: boolean): Promise<void> {
  cache.set(flag, on);
  if (on) await SecureStore.setItemAsync(KEY[flag], '1', OPTS).catch(() => undefined);
  else await SecureStore.deleteItemAsync(KEY[flag], OPTS).catch(() => undefined);
}

/** Small per-device values (dates, choices) next to the flags: same storage, same reset on sign-out. */
export type ValueKey = 'subscribeReminders' | 'subscribeRemindersStartedAt' | 'paywallShownAt';
const VALUE_KEY: Record<ValueKey, string> = {
  subscribeReminders: 'ps.subscribeReminders',
  subscribeRemindersStartedAt: 'ps.subscribeRemindersStartedAt',
  paywallShownAt: 'ps.paywallShownAt',
};

export async function getValue(key: ValueKey): Promise<string | null> {
  return SecureStore.getItemAsync(VALUE_KEY[key], OPTS).catch(() => null);
}

export async function setValue(key: ValueKey, v: string | null): Promise<void> {
  if (v === null) await SecureStore.deleteItemAsync(VALUE_KEY[key], OPTS).catch(() => undefined);
  else await SecureStore.setItemAsync(VALUE_KEY[key], v, OPTS).catch(() => undefined);
}

/**
 * Sign-out: the next person on this phone starts from the first onboarding slide, without the previous
 * account's choices. Only the language (a non-personal device setting) survives.
 */
export async function clearAccountFlags(): Promise<void> {
  await Promise.all(
    (
      [
        'onboarded',
        'lockEnabled',
        'setupDismissed',
        'pushAsked',
        'mustSecure',
        'restoreAfterSignIn',
      ] as const
    ).map((f) => setFlag(f, false)),
  );
  await Promise.all(
    (['subscribeReminders', 'subscribeRemindersStartedAt', 'paywallShownAt'] as const).map((k) =>
      setValue(k, null),
    ),
  );
}
