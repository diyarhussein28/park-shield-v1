import { File, Paths } from 'expo-file-system';
import { Platform, TurboModuleRegistry } from 'react-native';
import { HAS_FIREBASE } from './config';
import { track } from './funnel';

/**
 * Opt-in ad measurement on iOS (design 2026-12-19, docs/superpowers/specs/2026-12-19-ios-google-ads-design.md):
 * Google Analytics for Firebase starts with collection off and every consent denied (firebase.json). Only
 * „Zustimmen“ on the /messung screen switches it on, so Google Ads can count installs from its iOS campaign.
 * This module is the only place that talks to Firebase Analytics: no events, no user id, no user properties
 * (a test scans the app for them).
 */
export type AdChoice = 'granted' | 'denied';

/**
 * Logs one parameterless `ad_consent` event at „Zustimmen“. Off: switched on only if Firebase does not log
 * `first_open` when collection starts a few seconds after the first launch (plan Task 9).
 */
export const CONSENT_EVENT_FALLBACK = false;

/** TurboModule of @react-native-firebase/analytics; missing in Expo Go, on Android and in older builds. */
const NATIVE_MODULE = 'NativeRNFBTurboAnalytics';

function nativeAnalytics(): boolean {
  try {
    return TurboModuleRegistry.get(NATIVE_MODULE) != null;
  } catch {
    return false;
  }
}

/** This binary can measure: an iOS build with Firebase and the analytics module. */
export const HAS_ANALYTICS: boolean = Platform.OS === 'ios' && HAS_FIREBASE && nativeAnalytics();

/** Kept in the app's own storage, which iOS deletes with the app (unlike the Keychain). */
const FILE = 'ad-measurement.json';

let loaded = false;
let choice: AdChoice | undefined;

function read(): AdChoice | undefined {
  try {
    const f = new File(Paths.document, FILE);
    if (!f.exists) return undefined;
    const v = (JSON.parse(f.textSync()) as { choice?: unknown }).choice;
    return v === 'granted' || v === 'denied' ? v : undefined;
  } catch {
    return undefined;
  }
}

function write(c: AdChoice): void {
  try {
    const f = new File(Paths.document, FILE);
    if (!f.exists) f.create();
    f.writeSync(JSON.stringify({ choice: c }));
  } catch {
    // the choice still applies for this run
  }
}

/** The stored choice of this install, undefined when the user was never asked. */
export async function getAdChoice(): Promise<AdChoice | undefined> {
  if (!loaded) {
    choice = read();
    loaded = true;
  }
  return choice;
}

/** For synchronous routing: null until getAdChoice() has run once in this app start. */
export const peekAdChoice = (): AdChoice | undefined | null => (loaded ? choice : null);

type ConsentSettings = {
  analytics_storage: boolean;
  ad_storage: boolean;
  ad_user_data: boolean;
  ad_personalization: boolean;
};
/** The few calls this module makes (typed here, loaded lazily like messaging in push.ts). */
type AnalyticsApi = {
  getAnalytics: () => unknown;
  setConsent: (a: unknown, s: ConsentSettings) => Promise<void>;
  setAnalyticsCollectionEnabled: (a: unknown, on: boolean) => Promise<void>;
  resetAnalyticsData: (a: unknown) => Promise<void>;
  logEvent: (a: unknown, name: 'ad_consent') => Promise<void>;
};

const CONSENT = (on: boolean): ConsentSettings => ({
  analytics_storage: on,
  ad_storage: on,
  ad_user_data: on,
  ad_personalization: false,
});

/** Brings Firebase in line with the choice; `reset` also deletes the analytics data on the phone. */
async function apply(c: AdChoice, reset: boolean): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const m = require('@react-native-firebase/analytics') as AnalyticsApi;
  const analytics = m.getAnalytics();
  if (c === 'granted') {
    await m.setConsent(analytics, CONSENT(true));
    await m.setAnalyticsCollectionEnabled(analytics, true);
    if (CONSENT_EVENT_FALLBACK && reset) await m.logEvent(analytics, 'ad_consent');
  } else {
    await m.setAnalyticsCollectionEnabled(analytics, false);
    await m.setConsent(analytics, CONSENT(false));
    if (reset) await m.resetAnalyticsData(analytics);
  }
}

async function applyAndCount(c: AdChoice, change: boolean): Promise<void> {
  try {
    await apply(c, change);
  } catch {
    // Firebase keeps its last state; syncAdChoice() applies the stored choice again on the next start
  }
  try {
    track(c === 'granted' ? 'measure_yes' : 'measure_no');
  } catch {
    // the counter is best effort; the funnel sends a step once per install and retries later calls
  }
}

/** Stores the choice, applies it to Firebase and counts it anonymously. Never throws. */
export async function setAdChoice(c: AdChoice): Promise<void> {
  write(c);
  choice = c;
  loaded = true;
  if (!HAS_ANALYTICS) return;
  await applyAndCount(c, true);
}

/**
 * On every start (review 2026-12-19): applies the stored choice again, in case the app was closed or offline
 * between storing and applying it, and counts it again (the funnel sends a step only once per install).
 * Never resets or sends the fallback event a second time. Call after getAdChoice().
 */
export async function syncAdChoice(): Promise<void> {
  if (!HAS_ANALYTICS || !loaded || choice === undefined) return;
  await applyAndCount(choice, false);
}

/**
 * Ask on the first launch of a fresh iOS install only: never asked, nobody signed in and the welcome slides
 * not yet seen. People who already use the app are not asked (design §5.2).
 */
export function shouldAskAdMeasurement(s: {
  hasAnalytics: boolean;
  choice: AdChoice | undefined | null;
  signedIn: boolean;
  onboarded: boolean;
}): boolean {
  return s.hasAnalytics && s.choice === undefined && !s.signedIn && !s.onboarded;
}
