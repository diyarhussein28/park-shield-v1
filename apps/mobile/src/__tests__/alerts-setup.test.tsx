import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { t } from '@/lib/i18n';
import { SIGNUP_STEP, SIGNUP_STEPS } from '@/lib/signup-steps';
import AlertsSetup from '@/app/benachrichtigung-einrichten';

/**
 * 2026-12-18 (owner decision): after the payment the app asks how to reach the owner: notifications
 * first, then the optional SMS number. Nothing is required; the success screen follows either way.
 */
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  Stack: { Screen: () => null },
}));
// Screen reads the bottom inset; the real provider waits for native inset events that never come in tests.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
const mockPermission = jest.fn();
const mockRequest = jest.fn();
jest.mock('@/lib/push', () => ({
  permission: () => mockPermission(),
  requestPermission: () => mockRequest(),
}));
const mockReload = jest.fn(async () => undefined);
let mockPhoneVerified = false;
jest.mock('@/lib/profile', () => ({
  useOptionalProfile: () => ({ data: { phoneVerified: mockPhoneVerified }, reload: mockReload }),
}));
const mockTrack = jest.fn();
jest.mock('@/lib/funnel', () => ({ track: (s: string) => mockTrack(s) }));

const success = { pathname: '/erfolg', params: { kind: 'paid' } };

beforeEach(() => {
  jest.clearAllMocks();
  mockPhoneVerified = false;
  mockPermission.mockResolvedValue('undetermined');
  global.fetch = jest.fn(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () =>
      url.endsWith('/v1/channels/phone') ? { phone: '+49 ••• 4567', via: 'sms' } : { ok: true },
  })) as unknown as typeof fetch;
});

it('asks for notifications first, then offers the SMS number with „Ohne SMS weiter“', async () => {
  mockRequest.mockResolvedValue('granted');
  await render(<AlertsSetup />);
  expect(screen.getByText(t('alertsSetupTitle'))).toBeTruthy();
  expect(screen.getByLabelText(t('signUpStep', { step: 3, total: 3 }))).toBeTruthy();
  await fireEvent.press(screen.getByTestId('setup-allow-push'));
  expect(await screen.findByText(t('alertsSetupSmsTitle'))).toBeTruthy();
  expect(mockTrack).toHaveBeenCalledWith('push_allowed');
  await fireEvent.press(screen.getByTestId('setup-skip-sms'));
  expect(mockTrack).toHaveBeenCalledWith('sms_skipped');
  expect(mockReplace).toHaveBeenCalledWith(success);
});

it('declined notifications: a warning and still on to the SMS step', async () => {
  mockRequest.mockResolvedValue('denied');
  await render(<AlertsSetup />);
  await fireEvent.press(screen.getByTestId('setup-allow-push'));
  expect(await screen.findByText(t('pushDeniedBanner'))).toBeTruthy();
  expect(mockTrack).toHaveBeenCalledWith('push_denied');
  await fireEvent.press(screen.getByTestId('setup-continue'));
  expect(await screen.findByText(t('alertsSetupSmsTitle'))).toBeTruthy();
});

it('a confirmed number reloads the profile and continues; the consent is sent with it', async () => {
  mockPermission.mockResolvedValue('granted'); // already allowed: straight to the SMS step
  await render(<AlertsSetup />);
  await fireEvent.changeText(await screen.findByTestId('phone'), '+49 170 1234567');
  await fireEvent.press(screen.getByLabelText(t('phoneConsent')));
  await fireEvent.press(screen.getByTestId('phone-send'));
  await fireEvent.changeText(await screen.findByLabelText(t('signUpPhoneCode')), '123456');
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(success));
  expect(mockReload).toHaveBeenCalled();
  expect(mockTrack).toHaveBeenCalledWith('sms_linked');
  const sent = (global.fetch as jest.Mock).mock.calls.find(([u]: [string]) =>
    u.endsWith('/v1/channels/phone'),
  ) as [string, RequestInit];
  expect(JSON.parse(String(sent[1].body))).toMatchObject({ consent: true, channels: ['sms'] });
});

