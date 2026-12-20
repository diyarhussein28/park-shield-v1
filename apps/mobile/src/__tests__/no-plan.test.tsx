import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Alerts from '@/app/(tabs)/alerts';
import Home from '@/app/(tabs)/index';
import Account from '@/app/(tabs)/konto';
import { appPlanPrice } from '@/components/subscription';
import { AlertsProvider } from '@/lib/alerts-store';
import { t } from '@/lib/i18n';
import { clearAccountFlags, setValue } from '@/lib/prefs';
import { subscribePushOf } from '@/lib/push';
import { setSession } from '@/lib/session';
import * as reminders from '@/lib/subscribe-reminders';

const mockPush = jest.fn();
const mockStartDemo = jest.fn();
let mockNewAccount = true;
let mockSecure: string | undefined;

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    navigate: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: () => false,
    canDismiss: () => true,
    dismissAll: jest.fn(),
  }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(cb, []);
  },
}));
jest.mock('@/lib/demo-mode', () => ({
  ...jest.requireActual('@/lib/demo-mode'),
  useDemoEnabled: () => true,
  startDemo: () => mockStartDemo(),
}));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ signedIn: true, signOut: jest.fn() }) }));
jest.mock('@/lib/lock', () => ({
  useLock: () => ({ enabled: false, lockAfterSeconds: 300, setEnabled: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/profile', () => {
  const state = () => ({
    data: {
      email: 'kim@example.de',
      complete: true,
      phone: null,
      newAccount: mockNewAccount,
      profile: { firstName: 'Kim', lastName: 'Muster' },
    },
    newAccount: mockNewAccount,
    secure: mockSecure,
  });
  return { useProfile: state, useOptionalProfile: state };
});
jest.mock('@/lib/vehicle-photo', () => ({ vehiclePhoto: () => null }));
jest.mock('@/lib/subscribe-reminders', () => ({
  ...jest.requireActual('@/lib/subscribe-reminders'),
  setRemindersEnabled: jest.fn(async () => undefined),
  syncReminders: jest.fn(async () => undefined),
}));

const ACTIVE = {
  plan: 'standard',
  status: 'active',
  provider: 'stripe',
  interval: 'annual',
  cancelAtPeriodEnd: false,
  currentPeriodEnd: '2027-11-19T00:00:00Z',
};

function api(sub: object | null) {
  global.fetch = jest.fn(async (url: string) => {
    const path = url.replace('https://api.test', '').split('?')[0];
    const body =
      path === '/v1/billing/subscription'
        ? { subscription: sub }
        : path === '/v1/app/alerts'
          ? { alerts: [], next: null, pushReady: true }
          : path === '/v1/channels'
            ? { app: { devices: [] }, sms: null }
            : path === '/v1/me/protection'
              ? { percent: 50, steps: { email: true, channel: true, phone: true, decal: false } }
              : path === '/v1/vehicles'
                ? { vehicles: [] }
                : path === '/v1/orders'
                  ? { includedAvailable: false, orders: [] }
                  : {};
    return { ok: true, status: 200, json: async () => body } as Response;
  }) as unknown as typeof fetch;
}

const inAlerts = (ui: React.ReactElement) => render(<AlertsProvider>{ui}</AlertsProvider>);

beforeEach(async () => {
  jest.clearAllMocks();
  mockNewAccount = true;
  mockSecure = undefined;
  await clearAccountFlags();
  // The paywall on start is not under test here.
  await setValue('paywallShownAt', new Date().toISOString());
  await setSession('session-token-0000000000000000000001');
  api(null);
});

describe('Start without a plan', () => {
  it('a new account sees how ParkShield works with a sample decal', async () => {
    await inAlerts(<Home />);
    expect(await screen.findByTestId('how-it-works')).toBeTruthy();
    expect(screen.getByTestId('sample-decal')).toBeTruthy();
    expect(screen.getByText(t('sampleDecalOverlay'))).toBeTruthy();
    expect(screen.getByText(t('sampleAlertTitle'))).toBeTruthy();
  });

  it('the MUSTER stamp stays on one line (never „MUSTE / R“, owner recording 2026-12-20)', async () => {
    await inAlerts(<Home />);
    const stamp = await screen.findByTestId('sample-decal-stamp');
    expect(stamp).toHaveTextContent(t('sampleDecalOverlay'));
    expect(stamp.props.numberOfLines).toBe(1);
    // a stamp on the fixed 80 pt picture: it does not grow with the text size, it shrinks to fit
    expect(stamp.props.maxFontSizeMultiplier).toBe(1);
    expect(stamp.props.adjustsFontSizeToFit).toBe(true);
    const flat = Object.assign({}, ...[stamp.props.style].flat(3).filter(Boolean));
    expect(flat.fontSize).toBeLessThanOrEqual(12);
    expect(flat.maxWidth).toBe('100%');
    // the picture's own label still names it
    expect(screen.getByTestId('sample-decal').props.accessibilityLabel).toContain(
      t('sampleDecalOverlay'),
    );
  });

  it('shows the greyed photo, the real sticker and one Jetzt schützen button', async () => {
    await inAlerts(<Home />);
    expect(await screen.findByTestId('home-no-plan')).toBeTruthy();
    // The bundled car photo, dimmed (not the owner's own photo).
    expect(screen.getByTestId('hero-car', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('hero-dim', { includeHiddenElements: true })).toBeTruthy();
    // The real 80 × 80 sticker (square) with the MUSTER overlay.
    const decal = screen.getByTestId('sample-decal');
    expect(decal).toBeTruthy();
    expect(screen.getByTestId('sample-decal-image').props.source).toBe(
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- bundled picture
      require('../../assets/images/sticker-80x80.png'),
    );
    expect(screen.getByText(t('sampleDecalOverlay'))).toBeTruthy();
    // One „Jetzt schützen“ button that opens the plan.
    expect(screen.getAllByLabelText(t('lockedCta'))).toHaveLength(1);
    expect(t('lockedCta')).toBe('Jetzt schützen');
    await fireEvent.press(screen.getByTestId('home-plans'));
    expect(mockPush).toHaveBeenCalledWith('/tarif');
  });

  it('shows the paywall price with VAT and Demo ansehen starts the demo', async () => {
    await inAlerts(<Home />);
    const line = await screen.findByTestId('home-price');
    expect(line.props.children).toBe(t('planPriceLine', { price: appPlanPrice() }));
    expect(line.props.children).toContain('inkl. 19 % MwSt.');
    expect(screen.queryByText(/Ab 19/)).toBeNull();
    await fireEvent.press(screen.getByTestId('home-demo'));
    expect(mockStartDemo).toHaveBeenCalled();
  });

  it('a former customer sees the plain „no plan“ card only', async () => {
    mockNewAccount = false;
    await inAlerts(<Home />);
    await screen.findByText(t('homeNoPlanTitle'));
    expect(screen.queryByTestId('how-it-works')).toBeNull();
  });
});

describe('Start after „Konto sichern“ joined an existing account (pay first, task 11)', () => {
  it('Start shows the move-purchase banner only while secure is move_purchase', async () => {
    mockNewAccount = false;
    mockSecure = 'move_purchase';
    api(ACTIVE);
    const view = await inAlerts(<Home />);
    expect(await screen.findByText(t('movePurchaseBanner'))).toBeTruthy();
    await view.unmount();
    for (const secure of ['none', undefined]) {
      mockSecure = secure;
      const other = await inAlerts(<Home />);
      expect(await screen.findByTestId('hello')).toBeTruthy();
      expect(screen.queryByText(t('movePurchaseBanner'))).toBeNull();
      await other.unmount();
    }
  });
});

describe('Warnungen without a plan', () => {
  it('a new account sees a locked tab that leads to the plan', async () => {
    await inAlerts(<Alerts />);
    expect(await screen.findByTestId('locked-alerts')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(t('lockedCta')));
    expect(mockPush).toHaveBeenCalledWith('/tarif');
  });

  it('a former customer keeps the normal list (history stays visible)', async () => {
    mockNewAccount = false;
    await inAlerts(<Alerts />);
    expect(await screen.findByText(t('emptyAlertsTitle'))).toBeTruthy();
    expect(screen.queryByTestId('locked-alerts')).toBeNull();
  });

  it('with a plan the normal list', async () => {
    api(ACTIVE);
    await inAlerts(<Alerts />);
    expect(await screen.findByText(t('emptyAlertsTitle'))).toBeTruthy();
    expect(screen.queryByTestId('locked-alerts')).toBeNull();
  });
});

describe('Konto: the reminder switch', () => {
  it('shows for a new account without a plan; switching it on calls setRemindersEnabled', async () => {
    await render(<Account />);
    const sw = await screen.findByTestId('reminder-switch');
    await fireEvent.press(sw);
    await waitFor(() => expect(reminders.setRemindersEnabled).toHaveBeenCalledWith(true));
  });

  it('is on when the reminders are on', async () => {
    await setValue('subscribeReminders', 'on');
    await render(<Account />);
    await screen.findByTestId('reminder-switch');
    await fireEvent.press(screen.getByTestId('reminder-switch'));
    await waitFor(() => expect(reminders.setRemindersEnabled).toHaveBeenCalledWith(false));
  });

  it('is hidden with a plan', async () => {
    api(ACTIVE);
    await render(<Account />);
    await screen.findByText('Kim Muster');
    await waitFor(() => expect(global.fetch).toHaveBeenCalled());
    expect(screen.queryByTestId('reminder-switch')).toBeNull();
  });
});

test('subscribePushOf: only a „subscribe“ reminder', () => {
  expect(subscribePushOf({ kind: 'subscribe' })).toBe(true);
  expect(subscribePushOf({ kind: 'alert', alertId: 'x' })).toBe(false);
  expect(subscribePushOf(null)).toBe(false);
});
