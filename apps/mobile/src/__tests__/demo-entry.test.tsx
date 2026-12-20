import { fireEvent, render, screen } from '@testing-library/react-native';
import { t } from '@/lib/i18n';
import SignIn from '@/app/anmelden';
import SignUp from '@/app/registrieren';

/**
 * Owner request 2026-12-19 (iPhone test): a phone that already saw the welcome slides opens on the
 * sign-in screen, so „Demo ansehen“ must also be on the sign-in and the sign-up screens.
 */
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));
jest.mock('expo-linking', () => ({ useURL: () => null }));
// Screen reads the bottom inset; the real provider waits for native inset events that never come in tests.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ signedIn: false, consume: jest.fn(), requestCode: jest.fn() }),
  tokenFromLink: () => null,
}));
jest.mock('@/lib/funnel', () => ({ track: jest.fn() }));
const mockStart = jest.fn();
let mockEnabled = true;
jest.mock('@/lib/demo-mode', () => ({
  startDemo: () => mockStart(),
  useDemoEnabled: () => mockEnabled,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockEnabled = true;
});

it.each([
  ['the sign-up', SignUp],
  ['the sign-in', SignIn],
])('%s screen offers the demo and opens it', async (_name, Screen) => {
  await render(<Screen />);
  await fireEvent.press(screen.getByTestId('auth-demo'));
  expect(mockStart).toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith('/');
});

it('the demo button stays away while the demo is switched off', async () => {
  mockEnabled = false;
  await render(<SignUp />);
  expect(screen.queryByTestId('auth-demo')).toBeNull();
  expect(screen.queryByText(t('demoOpen'))).toBeNull();
});
