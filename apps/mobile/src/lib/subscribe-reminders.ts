import { PLAN_PRICE_CENTS } from '@parkshield/shared/plans';
import * as Notifications from 'expo-notifications';
import { REMINDER_CHANNEL } from './config';
import { lang, t } from './i18n';
import { euro } from './portal';
import { getValue, setValue } from './prefs';
import { permission, registerDevice } from './push';

/**
 * Subscribe reminders (design 2026-12-15, docs/superpowers/specs/2026-12-15-paywall-later-and-alert-sound-design.md
 * §A4): for accounts that never had a plan and said „Ja, erinnern“ after „Später“ on the paywall. One series
 * per device, ever: four local notifications after 1, 3, 7 and 14 days at 18:00, the default sound on their
 * own Android channel, never the alert sound. Nothing is stored on the server; the phone schedules them.
 */
export const REMINDER_DAYS = [1, 3, 7, 14] as const;
export const REMINDER_HOUR = 18;
export { REMINDER_CHANNEL };
const ID = (index: number) => `ps-subscribe-${index + 1}`;
const DAY_MS = 24 * 3600 * 1000;

export type ReminderChoice = 'on' | 'off' | null;

/** The four dates of a series started at `startedAt`: local 18:00 on day +1, +3, +7 and +14. */
export function reminderDates(startedAt: Date): Date[] {
  return REMINDER_DAYS.map(
    (n) =>
      new Date(
        startedAt.getFullYear(),
        startedAt.getMonth(),
        startedAt.getDate() + n,
        REMINDER_HOUR,
      ),
  );
}

/** The dates of the series still ahead of `now`, with their place in the series (0…3). */
export function futureReminders(startedAt: Date, now: Date): { index: number; date: Date }[] {
  return reminderDates(startedAt)
    .map((date, index) => ({ index, date }))
    .filter((r) => r.date.getTime() > now.getTime());
}

/** The paywall on app start: at most once per 24 hours. */
export function shouldShowPaywall(lastShownAt: Date | null, now: Date): boolean {
  return !lastShownAt || now.getTime() - lastShownAt.getTime() >= DAY_MS;
}

export async function reminderChoice(): Promise<ReminderChoice> {
  const v = await getValue('subscribeReminders');
  return v === 'on' || v === 'off' ? v : null;
}

function body(index: number): string {
  if (index === 0) return t('subscribeReminder1');
  if (index === 1) return t('subscribeReminder2');
  if (index === 2) return t('subscribeReminder3', { price: euro(PLAN_PRICE_CENTS, lang()) });
  return t('subscribeReminder4');
}

async function schedule(reminders: { index: number; date: Date }[]): Promise<void> {
  let p = await permission().catch(() => 'denied' as const);
  if (p === 'undetermined') {
    // The system prompt directly, not `requestPermission()`: that one reports a refusal to the server,
    // which mails the owner about missed alerts. Refusing reminders is no such thing (review 2026-12-15).
    const r = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    }).catch(() => null);
    p = r?.granted ? 'granted' : 'denied';
    if (p === 'granted') void registerDevice().catch(() => false);
  }
  if (p !== 'granted') return;
  for (const r of reminders) {
    await Notifications.scheduleNotificationAsync({
      identifier: ID(r.index),
      content: { title: 'ParkShield', body: body(r.index), data: { kind: 'subscribe' } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: r.date,
        channelId: REMINDER_CHANNEL,
      },
    }).catch(() => undefined);
  }
}

export async function cancelReminders(): Promise<void> {
  await Promise.all(
    REMINDER_DAYS.map((_, i) =>
      Notifications.cancelScheduledNotificationAsync(ID(i)).catch(() => undefined),
    ),
  );
}

/** „Ja, erinnern“: the one series starts now. */
export async function startReminders(): Promise<void> {
  const now = new Date();
  await setValue('subscribeReminders', 'on');
  await setValue('subscribeRemindersStartedAt', now.toISOString());
  await schedule(futureReminders(now, now));
}

/** „Nein danke“. */
export async function declineReminders(): Promise<void> {
  await setValue('subscribeReminders', 'off');
  await cancelReminders();
}

/** The switch under Konto: off cancels; on schedules what is left of the first series (never a new one). */
export async function setRemindersEnabled(on: boolean): Promise<void> {
  await cancelReminders();
  await setValue('subscribeReminders', on ? 'on' : 'off');
  if (!on) return;
  const now = new Date();
  const stored = await getValue('subscribeRemindersStartedAt');
  const startedAt = stored ? new Date(stored) : now;
  if (!stored) await setValue('subscribeRemindersStartedAt', now.toISOString());
  await schedule(futureReminders(startedAt, now));
}

/** A plan from any source (Stripe, store, complimentary, another device): no reminder may follow. */
export async function syncReminders(hasPlan: boolean): Promise<void> {
  if (hasPlan) await cancelReminders();
}
