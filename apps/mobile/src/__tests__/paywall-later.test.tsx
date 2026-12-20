import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { Alert } from 'react-native';
import Home from '@/app/(tabs)/index';
import LockOffer from '@/app/app-sperre';
import Plans from '@/app/tarif';
import { AlertsProvider } from '@/lib/alerts-store';
import { t } from '@/lib/i18n';
import { LIFETIME_PRICE_CENTS } from '@parkshield/shared/plans';
import { planPrice } from '@/components/subscription';
import { euro } from '@/lib/portal';
import { clearAccountFlags, getValue, setValue } from '@/lib/prefs';
import { setSession } from '@/lib/session';
import * as reminders from '@/lib/subscribe-reminders';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockCanGoBack = false;
// The screen's own navigator: on a phone the global router can still answer from the previous state
// while a pushed screen renders for the first time (device test 2026-12-15).
let mockScreenCanGoBack = false;
let mockNewAccount = true;
let mockParams: Record<string, string> = {};
type MockHeader = { headerRight?: () => unknown };
let mockHeader: MockHeader = {};
let mockOnFocus: (() => void) | undefined;

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useNavigation: () => ({
    canGoBack: () => mockScreenCanGoBack,
    addListener: (event: string, cb: () => void) => {
      if (event === 'focus') mockOnFocus = cb;
      return () => undefined;
    },
  }),
  // Like expo-router, <Stack.Screen options> merges into the screen's options and they stay set when
  // the element goes away (device test 2026-12-15: a ✕ shown once stayed next to the back arrow).
  Stack: {
    Screen: ({ options }: { options?: MockHeader }) => {
      const { useLayoutEffect } = jest.requireActual<typeof import('react')>('react');
      useLayoutEffect(() => {
        mockHeader = { ...mockHeader, ...options };
      });
      return null;
    },
  },
  useRouter: () => ({
    push: mockPush,
    navigate: jest.fn(),
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => mockCanGoBack,
  }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(cb, []);
  },
}));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ signedIn: true }),
  useOptionalAuth: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/profile', () => ({
  useOptionalProfile: () => ({
    data: { profile: { firstName: 'Kim' }, newAccount: mockNewAccount },
    newAccount: mockNewAccount,
  }),
}));
jest.mock('@/lib/vehicle-photo', () => ({ vehiclePhoto: () => null }));
jest.mock('@/lib/lock', () => ({
  useLock: () => ({ enabled: false, lockAfterSeconds: 300, setEnabled: jest.fn(async () => true) }),
}));
jest.mock('@/lib/subscribe-reminders', () => ({
  ...jest.requireActual('@/lib/subscribe-reminders'),
  startReminders: jest.fn(async () => undefined),
  declineReminders: jest.fn(async () => undefined),
  syncReminders: jest.fn(async () => undefined),
}));

function api(sub: object | null) {
  global.fetch = jest.fn(async (url: string) => {
    const path = url.replace('https://api.test', '').split('?')[0];
    const body =
      path === '/v1/billing/subscription'
        ? { subscription: sub }
        : path === '/v1/app/alerts'
          ? { alerts: [], next: null, pushReady: true }
          : path === '/v1/vehicles'
            ? { vehicles: [] }
            : path === '/v1/me/protection'
              ? { percent: 50, steps: { email: true, channel: true, phone: true, decal: false } }
              : path === '/v1/orders'
                ? { includedAvailable: false, orders: [] }
                : path === '/v1/legal/checkout-texts'
                  ? {
                      immediateStart: { version: 3, text: 'Ich verlange den sofortigen Beginn.' },
                      terms: { version: 2, text: 'Es gelten unsere AGB.' },
                      renewalRule: 'Jährlich kündbar.',
                    }
                  : {};
    return { ok: true, status: 200, json: async () => body } as Response;
  }) as unknown as typeof fetch;
}

/** Presses the button of the reminder question with this label. */
function answer(label: string) {
  const buttons = (Alert.alert as jest.Mock).mock.calls.at(-1)![2] as {
    text: string;
    onPress?: () => void;
  }[];
  return buttons.find((b) => b.text === label)!.onPress!();
}

const showHome = () =>
  render(
    <AlertsProvider>
      <Home />
    </AlertsProvider>,
  );

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockCanGoBack = false;
  mockScreenCanGoBack = false;
  mockHeader = {};
  mockOnFocus = undefined;
  mockNewAccount = true;
  mockParams = {};
  await clearAccountFlags();
  await setSession('session-token-0000000000000000000001');
  api(null);
});

