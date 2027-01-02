// „7 Tage kostenlos“ before the paywall (owner-approved mockups 2027-01-02): the welcome slide, Start without
// a plan and the locked tabs name the trial only while the server's switch is on and the store sells.
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Vehicles from '@/app/(tabs)/fahrzeuge';
import Welcome from '@/app/willkommen';
import { LockedTab, NoPlanStart } from '@/components/no-plan';
import { setLang, t } from '@/lib/i18n';
import { resetSignupModeForTests } from '@/lib/pay-first';

const mockPush = jest.fn();
let mockStore = true;
let mockNew = true;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(cb, []);
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/purchases', () => ({
  ...jest.requireActual('@/lib/purchases'),
  isStoreBillingAvailable: () => mockStore,
}));
jest.mock('@/lib/profile', () => ({
  ...jest.requireActual('@/lib/profile'),
  useOptionalProfile: () => ({ newAccount: mockNew }),
}));
jest.mock('@/lib/vehicle-photo', () => ({ vehiclePhoto: () => null }));

let mode: Record<string, boolean>;
const TRIAL = { pathname: '/tarif', params: { trial: '1' } };

beforeEach(() => {
  jest.clearAllMocks();
  setLang('de');
  resetSignupModeForTests();
  mockStore = true;
  mockNew = true;
  mode = { payFirst: false, couponsEnabled: false, monthlyEnabled: true, trialEnabled: true };
  global.fetch = jest.fn(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () =>
      url.endsWith('/v1/app/signup-mode')
        ? mode
        : url.endsWith('/v1/vehicles')
          ? { vehicles: [] }
          : { subscription: null },
  })) as unknown as typeof fetch;
});

const text = (id: string) =>
  screen.getByTestId(id, { includeHiddenElements: true }).props.children.replace(/\s/g, ' ');

describe('welcome', () => {
  it('the last slide only: the trial with its price after it, for new customers', async () => {
    await render(<Welcome />);
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(screen.queryByTestId('trial-teaser')).toBeNull();
    await fireEvent.press(screen.getByTestId('ob-next'));
    await fireEvent.press(screen.getByTestId('ob-next'));
    expect(await screen.findByText('7 Tage kostenlos testen')).toBeTruthy();
    expect(text('trial-teaser-sub')).toBe('danach ab 1,99 € / Monat · für Neukunden');
    expect(screen.getByText(t('obStart'))).toBeTruthy();
  });
});

describe('Start without a plan', () => {
  it('a new account: the trial, both prices after it, and „Kostenlos testen“', async () => {
    await render(<NoPlanStart newAccount />);
    expect(await screen.findByTestId('trial-teaser')).toBeTruthy();
    expect(text('trial-teaser-sub')).toBe('für Neukunden · jederzeit kündbar');
    expect(text('home-price')).toBe(
      'Danach 19,99 € pro Jahr oder 1,99 € pro Monat, inkl. 19 % MwSt.',
    );
    expect(screen.getByText('inkl. Aufkleber mit Versand nach der ersten Zahlung')).toBeTruthy();
    await fireEvent.press(screen.getByText('Kostenlos testen'));
    expect(mockPush).toHaveBeenCalledWith(TRIAL);
  });

  it('without the monthly plan only the yearly price is named', async () => {
    mode.monthlyEnabled = false;
    await render(<NoPlanStart newAccount />);
    await screen.findByTestId('trial-teaser');
    expect(text('home-price')).toBe('Danach 19,99 € pro Jahr, inkl. 19 % MwSt.');
  });

  it.each([
    ['a former customer', () => (mockNew = false)],
    ['the switch is off', () => (mode.trialEnabled = false)],
    ['a build without store billing', () => (mockStore = false)],
  ])('%s: no trial named', async (_, arrange) => {
    arrange();
    await render(<NoPlanStart newAccount={mockNew} />);
    await fireEvent.press(await screen.findByText('Jetzt schützen'));
    expect(screen.queryByTestId('trial-teaser')).toBeNull();
    expect(mockPush).toHaveBeenCalledWith('/tarif');
  });
});

describe('locked tabs', () => {
  const NOTE = '7 Tage kostenlos, danach ab 1,99 € / Monat. Für Neukunden.';

  it('Warnungen: „Kostenlos testen“ with the price below', async () => {
    await render(<LockedTab text="x" />);
    await fireEvent.press(await screen.findByText('Kostenlos testen'));
    expect(text('trial-note')).toBe(NOTE);
    expect(mockPush).toHaveBeenCalledWith(TRIAL);
  });

  it('Fahrzeuge: the same for a new account, „Tarif wählen“ for a former customer', async () => {
    const view = await render(<Vehicles />);
    await fireEvent.press(await screen.findByText('Kostenlos testen'));
    expect(text('trial-note')).toBe(NOTE);
    expect(mockPush).toHaveBeenCalledWith(TRIAL);
    await view.unmount();
    mockNew = false;
    await render(<Vehicles />);
    expect(await screen.findByText(t('homeNoPlanCta'))).toBeTruthy();
    expect(screen.queryByTestId('trial-note')).toBeNull();
  });
});
