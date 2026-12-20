/**
 * The device label of a native-app session (`sessions.user_agent`): „ParkShield App (iOS)“, „ParkShield App
 * (Android)“, or „ParkShield App“ when the app did not say. The new-device notice compares it (US-05).
 */
export function appDevice(platform?: 'ios' | 'android'): string {
  return `ParkShield App${platform === 'ios' ? ' (iOS)' : platform === 'android' ? ' (Android)' : ''}`;
}
