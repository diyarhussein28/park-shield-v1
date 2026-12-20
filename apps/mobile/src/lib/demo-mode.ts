import * as Notifications from 'expo-notifications';
import type { Href } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { API_URL, APP_VERSION } from './config';
import { track } from './funnel';
import { lang } from './i18n';
import { setFlag } from './prefs';
import { demoPushToken } from './push';

/**
 * The read-only demo (owner decision 2026-12-18, design docs/superpowers/specs/2026-12-18-real-demo-
 * design.md): the visitor sees the real app with the same demo car and sticker as everyone, nothing can
 * be changed, and „Aufkleber testen“ opens the real scanner page. The demo itself lives in memory (an
 * app restart leaves it); only the demo session id is kept on the phone for one hour, so a push that
 * starts the app again still opens the demo alert.
 *
 * The coach shows one short card at a time: what to do next, closed with „Verstanden“.
 */
export type CoachStep = 'welcome' | 'try' | 'push' | 'unavailable' | 'reply' | 'done' | null;

export interface DemoState {
  active: boolean;
  sessionId: string | null;
  expiresAt: number | null;
  /** The real scanner page of this session (`/s/DEMO#d=…`). */
  scanUrl: string | null;
  coach: CoachStep;
}

const STORE_KEY = 'ps.demo';
let state: DemoState = {
  active: false,
  sessionId: null,
  expiresAt: null,
  scanUrl: null,
  coach: null,
};
let replyShown = false;
const listeners = new Set<() => void>();

const set = (next: Partial<DemoState>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};

export const demoState = (): DemoState => state;
export const demoActive = (): boolean => state.active;

export function subscribeDemo(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useDemo(): DemoState {
  return useSyncExternalStore(subscribeDemo, demoState, demoState);
}

/** „Demo ansehen“: the real app with the demo data, the first coach card. */
export function startDemo(): void {
  replyShown = false;
  set({ active: true, coach: 'welcome' });
  track('demo_open');
}

/** Leaves the demo (in memory); the stored session is dropped too. */
export function endDemo(): void {
  replyShown = false;
  set({ active: false, sessionId: null, expiresAt: null, scanUrl: null, coach: null });
  void SecureStore.deleteItemAsync(STORE_KEY).catch(() => undefined);
}

export function setCoach(coach: CoachStep): void {
  set({ coach });
}

/** „Verstanden“ on the last slide closes the card (the welcome deck already holds the try slides). */
export function coachNext(): void {
  set({ coach: null });
}

/** The demo alert opened: once, the card that explains the reply buttons. */
export function coachOnAlert(): void {
  if (replyShown || state.coach === 'done') return;
  replyShown = true;
  set({ coach: 'reply' });
}

/** After a reply: the last card („Jetzt schützen“ / „Weiter umsehen“). */
export function coachDone(): void {
  set({ coach: 'done' });
  track('demo_done');
}

interface Router {
  push: (href: Href) => void;
  replace: (href: Href) => void;
  /** expo-router: whether the stack holds screens above its first one, and popping them all. */
  canDismiss?: () => boolean;
  dismissAll?: () => void;
}

/**
 * Every way out of the demo first takes the demo's own screens off the stack (vehicle, sticker, alert):
 * left under the next screen, they loaded the demo car from the real API after the sign-in and showed
 * „Etwas ist schiefgelaufen“ (owner's recording 2026-12-20). Then the caller goes to its target.
 */
export function clearDemoStack(router: Router): void {
  if (router.canDismiss?.()) router.dismissAll?.();
}

/**
 * Where „Demo beenden“ is going, while its navigation lands. Ending the demo re-runs the root gate at
 * once, still on the demo's screen (the replace has not landed yet), and without a session the gate
 * sent the person to the sign-in („Willkommen zurück“) instead of the sign-up (owner test 2026-12-20).
 */
let exiting: { to: string; at: number } | null = null;
const EXIT_WAIT_MS = 2000;

/**
 * For the root gate: true while the demo's own exit navigation has not reached its screen (then the
 * gate waits); false once it has (and from then on), or after two seconds whatever happened.
 */
export function demoExitPending(first: string): boolean {
  if (!exiting) return false;
  if (first === exiting.to || Date.now() - exiting.at > EXIT_WAIT_MS) {
    exiting = null;
    return false;
  }
  return true;
}

/**
 * „Demo beenden“ / „Jetzt schützen“: the sign-up, or the paywall for an account without a plan, with
 * nothing of the demo left beneath it (the whole stack is cleared first).
 */
export function leaveDemo(router: Router, account: boolean): void {
  void setFlag('onboarded', true);
  exiting = { to: account ? 'tarif' : 'registrieren', at: Date.now() };
  clearDemoStack(router);
  router.replace(account ? { pathname: '/tarif', params: { flow: 'signup' } } : '/registrieren');
  endDemo();
}

interface Stored {
  sessionId: string;
  expiresAt: number;
  scanUrl: string | null;
}

async function stored(): Promise<Stored | null> {
  try {
    const raw = await SecureStore.getItemAsync(STORE_KEY);
    const s = raw ? (JSON.parse(raw) as Partial<Stored>) : null;
    if (!s?.sessionId || !s.expiresAt || s.expiresAt <= Date.now()) return null;
    return { sessionId: s.sessionId, expiresAt: s.expiresAt, scanUrl: s.scanUrl ?? null };
  } catch {
    return null;
  }
}

export class DemoError extends Error {
  constructor(public readonly code: 'demo_push_denied' | 'demo_push_unavailable' | 'demo_failed') {
    super(code);
  }
}

/**
 * The session for „Aufkleber testen“: notifications allowed (the test alert arrives as a real push),
 * the phone's push token handed to the API for one hour. Kept in memory and, for a cold start from the
 * push, in SecureStore.
 */
export async function ensureDemoSession(): Promise<{ scanUrl: string; expiresAt: string }> {
  // One session per demo (review 2026-12-18): a second tap opens the same page, so a browser tab that is
  // still open keeps working and the alerts list keeps its alerts.
  const current = state.sessionId && state.scanUrl ? state : await stored();
  if (current?.sessionId && current.scanUrl && (current.expiresAt ?? 0) - Date.now() > 120_000) {
    set({ sessionId: current.sessionId, expiresAt: current.expiresAt, scanUrl: current.scanUrl });
    return { scanUrl: current.scanUrl, expiresAt: new Date(current.expiresAt!).toISOString() };
  }
  const p = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowSound: true, allowBadge: false },
  });
  if (!p.granted) {
    set({ coach: 'push' });
    throw new DemoError('demo_push_denied');
  }
  const pushToken = await demoPushToken();
  if (!pushToken) {
    set({ coach: 'unavailable' });
    throw new DemoError('demo_push_unavailable');
  }
  const res = await fetch(`${API_URL}/v1/app/demo/session`, {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({
      pushToken,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      appVersion: APP_VERSION,
      lang: lang(),
    }),
  });
  if (!res.ok) throw new DemoError('demo_failed');
  const r = (await res.json()) as { sessionId: string; scanUrl: string; expiresAt: string };
  const expiresAt = new Date(r.expiresAt).getTime();
  set({ sessionId: r.sessionId, expiresAt, scanUrl: r.scanUrl });
  await SecureStore.setItemAsync(
    STORE_KEY,
    JSON.stringify({ sessionId: r.sessionId, expiresAt, scanUrl: r.scanUrl }),
  ).catch(() => undefined);
  return { scanUrl: r.scanUrl, expiresAt: r.expiresAt };
}

