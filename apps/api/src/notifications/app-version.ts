/**
 * Our own alert sound (design 2026-12-15 §B) is bundled from app 1.4.0 on. Older builds have no file and,
 * on Android, no channel `alerts_v2` (a push to a missing channel lands in Android's fallback channel), so
 * the dispatcher asks for the sound only where the device reported a new enough `app_version`.
 */
export const ALERT_SOUND_MIN_VERSION = '1.4.0';
/**
 * The short chime (owner request 2026-12-19: hard to miss, about one second) is bundled from app 1.6.0 on,
 * on Android with its own channel `alerts_v3`.
 */
export const ALARM_SOUND_MIN_VERSION = '1.6.0';

/** Longer than any real app version: the device sends `app_version`, so it is capped before parsing. */
const MAX_VERSION_LENGTH = 32;

/** Only digits, at least one (no regex: the value comes from the device, Semgrep regex_dos, CI 2026-12-15). */
const isNumberPart = (part: string): boolean =>
  part.length > 0 && [...part].every((ch) => ch >= '0' && ch <= '9');

/** `v >= min`, numerically per part („1.10.0“ > „1.4.0“, „1.4“ = „1.4.0“); null or no version → false. */
export function appVersionAtLeast(v: string | null | undefined, min: string): boolean {
  if (!v || v.length > MAX_VERSION_LENGTH) return false;
  const parts = v.split('.');
  if (!parts.every(isNumberPart)) return false;
  const a = parts.map(Number);
  const b = min.split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return true;
}

/** The sound of an alert push to this device: ours, except for „Ich warte“ (never escalated). */
export function alertSoundFor(
  appVersion: string | null | undefined,
  alertType: string | null | undefined,
): 'alarm' | 'alert' | undefined {
  if (alertType === 'waiting') return undefined;
  if (appVersionAtLeast(appVersion, ALARM_SOUND_MIN_VERSION)) return 'alarm';
  return appVersionAtLeast(appVersion, ALERT_SOUND_MIN_VERSION) ? 'alert' : undefined;
}
