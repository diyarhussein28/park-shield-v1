import * as ExpoLinking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { getFlag } from './prefs';
import { getSessionKind } from './session';

/**
 * The animated intro (redesign 2027, spec §4.5): only a plain cold start shows it, once per app
 * process. Never in front of an alert: a start from a notification, from any link (alert, sign-in,
 * Stripe's return, a scanner link …) or with the app lock on skips it, so the alert opens as fast as
 * before. Never in front of „Konto sichern“ either (pay first): a provisional session skips it.
 */

/** The intro's length: its last step (the fade-out) ends here and `onDone` is called. */
export const INTRO_MS = 2500;
/** Hard limit: `onDone` is never called later than this after the intro appears. */
export const INTRO_MAX_MS = 2600;
/** How long the start may wait for the facts below; still unknown then → no intro, straight to the app. */
export const INTRO_FACTS_TIMEOUT_MS = 300;
/** Android's initial URL can hang (expo-router waits 150 ms for it too, then opens the start screen). */
const URL_TIMEOUT_MS = 150;

export interface IntroFacts {
  /** The first start of the root layout in this app process (not a return from the background). */
  coldStart: boolean;
  /** A tap on a notification (or one of its actions) started the app. */
  openedFromNotification: boolean;
  /** The link that started the app, or null. */
  initialUrl: string | null;
  /** The owner switched the app lock on (Face ID / fingerprint). */
  lockEnabled: boolean;
  /**
   * Pay first (plan 2026-12-20): the saved session is a provisional one. It either still owes the
   * e-mail for a purchase (the gate opens „Konto sichern“ at once, and nothing may cover it) or has
   * bought nothing yet; the server's word is not known this early, so both skip the intro.
   */
  provisional: boolean;
}

export function shouldShowIntro(s: IntroFacts): boolean {
  return (
    s.coldStart &&
    !s.openedFromNotification &&
    s.initialUrl === null &&
    !s.lockEnabled &&
    !s.provisional
  );
}

/**
 * The link the app was started with, as a deep link, or null. Expo Go starts every project with its own
 * `exp://host:port` URL: only a path after `/--/` is a link there (a store build never sees `exp://`).
 */
export function deepLinkOf(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^exps?:\/\//i.test(url) && !url.includes('/--/')) return null;
  return url;
}

/** expo-linking's launch URL, read synchronously (what expo-router reads on iOS). */
function linkingUrlNow(): string | null {
  try {
    return ExpoLinking.getLinkingURL() ?? null;
  } catch {
    return null;
  }
}

/** The URL the app was started with: expo-linking's, else React Native's (what expo-router reads on Android). */
async function launchUrl(): Promise<string | null> {
  const now = linkingUrlNow();
  if (now) return deepLinkOf(now);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const later = await Promise.race([
    Linking.getInitialURL(),
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), URL_TIMEOUT_MS);
    }),
  ]).finally(() => clearTimeout(timer));
  return deepLinkOf(later);
}

/** Reads the start facts (a rejection means: unknown, so no intro). */
export async function readIntroFacts(): Promise<Omit<IntroFacts, 'coldStart'>> {
  const [response, initialUrl, lockEnabled, kind] = await Promise.all([
    Notifications.getLastNotificationResponseAsync(),
    launchUrl(),
    getFlag('lockEnabled'),
    getSessionKind(),
  ]);
  return {
    openedFromNotification: response != null,
    initialUrl,
    lockEnabled,
    provisional: kind === 'provisional',
  };
}

/** Set once the root layout started in this JS process: later mounts are no cold start. */
let claimed = false;

/** Tests only: behave like a new app process. */
export function forgetIntro(): void {
  claimed = false;
}

/**
 * `pending` while the start facts are read (the navy cover shows), then `show` or `off`; `done` ends
 * the intro. A notification tap, an incoming link or the app going to the background ends it at once.
 */
export type IntroPhase = 'pending' | 'show' | 'off';

export function useIntroPhase(): { phase: IntroPhase; done: () => void } {
  // The first root layout of this process, in the foreground: an app that iOS woke in the background
  // (a silent push) is no start the owner sees, and its intro must not wait there for the foreground.
  const [coldStart] = useState(() => !claimed && AppState.currentState !== 'background');
  const [phase, setPhase] = useState<IntroPhase>(coldStart ? 'pending' : 'off');

  useEffect(() => {
    claimed = true;
    if (!coldStart) return;
    let live = true;
    const settle = (next: 'show' | 'off') => {
      if (live) setPhase((p) => (p === 'pending' ? next : p));
    };
    const timer = setTimeout(() => settle('off'), INTRO_FACTS_TIMEOUT_MS);
    readIntroFacts().then(
      (facts) => settle(shouldShowIntro({ coldStart, ...facts }) ? 'show' : 'off'),
      () => settle('off'),
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [coldStart]);

  const active = phase !== 'off';
  useEffect(() => {
    if (!active) return;
    const off = () => setPhase('off');
    const subs = [
      Notifications.addNotificationResponseReceivedListener(off),
      Linking.addEventListener('url', off),
      AppState.addEventListener('change', (state) => {
        if (state === 'background') off();
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [active]);

  const done = useCallback(() => setPhase('off'), []);
  return { phase, done };
}
