import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Success from '@/app/erfolg';
import { newCarHref } from '@/lib/car-setup';
import { t } from '@/lib/i18n';

/** Redesign 2027, frame 2.7: the welcome screen after the payment. */
let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: mockPush, replace: mockReplace, back: jest.fn() }),
  Stack: { Screen: () => null },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }),
}));
let mockPermission = 'granted';
jest.mock('@/lib/push', () => ({ permission: async () => mockPermission }));
let mockVehicles: object[] | 'offline' | Promise<{ vehicles: object[] }> = [];
let mockLifetime = false;
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  api: jest.fn(async (path: string) => {
    if (path !== '/v1/vehicles')
      return { subscription: { interval: mockLifetime ? 'lifetime' : 'year' } };
    if (mockVehicles === 'offline') throw new Error('offline');
    if (mockVehicles instanceof Promise) return mockVehicles;
    return { vehicles: mockVehicles };
  }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { kind: 'paid' };
  mockPermission = 'granted';
  mockVehicles = [];
  mockLifetime = false;
});

it('the welcome screen shows the real logo and three next steps', async () => {
  await render(<Success />);
  expect(screen.getByTestId('success-logo')).toBeTruthy();
  // the real shield with QR squares, never the check-mark badge
  expect(screen.queryByTestId('celebration-badge')).toBeNull();
  expect(screen.getAllByText(t('successStep1')).length).toBeGreaterThan(0);
  expect(screen.getByText(t('successStep2'))).toBeTruthy();
  expect(screen.getByText(t('successStep3'))).toBeTruthy();
  expect(t('successStep1')).toBe('Auto anlegen');
  expect(t('successStep2')).toBe('Aufkleber bestellen');
  expect(t('successStep3')).toBe('Aufkleber testen');
  expect(screen.getByText(t('successStep1Text'))).toBeTruthy();
  // the finish, not a counted step
  expect(screen.queryByRole('progressbar')).toBeNull();
});

it('the button still adds the car', async () => {
  await render(<Success />);
  expect(screen.getByTestId('success-next')).toBeTruthy();
  expect(screen.getByLabelText(t('addCarCta'))).toBeTruthy();
});

it('complimentary access gets the same welcome and the same way to the car', async () => {
  mockParams = { kind: 'free' };
  await render(<Success />);
  expect(screen.getByTestId('success-logo')).toBeTruthy();
  expect(screen.getByText(t('complimentarySuccessText'))).toBeTruthy();
  expect(screen.getByLabelText(t('addCarCta'))).toBeTruthy();
});

describe('„Auto anlegen“ decides where to go before it navigates', () => {
  it('no car yet: the car set-up, then our notification screen above it', async () => {
    mockPermission = 'undetermined';
    await render(<Success />);
    await fireEvent.press(screen.getByTestId('success-next'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/push-erlauben'));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith(newCarHref);
    expect(mockReplace.mock.invocationCallOrder[0]).toBeLessThan(
      mockPush.mock.invocationCallOrder[0]!,
    );
  });

  it('a car added while the screen was open (offline at first): Fahrzeuge, never the set-up', async () => {
    mockPermission = 'undetermined';
    mockVehicles = 'offline';
    await render(<Success />);
    await screen.findByTestId('success-next');
    mockVehicles = [{ id: 'v1', nickname: 'Blue' }];
    await fireEvent.press(screen.getByTestId('success-next'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/push-erlauben'));
    // One replace, decided first: nothing replaces the screen again under the pushed modal.
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/fahrzeuge');
    expect(mockReplace).not.toHaveBeenCalledWith(newCarHref);
  });

  it('offline: the set-up (it says what is wrong when the car is created)', async () => {
    mockVehicles = 'offline';
    await render(<Success />);
    await fireEvent.press(await screen.findByTestId('success-next'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(newCarHref));
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('an owner who already has a car (owner recording 2026-12-20)', () => {
  beforeEach(() => {
    mockVehicles = [{ id: 'v1', nickname: 'Blue' }];
  });

  it('is never offered the first-car set-up: „Ihr Schutz ist aktiv“ and one button to Start', async () => {
    await render(<Success />);
    expect(await screen.findByTestId('success-active')).toBeTruthy();
    expect(screen.getByText(t('successActiveTitle'))).toBeTruthy();
    expect(screen.getByText(t('successActiveText'))).toBeTruthy();
    // none of the first-car texts, steps or the „Auto anlegen“ button
    expect(screen.queryByText(t('paySuccessText'))).toBeNull();
    expect(screen.queryByText(t('successStep1'))).toBeNull();
    expect(screen.queryByText(t('successStep2'))).toBeNull();
    expect(screen.queryByTestId('success-next')).toBeNull();
    expect(screen.queryByLabelText(t('addCarCta'))).toBeNull();
    expect(screen.getByLabelText(t('successToStart'))).toBeTruthy();
  });

  it('the button goes to Start, then our notification screen above it', async () => {
    mockPermission = 'undetermined';
    await render(<Success />);
    await fireEvent.press(await screen.findByTestId('success-start'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/push-erlauben'));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith('/');
    expect(mockReplace).not.toHaveBeenCalledWith(newCarHref);
  });

  it('Lifetime: „dauerhaft – einmal bezahlt“, still no set-up', async () => {
    mockLifetime = true;
    await render(<Success />);
    expect(await screen.findByText(t('successActiveLifetimeText'))).toBeTruthy();
    expect(screen.queryByTestId('success-next')).toBeNull();
  });

  it('complimentary access with a car: the free text and the way to Start', async () => {
    mockParams = { kind: 'free' };
    await render(<Success />);
    expect(await screen.findByTestId('success-active')).toBeTruthy();
    expect(screen.getByText(t('complimentarySuccessText'))).toBeTruthy();
    expect(screen.queryByTestId('success-next')).toBeNull();
  });

  it('while the vehicles are read, neither version shows (no first-car flash)', async () => {
    let answer: (v: { vehicles: object[] }) => void = () => undefined;
    mockVehicles = new Promise((r) => (answer = r));
    await render(<Success />);
    expect(screen.getByTestId('success-logo')).toBeTruthy();
    expect(screen.queryByText(t('paySuccessTitle'))).toBeNull();
    expect(screen.queryByText(t('successStep1'))).toBeNull();
    expect(screen.queryByTestId('success-next')).toBeNull();
    expect(screen.queryByTestId('success-start')).toBeNull();
    await act(async () => answer({ vehicles: [{ id: 'v1' }] }));
    expect(await screen.findByTestId('success-start')).toBeTruthy();
  });
});
