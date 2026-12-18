import * as Notifications from 'expo-notifications';
import type { Href } from 'expo-router';
import { Platform } from 'react-native';
import { ALERT_SOUND_CHANNEL } from './config';
import { t } from './i18n';
import { permission } from './push';

/**
 * The demo (owner request 2026-12-18): fixed local data, no account, no API call, no real code. Only the
 * demo notification is real: a local notification on this phone, so people feel how an alert arrives.
 */
export const DEMO_PUSH_KIND = 'demo';
export const DEMO_PROBLEMS = ['blocking', 'lights', 'window'] as const;
export type DemoProblem = (typeof DEMO_PROBLEMS)[number];

export const isDemoPush = (data: Record<string, unknown> | null | undefined): boolean =>
  data?.kind === DEMO_PUSH_KIND;

/**
 * Shows the demo notification at once. Asks for the permission directly when it was never asked (not
 * `requestPermission()`: that one registers the device and reports a refusal to the server). Answers
 * whether a system notification was shown; without one the demo shows it inside the app.
 */
export async function fireDemoAlert(): Promise<boolean> {
  let p = await permission().catch(() => 'denied' as const);
  if (p === 'undetermined') {
    const r = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    }).catch(() => null);
    p = r?.granted ? 'granted' : 'denied';
  }
  if (p !== 'granted') return false;
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'ParkShield', body: t('demoPushBody'), data: { kind: DEMO_PUSH_KIND } },
      trigger: Platform.OS === 'android' ? { channelId: ALERT_SOUND_CHANNEL } : null,
    });
    return true;
  } catch {
    return false;
  }
}

/** After the demo: the paywall for a signed-in account, the sign-up otherwise. */
export const demoExit = (signedIn: boolean | undefined): Href =>
  signedIn ? { pathname: '/tarif', params: { flow: 'signup' } } : '/registrieren';

/** „Tour überspringen“ ends the tour for the rest of this demo run (all demo screens). */
let tourOn = true;
export const demoTour = {
  on: () => tourOn,
  skip: () => {
    tourOn = false;
  },
  restart: () => {
    tourOn = true;
  },
};