/**
 * A tap on the demo push (also when it started the app): back into the demo with the stored session,
 * then the real alert screen of the demo alert. False when it is no demo push or the hour is over.
 */
export async function openDemoPush(
  data: Record<string, unknown> | null | undefined,
  router: Router,
): Promise<boolean> {
  const id = data?.kind === 'demo' ? data.demoAlertId : null;
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return false;
  const s = state.sessionId && (state.expiresAt ?? 0) > Date.now() ? state : await stored();
  if (!s?.sessionId) return false;
  const cold = !state.active;
  if (cold) {
    replyShown = false;
    set({ active: true, coach: null });
  }
  set({ sessionId: s.sessionId, expiresAt: s.expiresAt, scanUrl: s.scanUrl });
  track('demo_alert');
  // From a cold start the tabs come first, so „Zurück“ stays in the demo (review 2026-12-18).
  if (cold) router.replace('/');
  router.push({ pathname: '/alerts/[id]', params: { id } });
  return true;
}

/** The kill switch `demo.enabled` (public); a network error counts as on, the session then says no. */
export async function fetchDemoEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/v1/app/demo/status`, {
      headers: { accept: 'application/json' },
    });
    if (!res.ok) return true;
    return ((await res.json()) as { enabled?: boolean }).enabled !== false;
  } catch {
    return true;
  }
}

/** Whether „Demo ansehen“ is offered (welcome slides, paywall). */
export function useDemoEnabled(): boolean {
  const [on, setOn] = useState(true);
  useEffect(() => {
    let live = true;
    void fetchDemoEnabled().then((v) => live && setOn(v));
    return () => {
      live = false;
    };
  }, []);
  return on;
}
