import Constants from 'expo-constants';
import { TurboModuleRegistry } from 'react-native';

/** API origin (the website; /v1 and /v1/socket.io are routed to the API there). */
export const API_URL: string = String(
  (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl ??
    'https://park-shield.de',
).replace(/\/$/, '');

/** Any server but the live one (test server, local): only there may a screen show a note for testers. */
export const IS_TEST_SERVER = API_URL !== 'https://park-shield.de';

/**
 * Whether this build includes Firebase (push). Without it the app works, but gets no push. Expo Go
 * (`storeClient`) never has the native Firebase modules, even when the config files are present
 * locally: loading them there throws „Native module NativeRNFBTurboApp is not registered“.
 * Decided by the binary alone, not by `extra.firebase`: under EAS Update `Constants.expoConfig` is
 * the config of the machine that published the update, which has no Firebase files (they live in
 * EAS), so the flag would switch push off in every updated store build.
 */
export const HAS_FIREBASE = Constants.executionEnvironment !== 'storeClient' && nativeFirebase();

/** The native React Native Firebase module is in this binary (it is not in Expo Go). */
function nativeFirebase(): boolean {
  try {
    return TurboModuleRegistry.get('NativeRNFBTurboApp') != null;
  } catch {
    return false;
  }
}

/**
 * The public website (help centre, FAQ, privacy policy). Always the live domain, also in test builds:
 * the test server's website sits behind basic auth, the help pages are the same.
 */
export const WEBSITE_URL = 'https://park-shield.de';

export const APP_VERSION = Constants.expoConfig?.version ?? '1.0.0';

/** iOS notification category / Android click action carrying the „Ich komme" action (API side too). */
export const ALERT_CATEGORY = 'PS_ALERT';
export const ACK_ACTION = 'PS_ACK';
export const ALERT_CHANNEL = 'alerts';
/** Subscribe reminders (design 2026-12-15 §A4): default sound, default importance, never the alert sound. */
export const REMINDER_CHANNEL = 'reminders';
/**
 * Our own alert sound (design 2026-12-15 §B): Android sets a sound per channel and never changes it later,
 * so the sound has its own channel. The API sends real alerts there (app 1.4.0 and newer); `alerts` stays
 * for older builds and for pushes that are no alert. The file is bundled by the expo-notifications plugin.
 */
export const ALERT_SOUND_CHANNEL = 'alerts_v2';
export const ALERT_SOUND = 'ps_alert.wav';
/**
 * The short chime (owner request 2026-12-19, about one second, hard to miss): bundled from 1.6.0 on, with its
 * own Android channel because a channel never changes its sound. The API sends alerts there for 1.6.0+.
 */
export const ALARM_SOUND_CHANNEL = 'alerts_v3';
export const ALARM_SOUND = 'ps_alarm.wav';
export const ALARM_SOUND_MIN_VERSION = '1.6.0';

/** „Bin gleich zurück“ ends in 1 min: category with „+5 Min“ and „Beenden“ (API: APP_BRB_CATEGORY). */
export const BRB_CATEGORY = 'PS_BRB';
export const BRB_EXTEND_ACTION = 'PS_BRB_EXTEND';
export const BRB_END_ACTION = 'PS_BRB_END';
