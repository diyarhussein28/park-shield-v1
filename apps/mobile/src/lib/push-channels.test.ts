import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { configureNotifications } from './push';

jest.mock('./config', () => ({ ...jest.requireActual('./config'), APP_VERSION: '1.6.0' }));

const channel = Notifications.setNotificationChannelAsync as jest.Mock;
const removed = Notifications.deleteNotificationChannelAsync as jest.Mock;

beforeAll(() => {
  Object.defineProperty(Platform, 'OS', { get: () => 'android' });
});

beforeEach(() => jest.clearAllMocks());

const created = () =>
  Object.fromEntries(channel.mock.calls.map(([id, c]) => [id, c])) as Record<
    string,
    { name: string; importance: number; sound?: string; vibrationPattern?: number[] }
  >;

test('alerts_v3 plays the short chime at the highest importance (owner request 2026-12-19)', async () => {
  await configureNotifications();
  expect(created().alerts_v3).toMatchObject({
    name: 'Warnungen',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'ps_alarm.wav',
    vibrationPattern: [0, 250, 150, 250],
  });
  // The 1.4.0 sound's channel is not used by 1.6.0 builds: removed, so „Warnungen“ is listed once.
  expect(created().alerts_v2).toBeUndefined();
  expect(removed).toHaveBeenCalledWith('alerts_v2');
});

test('the old alerts channel stays (older app builds and pushes that are no alert)', async () => {
  await configureNotifications();
  expect(created().alerts).toMatchObject({
    name: 'Weitere Mitteilungen',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
  });
});

test('subscribe reminders have their own quiet channel with the default sound', async () => {
  await configureNotifications();
  expect(created().reminders).toMatchObject({
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: 'default',
  });
});