describe('the paywall for an account that already has a plan (owner test 2026-12-20)', () => {
  // „Demo beenden“ and a sign-in through the sign-up open the paywall for any account; with a live plan it
  // only said „Sie haben bereits ein aktives ParkShield-Abo“ — a dead end, and „Abo“ even for Lifetime.
  it.each([
    ['yearly', { provider: 'app_store', interval: 'year', status: 'active' }],
    ['Lifetime', { provider: 'app_store', interval: 'lifetime', status: 'active' }],
    ['web', { provider: 'stripe', interval: 'year', status: 'active' }],
  ])('goes straight to Start with a live %s plan', async (_n, sub) => {
    api(sub);
    await render(<Plans />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
  });

  it('stays without a plan', async () => {
    api(null);
    await render(<Plans />);
    await screen.findByTestId('plan-year');
    expect(mockReplace).not.toHaveBeenCalledWith('/');
  });

  it('complimentary access keeps its own screen', async () => {
    api({ provider: 'complimentary', interval: 'year', status: 'active' });
    await render(<Plans />);
    await screen.findByTestId('complimentary-no-payment');
    expect(mockReplace).not.toHaveBeenCalledWith('/');
  });
});

describe('„Später“ on the paywall', () => {
  it('is shown for a new account', async () => {
    await render(<Plans />);
    expect(await screen.findByTestId('paywall-later')).toBeTruthy();
  });

  it('is not shown for a former customer', async () => {
    mockNewAccount = false;
    await render(<Plans />);
    await screen.findByText(t('paywallTitle'));
    expect(screen.queryByTestId('paywall-later')).toBeNull();
  });

  it('the paywall remembers when it was shown', async () => {
    await render(<Plans />);
    await waitFor(async () => expect(await getValue('paywallShownAt')).not.toBeNull());
  });

  it('the first „Später“ asks once: „Ja, erinnern“ starts the reminders and goes to Start', async () => {
    await render(<Plans />);
    await fireEvent.press(await screen.findByTestId('paywall-later'));
    expect(Alert.alert).toHaveBeenCalledWith(
      t('remindAskTitle'),
      t('remindAskText'),
      expect.any(Array),
    );
    await answer(t('remindAskYes'));
    expect(reminders.startReminders).toHaveBeenCalled();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
  });

  it('„Nein danke“ declines and goes to Start', async () => {
    await render(<Plans />);
    await fireEvent.press(await screen.findByTestId('paywall-later'));
    await answer(t('remindAskNo'));
    expect(reminders.declineReminders).toHaveBeenCalled();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
  });

  it('a later „Später“ asks nothing and goes back', async () => {
    await setValue('subscribeReminders', 'off');
    mockCanGoBack = true;
    await render(<Plans />);
    await fireEvent.press(await screen.findByTestId('paywall-later'));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});

describe('the paywall header and the sign-up steps (device test 2026-12-15)', () => {
  it('a ✕ in the header when there is no way back; it works like „Später“', async () => {
    await render(<Plans />);
    await screen.findByTestId('paywall-later');
    expect(mockHeader.headerRight).toBeDefined();
    await render(<>{mockHeader.headerRight?.() as ReactElement}</>);
    await fireEvent.press(screen.getByTestId('paywall-close'));
    expect(Alert.alert).toHaveBeenCalledWith(
      t('remindAskTitle'),
      t('remindAskText'),
      expect.any(Array),
    );
  });

  it('no ✕ when the header already has a back arrow', async () => {
    mockCanGoBack = true;
    mockScreenCanGoBack = true;
    await render(<Plans />);
    await screen.findByTestId('paywall-later');
    expect(mockHeader.headerRight).toBeUndefined();
  });

  it('no ✕ on a pushed paywall even while the global router still says it cannot go back', async () => {
    mockCanGoBack = false;
    mockScreenCanGoBack = true;
    await render(<Plans />);
    await screen.findByTestId('paywall-later');
    expect(mockHeader.headerRight).toBeUndefined();
  });

  it('a ✕ shown for a moment goes away again once the screen can go back', async () => {
    await render(<Plans />);
    await screen.findByTestId('paywall-later');
    expect(mockHeader.headerRight).toBeDefined();
    mockScreenCanGoBack = true;
    await screen.rerender(<Plans />);
    expect(mockHeader.headerRight).toBeUndefined();
  });

  it('a pushed paywall checks its way back again when it gets focus, without another render', async () => {
    // On the phone the first render of a pushed screen can still see the old navigation state, and
    // nothing renders the paywall again afterwards (device test 2026-12-15).
    await render(<Plans />);
    await screen.findByTestId('paywall-later');
    expect(mockHeader.headerRight).toBeDefined();
    mockScreenCanGoBack = true;
    await act(async () => mockOnFocus?.());
    expect(mockHeader.headerRight).toBeUndefined();
  });

  it('„Schritt 2 von 3“ only in the sign-up (e-mail-only sign-up, 2026-12-18)', async () => {
    mockParams = { flow: 'signup' };
    await render(<Plans />);
    expect(await screen.findByLabelText(t('signUpStep', { step: 2, total: 3 }))).toBeTruthy();
  });

  it('the Face ID offer in the sign-up opens the paywall as the sign-up step', async () => {
    mockParams = { next: 'tarif' };
    await render(<LockOffer />);
    await fireEvent.press(await screen.findByTestId('lock-no'));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/tarif', params: { flow: 'signup' } });
  });

  it('no step bar when the paywall is opened later (Start, „Jetzt schützen“)', async () => {
    await render(<Plans />);
    await screen.findByTestId('paywall-later');
    expect(screen.queryByLabelText(t('signUpStep', { step: 2, total: 3 }))).toBeNull();
  });
});

describe('the paywall in the new look (Task 7)', () => {
  it('keeps both order labels on the one button, per chosen plan (2026-12-20)', async () => {
    await render(<Plans />);
    const pay = await screen.findByTestId('pay');
    expect(pay.props.accessibilityLabel).toBe(t('payButton', { price: planPrice() }));
    expect(pay.props.accessibilityLabel).toMatch(
      /^Zahlungspflichtig bestellen – .*19,99.* \/ Jahr$/,
    );
    await fireEvent.press(screen.getByTestId('plan-lifetime'));
    expect(screen.getByTestId('pay').props.accessibilityLabel).toBe(
      t('lifetimePayButton', { price: euro(LIFETIME_PRICE_CENTS, 'de') }),
    );
  });

  it('shows the sticker and the four benefits', async () => {
    await render(<Plans />);
    await screen.findByTestId('pay');
    expect(screen.getByTestId('paywall-sticker')).toBeTruthy();
    for (const k of [
      'paywallBenefit1',
      'paywallBenefit2',
      'paywallBenefit3',
      'paywallBenefit4',
    ] as const)
      expect(screen.getByText(t(k))).toBeTruthy();
  });

  it('shows no feature list and no intro line on the paywall', async () => {
    await render(<Plans />);
    await screen.findByTestId('pay');
    expect(screen.queryByTestId('plan-features')).toBeNull();
    expect(screen.queryByText(/Ein Jahr, ein fester Preis/)).toBeNull();
  });

  it('shows the close button in the sign-up (no way back)', async () => {
    mockParams = { flow: 'signup' };
    await render(<Plans />);
    await screen.findByTestId('paywall-later');
    expect(mockHeader.headerRight).toBeDefined();
  });
});

describe('the paywall on app start', () => {
  it('opens once for a new account without a plan and stores the time', async () => {
    await showHome();
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/tarif'));
    expect(await getValue('paywallShownAt')).not.toBeNull();
  });

  it('not again within 24 hours', async () => {
    await setValue('paywallShownAt', new Date(Date.now() - 3600_000).toISOString());
    await showHome();
    await screen.findByText(t('homeNoPlanTitle'));
    expect(mockPush).not.toHaveBeenCalledWith('/tarif');
  });

  it('never for a former customer', async () => {
    mockNewAccount = false;
    await showHome();
    await screen.findByText(t('homeNoPlanTitle'));
    expect(mockPush).not.toHaveBeenCalledWith('/tarif');
  });

  it('with a plan the reminders are cancelled', async () => {
    api({
      plan: 'standard',
      status: 'active',
      provider: 'stripe',
      interval: 'annual',
      cancelAtPeriodEnd: false,
      currentPeriodEnd: '2027-11-19T00:00:00Z',
    });
    await showHome();
    await waitFor(() => expect(reminders.syncReminders).toHaveBeenCalledWith(true));
  });
});
