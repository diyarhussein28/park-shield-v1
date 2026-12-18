import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { FunnelStep } from '@parkshield/shared/funnel';
import { API_URL, APP_VERSION } from './config';

/**
 * Anonymous sign-up steps (2026-12-18): each step is reported at most once per install, without the
 * session, a device id or anything else that could point to a person. The server keeps a daily count.
 * The list of sent steps stays on this phone only and survives a sign-out (it describes the install,
 * not an account).
 */
const KEY = 'ps.funnel';
const OPTS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

let sent: Promise<Set<string>> | null = null;
const inFlight = new Set<string>();

function load(): Promise<Set<string>> {
  sent ??= SecureStore.getItemAsync(KEY, OPTS)
    .catch(() => null)
    .then((raw) => {
      try {
        return new Set(raw ? (JSON.parse(raw) as string[]) : []);
      } catch {
        return new Set<string>();
      }
    });
  return sent;
}

async function send(step: FunnelStep): Promise<void> {
  const done = await load();
  if (done.has(step) || inFlight.has(step)) return;
  inFlight.add(step);
  try {
    const res = await fetch(`${API_URL}/v1/app/funnel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        step,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        appVersion: APP_VERSION,
      }),
    });
    // Only a stored count marks the step as sent; a failure is tried again on the next call.
    if (res.ok) {
      done.add(step);
      await SecureStore.setItemAsync(KEY, JSON.stringify([...done]), OPTS).catch(() => undefined);
    }
  } catch {
    // offline: the next call retries
  } finally {
    inFlight.delete(step);
  }
}

/** Fire and forget: never throws, never blocks the screen. */
export function track(step: FunnelStep): void {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  void send(step).catch(() => undefined);
}

/** Tests only: forget what this run has loaded. */
export function resetFunnelForTests(): void {
  sent = null;
  inFlight.clear();
}
