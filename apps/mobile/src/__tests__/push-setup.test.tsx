import { fireEvent, render, screen } from '@testing-library/react-native';
import type * as ReactModule from 'react';
import type * as ApiModule from '@/lib/api';
import type * as ConfigModule from '@/lib/config';
import type * as PrefsModule from '@/lib/prefs';
import { t } from '@/lib/i18n';
import Notifications from '@/app/benachrichtigungen';
import Success from '@/app/erfolg';

/**
 * 2026-11-29: the notification prompt comes right after the payment, and a phone whose notifications
 * are allowed but which never reached the API (no FCM token) is shown as not signed up, never as „on“.
 */
const mockPush = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof ReactModule>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(cb, []);
  },
  Stack: { Screen: () => null },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/config', () => ({
  ...jest.requireActual<typeof ConfigModule>('@/lib/config'),
  HAS_FIREBASE: true,
}));
const mockPermission = jest.fn();
const mockRegister = jest.fn();
jest.mock('@/lib/push', () => ({
  permission: () => mockPermission(),
  registerDevice: () => mockRegister(),
  requestPermission: jest.fn(),
}));
let mockAsked = false;
jest.mock('@/lib/prefs', () => ({
  ...jest.requireActual<typeof PrefsModule>('@/lib/prefs'),
  getFlag: async (name: string) => (name === 'pushAsked' ? mockAsked : false),
}));
let mockDevices: object[] = [];
let mockSubscription: object | null = null;
jest.mock('@/lib/api', () => ({
  ...jest.requireActual<typeof ApiModule>('@/lib/api'),
  api: jest.fn(async (path: string) => {
    if (path === '/v1/channels')
      return {
        order: ['native_push', 'sms'],
        email: { address: null },
        push: { publicKey: null, devices: [] },
        app: { devices: mockDevices },
        sms: { phone: '+49 ••• 1765', verifiedAt: '2026-11-19T12:00:00Z', enabled: true },
        available: { sms: true },
      };
    if (path === '/v1/me/usage') return { sms: { used: 0, limit: 20, capReached: false } };
    if (path === '/v1/quiet-hours') return { timezone: 'Europe/Berlin', rules: [] };
    if (path === '/v1/billing/subscription') return { subscription: mockSubscription };
    return {};
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockDevices = [];
  mockSubscription = null;
  mockAsked = false;
  mockParams = {};
});

describe('notifications allowed but this phone is not signed up', () => {
  it('says so (no „Mitteilungen sind eingeschaltet“) and offers to sign up again', async () => {
    mockPermission.mockResolvedValue('granted');
    mockRegister.mockResolvedValue(false);
    await render(<Notifications />);
    expect(await screen.findByTestId('push-not-registered')).toBeTruthy();
    expect(screen.queryByText(t('notificationsOn'))).toBeNull();
    expect(screen.getByText(t('pushInactive'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('push-retry'));
    expect(await screen.findByText(t('pushRetryFailed'))).toBeTruthy();
  });

  it('a registered phone: „eingeschaltet“, no warning', async () => {
    mockPermission.mockResolvedValue('granted');
    mockDevices = [
      { id: 'd1', platform: 'ios', appVersion: '1.0.0', lastSeenAt: '2026-11-29T12:00:00Z' },
    ];
    await render(<Notifications />);
    expect(await screen.findByText(t('notificationsOn'))).toBeTruthy();
    expect(screen.queryByTestId('push-not-registered')).toBeNull();
    expect(screen.getByText(t('pushActive'))).toBeTruthy();
  });
});

describe('after the payment', () => {
  it('asks for notifications at once (owner decision 2026-11-29)', async () => {
    mockParams = { kind: 'paid' };
    mockPermission.mockResolvedValue('undetermined');
    await render(<Success />);
    await fireEvent.press(screen.getByTestId('success-next'));
    // „Auto anlegen“ starts the car set-up (redesign 2027, step 1 „Ihr Auto“).
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/fahrzeug/[id]', params: { id: 'neu' } });
    expect(mockPush).toHaveBeenCalledWith('/push-erlauben');
  });

  it('not again when already asked or already allowed', async () => {
    mockParams = { kind: 'paid' };
    mockPermission.mockResolvedValue('granted');
    await render(<Success />);
    await fireEvent.press(screen.getByTestId('success-next'));
    mockAsked = true;
    mockPermission.mockResolvedValue('undetermined');
    await fireEvent.press(screen.getByTestId('success-next'));
    expect(mockPush).not.toHaveBeenCalledWith('/push-erlauben');
  });
});

describe('the success text', () => {
  it('a yearly plan: „Ihr Abo läuft“', async () => {
    mockParams = { kind: 'paid' };
    mockPermission.mockResolvedValue('granted');
    mockSubscription = { interval: 'year' };
    await render(<Success />);
    expect(await screen.findByText(t('paySuccessText'))).toBeTruthy();
  });

  it('Lifetime is no subscription (device test 2026-12-10)', async () => {
    mockParams = { kind: 'paid' };
    mockPermission.mockResolvedValue('granted');
    mockSubscription = { interval: 'lifetime' };
    await render(<Success />);
    expect(await screen.findByText(t('paySuccessLifetimeText'))).toBeTruthy();
    expect(screen.queryByText(t('paySuccessText'))).toBeNull();
  });
});
