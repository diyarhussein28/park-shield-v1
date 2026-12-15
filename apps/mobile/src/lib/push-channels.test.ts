import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { configureNotifications } from './push';

const channel = Notifications.setNotificationChannelAsync as jest.Mock;

beforeAll(() => {
  Object.defineProperty(Platform, 'OS', { get: () => 'android' });
});

beforeEach(() => jest.clearAllMocks());

const created = () =>
  Object.fromEntries(channel.mock.calls.map(([id, c]) => [id, c])) as Record<
    string,
    { name: string; importance: number; sound?: string; vibrationPattern?: number[] }
  >;

test('alerts_v2 plays our own sound at the highest importance (design 2026-12-15 §B)', async () => {
  await configureNotifications();
  expect(created().alerts_v2).toMatchObject({
    importance: Notifications.AndroidImportance.MAX,
    sound: 'ps_alert.wav',
    vibrationPattern: [0, 250, 150, 250],
  });
});

test('the old alerts channel stays (older app builds and pushes that are no alert)', async () => {
  await configureNotifications();
  expect(created().alerts).toMatchObject({
    name: 'Weitere Mitteilungen',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
  });
  expect(created().alerts_v2).toMatchObject({ name: 'Warnungen' });
});

test('subscribe reminders have their own quiet channel with the default sound', async () => {
  await configureNotifications();
  expect(created().reminders).toMatchObject({
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: 'default',
  });
});