it('phone errors in plain words: not a mobile number, wrong country, wrong code', async () => {
  mockPermission.mockResolvedValue('granted');
  const answers: [number, unknown][] = [
    [400, { error: 'phone_not_mobile' }],
    [400, { error: 'phone_country' }],
    [200, { phone: '+49 ••• 4567' }],
    [400, { error: 'code_wrong', attemptsLeft: 2 }],
  ];
  global.fetch = jest.fn(async () => {
    const [status, body] = answers.shift()!;
    return { ok: status < 300, status, json: async () => body };
  }) as unknown as typeof fetch;
  await render(<AlertsSetup />);
  await fireEvent.changeText(await screen.findByTestId('phone'), '030 1234567');
  await fireEvent.press(screen.getByLabelText(t('phoneConsent')));
  await fireEvent.press(screen.getByTestId('phone-send'));
  expect(await screen.findByText(t('phoneNotMobile'))).toBeTruthy();
  await fireEvent.press(screen.getByTestId('phone-send'));
  expect(await screen.findByText(t('phoneCountry'))).toBeTruthy();
  await fireEvent.press(screen.getByTestId('phone-send'));
  await fireEvent.changeText(await screen.findByLabelText(t('signUpPhoneCode')), '000000');
  expect(await screen.findByText(t('phoneCodeWrong', { left: 2 }))).toBeTruthy();
  expect(mockReplace).not.toHaveBeenCalled();
});

it('notifications allowed and a number already confirmed: straight to the success screen', async () => {
  mockPermission.mockResolvedValue('granted');
  mockPhoneVerified = true;
  await render(<AlertsSetup />);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(success));
});

it('shows two notification previews as an illustration (frame 2.5)', async () => {
  await render(<AlertsSetup />);
  const preview = screen.getByTestId('push-preview', { includeHiddenElements: true });
  expect(preview).toBeTruthy();
  expect(screen.getByText(t('notifPreview1Title'), { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText(t('notifPreview1Body'), { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText(t('notifPreview2Title'), { includeHiddenElements: true })).toBeTruthy();
  // illustration only: not read out as real notifications
  expect(screen.queryByText(t('notifPreview1Title'))).toBeNull();
  // the real push stays generic: nothing about the alert type
  expect(t('notifPreview1Title')).toBe('Neue Warnung zu Ihrem Fahrzeug');
  expect(screen.getByText(t('alertsSetupAllow'))).toBeTruthy();
  expect(screen.getByText(t('pushLater'))).toBeTruthy();
});

it('the SMS step: „Freiwillig“ chip, headline and the skip button; consent text unchanged', async () => {
  mockPermission.mockResolvedValue('granted');
  await render(<AlertsSetup />);
  expect(await screen.findByText(t('alertsSetupOptional'))).toBeTruthy();
  expect(screen.getByText(t('alertsSetupSmsTitle'))).toBeTruthy();
  expect(screen.getByText(t('alertsSetupSmsLead'))).toBeTruthy();
  expect(screen.getByTestId('setup-skip-sms')).toBeTruthy();
  expect(screen.getByLabelText(t('phoneConsent'))).toBeTruthy();
  expect(t('alertsSetupSmsTitle')).toBe('Zusätzlich per SMS?');
});

it('the sign-up sequence is one: e-mail 1, plan 2, notifications 3, total 3', async () => {
  expect(SIGNUP_STEPS).toBe(3);
  expect(SIGNUP_STEP).toEqual({ email: 1, plan: 2, alerts: 3 });
  await render(<AlertsSetup />);
  const bar = screen.getByRole('progressbar');
  expect(bar.props.accessibilityValue).toMatchObject({ now: 3, max: 3 });
  expect(bar.props.accessibilityLabel).toBe(t('signUpStep', { step: 3, total: 3 }));
});

it('Reduce Motion that resolves after the first render leaves the card visible in place', async () => {
  const resolvers: ((v: boolean) => void)[] = [];
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockImplementation(() => new Promise<boolean>((r) => resolvers.push(r)));
  await render(<AlertsSetup />);
  await act(async () => resolvers.forEach((r) => r(true)));
  await waitFor(() => {
    const card = screen.getByTestId('push-preview-new', { includeHiddenElements: true });
    const style = JSON.stringify(card.props.style);
    // no animated offset or fade left on the card: it sits at its final place
    expect(style).not.toContain('translateY');
    expect(style).not.toContain('"opacity":0');
  });
});
