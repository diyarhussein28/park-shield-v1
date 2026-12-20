import { render, screen } from '@testing-library/react-native';
import Success from '@/app/erfolg';
import { t } from '@/lib/i18n';

/** Redesign 2027, frame 2.7: the welcome screen after the payment. */
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  Stack: { Screen: () => null },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }),
}));
jest.mock('@/lib/push', () => ({ permission: async () => 'granted' }));
jest.mock('@/lib/api', () => ({
  ...jest.requireActual('@/lib/api'),
  api: jest.fn(async () => ({ subscription: { interval: 'year' } })),
}));

beforeEach(() => {
  mockParams = { kind: 'paid' };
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
