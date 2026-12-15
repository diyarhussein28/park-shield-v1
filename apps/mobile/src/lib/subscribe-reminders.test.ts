import * as Notifications from 'expo-notifications';
import { clearAccountFlags, getValue, setValue } from './prefs';
import {
  cancelReminders,
  declineReminders,
  futureReminders,
  reminderChoice,
  reminderDates,
  setRemindersEnabled,
  shouldShowPaywall,
  startReminders,
  syncReminders,
} from './subscribe-reminders';

const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
const cancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
const getPerm = Notifications.getPermissionsAsync as jest.Mock;
const reqPerm = Notifications.requestPermissionsAsync as jest.Mock;

beforeEach(async () => {
  jest.clearAllMocks();
  await clearAccountFlags();
  getPerm.mockResolvedValue({ granted: true, canAskAgain: true });
});

test('reminderDates: +1, +3, +7, +14 days at 18:00 local', () => {
  const d = reminderDates(new Date(2026, 11, 15, 9, 30));
  expect(d.map((x) => [x.getDate(), x.getHours(), x.getMinutes()])).toEqual([
    [16, 18, 0],
    [18, 18, 0],
    [22, 18, 0],
    [29, 18, 0],
  ]);
});

test('futureReminders keeps only the dates after now, with their index', () => {
  const start = new Date(2026, 11, 1, 10);
  expect(futureReminders(start, new Date(2026, 11, 5, 12)).map((r) => r.index)).toEqual([2, 3]);
  expect(futureReminders(start, new Date(2026, 11, 20))).toEqual([]);
});

test('shouldShowPaywall: never shown or at least 24 h ago', () => {
  const now = new Date(2026, 11, 15, 12);
  expect(shouldShowPaywall(null, now)).toBe(true);
  expect(shouldShowPaywall(new Date(2026, 11, 14, 12, 1), now)).toBe(false);
  expect(shouldShowPaywall(new Date(2026, 11, 14, 12), now)).toBe(true);
});

test('startReminders schedules four with ids ps-subscribe-1..4 on the channel reminders', async () => {
  await startReminders();
  expect(await reminderChoice()).toBe('on');
  expect(schedule).toHaveBeenCalledTimes(4);
  const ids = schedule.mock.calls.map((c) => c[0].identifier);
  expect(ids).toEqual(['ps-subscribe-1', 'ps-subscribe-2', 'ps-subscribe-3', 'ps-subscribe-4']);
  const first = schedule.mock.calls[0][0];
  expect(first.content.data).toEqual({ kind: 'subscribe' });
  expect(first.content.title).toBe('ParkShield');
  expect(first.trigger).toMatchObject({ type: 'date', channelId: 'reminders' });
  // The price comes from the one price source, never typed into the text.
  expect(schedule.mock.calls[2][0].content.body).toMatch(/19,99/);
});

test('startReminders asks for the permission when it is still undetermined', async () => {
  getPerm.mockResolvedValueOnce({ granted: false, canAskAgain: true });
  reqPerm.mockResolvedValueOnce({ granted: true, canAskAgain: true });
  await startReminders();
  expect(reqPerm).toHaveBeenCalled();
  expect(schedule).toHaveBeenCalledTimes(4);
});

test('startReminders with the permission denied stores "on" and schedules nothing', async () => {
  getPerm.mockResolvedValueOnce({ granted: false, canAskAgain: false });
  await startReminders();
  expect(await reminderChoice()).toBe('on');
  expect(schedule).not.toHaveBeenCalled();
});

test('refusing the system prompt for reminders never reports „push denied“ to the server', async () => {
  // That report sends the owner an e-mail about missed alerts; a reminder refusal is no such thing.
  global.fetch = jest.fn() as unknown as typeof fetch;
  getPerm.mockResolvedValueOnce({ granted: false, canAskAgain: true });
  reqPerm.mockResolvedValueOnce({ granted: false, canAskAgain: false });
  await startReminders();
  expect(schedule).not.toHaveBeenCalled();
  expect(global.fetch).not.toHaveBeenCalled();
});

test('declineReminders stores "off" and schedules nothing', async () => {
  await declineReminders();
  expect(await reminderChoice()).toBe('off');
  expect(schedule).not.toHaveBeenCalled();
});

test('setRemindersEnabled(true) after 5 days schedules only the remaining two of the first series', async () => {
  const start = new Date(Date.now() - 5 * 24 * 3600 * 1000);
  await setValue('subscribeRemindersStartedAt', start.toISOString());
  await setRemindersEnabled(true);
  expect(await reminderChoice()).toBe('on');
  expect(schedule.mock.calls.map((c) => c[0].identifier)).toEqual([
    'ps-subscribe-3',
    'ps-subscribe-4',
  ]);
  expect(await getValue('subscribeRemindersStartedAt')).toBe(start.toISOString());
});

test('setRemindersEnabled(false) cancels all four and stores "off"', async () => {
  await startReminders();
  cancel.mockClear();
  await setRemindersEnabled(false);
  expect(await reminderChoice()).toBe('off');
  expect(cancel).toHaveBeenCalledTimes(4);
});

test('syncReminders(true) cancels all four ids; syncReminders(false) changes nothing', async () => {
  await syncReminders(false);
  expect(cancel).not.toHaveBeenCalled();
  await syncReminders(true);
  expect(cancel.mock.calls.map((c) => c[0])).toEqual([
    'ps-subscribe-1',
    'ps-subscribe-2',
    'ps-subscribe-3',
    'ps-subscribe-4',
  ]);
});

test('cancelReminders cancels the four ids', async () => {
  await cancelReminders();
  expect(cancel).toHaveBeenCalledTimes(4);
});

test('clearAccountFlags clears the three values', async () => {
  await setValue('subscribeReminders', 'on');
  await setValue('subscribeRemindersStartedAt', new Date().toISOString());
  await setValue('paywallShownAt', new Date().toISOString());
  await clearAccountFlags();
  expect(await getValue('subscribeReminders')).toBeNull();
  expect(await getValue('subscribeRemindersStartedAt')).toBeNull();
  expect(await getValue('paywallShownAt')).toBeNull();
});
