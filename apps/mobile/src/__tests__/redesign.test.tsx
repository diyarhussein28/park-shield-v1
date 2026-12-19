import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { AppState, Text } from 'react-native';
import { ago } from '@/lib/ago';
import { t } from '@/lib/i18n';
import { allowedWhileLocked, LockProvider, shouldLock, useLock } from '@/lib/lock';
import { pt } from '@/lib/portal-i18n';
import { getFlag, setFlag } from '@/lib/prefs';
import type { PortalVehicle, Protection } from '@/lib/portal';
import { setupSteps, setupSummary, stickerState, type SetupOrder } from '@/lib/setup';
import { asciiDigits } from '@/lib/text';
import { gateTarget } from '@/app/_layout';
import ProfileScreen from '@/app/profil';
import Welcome from '@/app/willkommen';

const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
let mockSignedIn: boolean | undefined = true;
const mockSave = jest.fn();
const mockReload = jest.fn(async () => undefined);
let mockProfileData: Record<string, unknown> = { complete: false, profile: null, phone: null };

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: mockBack }),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ signedIn: mockSignedIn }) }));
jest.mock('@/lib/profile', () => ({
  useProfile: () => ({ data: mockProfileData, save: mockSave, reload: mockReload }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockSignedIn = true;
  mockProfileData = { complete: false, profile: null, phone: null };
  global.fetch = jest.fn(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () =>
      url.endsWith('/v1/channels/phone')
        ? { phone: '+49 ••• 4567', via: 'sms' }
        : url.endsWith('/v1/channels/phone/verify')
          ? { ok: true }
          : { lockAfterSeconds: 300 },
  })) as unknown as typeof fetch;
});

describe('app lock: timer', () => {
  it('locks only after app.lock_after_seconds in the background', () => {
    const left = 1_000_000;
    expect(shouldLock(null, left + 999_999, 300)).toBe(false); // never in the background
    expect(shouldLock(left, left + 299_000, 300)).toBe(false); // back after 4:59
    expect(shouldLock(left, left + 300_000, 300)).toBe(true); // 5 minutes
    expect(shouldLock(left, left + 1_000, 0)).toBe(true); // 0 = every time
  });
});

describe('app lock: the alert exception', () => {
  const A = 'alert-1';
  it('only the alert opened from its notification (and its chat) shows while locked', () => {
    expect(allowedWhileLocked(`/alerts/${A}`, A)).toBe(true);
    expect(allowedWhileLocked(`/chat/${A}`, A)).toBe(true);
    expect(allowedWhileLocked(`/app/alerts/${A}`, A)).toBe(true);
    expect(allowedWhileLocked('/alerts/other', A)).toBe(false);
    expect(allowedWhileLocked('/', A)).toBe(false);
    expect(allowedWhileLocked('/fahrzeuge', A)).toBe(false);
    expect(allowedWhileLocked(`/alerts/${A}`, null)).toBe(false);
  });
});

describe('app lock: provider', () => {
  function Probe() {
    const l = useLock();
    return (
      <>
        <Text testID="state">{`${l.locked}|${l.enabled}`}</Text>
        <Text testID="unlock" onPress={() => void l.unlock()}>
          unlock
        </Text>
      </>
    );
  }

  it('a cold start with a stored session and the lock on starts locked; Face ID opens it', async () => {
    await setFlag('lockEnabled', true);
    await render(
      <LockProvider>
        <Probe />
      </LockProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('true|true'));
    await fireEvent.press(screen.getByTestId('unlock'));
    await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('false|true'));
    // The device code is the fallback (owner decision): never disabled.
    expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ disableDeviceFallback: false }),
    );
    await setFlag('lockEnabled', false);
  });

  it('back from the background: under the timeout open, after it locked', async () => {
    await setFlag('lockEnabled', true);
    const listeners: ((s: string) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, cb) => {
      listeners.push(cb as (s: string) => void);
      return {
        remove: () => listeners.splice(listeners.indexOf(cb as (s: string) => void), 1),
      } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    let clock = 10_000_000;
    const now = jest.spyOn(Date, 'now').mockImplementation(() => clock);
    const emit = (state: string) =>
      act(async () => {
        [...listeners].forEach((l) => l(state));
      });
    try {
      await render(
        <LockProvider>
          <Probe />
        </LockProvider>,
      );
      await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('true|true'));
      await fireEvent.press(screen.getByTestId('unlock'));
      await waitFor(() => expect(screen.getByTestId('state').props.children).toBe('false|true'));

      await emit('background');
      clock += 60_000; // back after one minute: still open
      await emit('active');
      expect(screen.getByTestId('state').props.children).toBe('false|true');

      await emit('background');
      clock += 301_000; // back after more than 5 minutes: locked
      await emit('active');
      expect(screen.getByTestId('state').props.children).toBe('true|true');
    } finally {
      spy.mockRestore();
      now.mockRestore();
      await setFlag('lockEnabled', false);
    }
  });
});

describe('routing gate (e-mail-only sign-up, 2026-12-18)', () => {
  const base = {
    signedIn: true,
    first: '(tabs)',
    onboarded: true,
    newAccount: false as boolean | undefined,
    lockEnabled: true as boolean | undefined,
  };
  it('first launch → onboarding; later → sign-in', () => {
    expect(gateTarget({ ...base, signedIn: false, onboarded: false })).toBe('/willkommen');
    expect(gateTarget({ ...base, signedIn: false })).toBe('/anmelden');
    expect(gateTarget({ ...base, signedIn: false, first: 'registrieren' })).toBeNull();
  });
  it('a fresh iOS install is asked about ad measurement first (2026-12-19)', () => {
    const fresh = { ...base, signedIn: false, onboarded: false, askMeasure: true };
    for (const first of ['', 'willkommen', 'anmelden', 'registrieren', '(tabs)'])
      expect(gateTarget({ ...fresh, first })).toBe('/messung');
    // the screen itself and the link landings stay where they are
    for (const first of ['messung', 'app', 'auth'])
      expect(gateTarget({ ...fresh, first })).toBeNull();
    // without the question nothing changes
    expect(gateTarget({ ...fresh, askMeasure: false })).toBe('/willkommen');
    // signed-in people are never sent there
    expect(gateTarget({ ...base, askMeasure: true })).toBeNull();
    expect(gateTarget({ ...base, first: 'anmelden', askMeasure: true })).toBe('/');
  });
  it('a new sign-up goes from the e-mail code to the Face ID offer and the paywall', () => {
    const fresh = { ...base, newAccount: true, first: 'registrieren' };
    expect(gateTarget({ ...fresh, lockEnabled: false })).toEqual({
      pathname: '/app-sperre',
      params: { next: 'tarif' },
    });
    expect(gateTarget(fresh)).toEqual({ pathname: '/tarif', params: { flow: 'signup' } });
    // Signed in again before ever paying: the same way to the paywall.
    expect(gateTarget({ ...fresh, first: 'anmelden', lockEnabled: false })).toEqual({
      pathname: '/app-sperre',
      params: { next: 'tarif' },
    });
    // Waits while the profile (newAccount) is loading.
    expect(gateTarget({ ...fresh, newAccount: undefined })).toBeNull();
  });
  it('never asks for name, address or a mobile number', () => {
    for (const first of ['(tabs)', 'tarif', 'alerts', 'chat', 'fahrzeug', 'profil']) {
      expect(gateTarget({ ...base, first, newAccount: true })).toBeNull();
      expect(gateTarget({ ...base, first })).toBeNull();
    }
  });
  it('after signing in: the Face ID offer while the lock is off, else Start', () => {
    expect(gateTarget({ ...base, first: 'anmelden', lockEnabled: false })).toEqual({
      pathname: '/app-sperre',
      params: { next: 'home' },
    });
    expect(gateTarget({ ...base, first: 'anmelden' })).toBe('/');
    expect(gateTarget({ ...base, first: 'anmelden', lockEnabled: undefined })).toBeNull();
  });
});

describe('onboarding', () => {
  it('five German slides (what, alerts, privacy, the four steps, 19,99 € price), skippable, then „Registrieren“ or „Anmelden“', async () => {
    await render(<Welcome />);
    // A fresh install is German without asking (2026-11-22).
    expect(screen.getByText('Ihr Auto ist erreichbar – ohne Ihre Nummer')).toBeTruthy();
    expect(screen.queryByText(t('ob2Title'))).toBeNull(); // other pages hidden from VoiceOver
    expect(screen.getByLabelText('Seite 1 von 5')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ob-next'));
    expect(screen.getByLabelText(t('obPage', { n: 2, total: 5 }))).toBeTruthy();
    // Slide 4 (2026-11-29): the way to protection in four numbered steps.
    await fireEvent.press(screen.getByTestId('ob-next'));
    await fireEvent.press(screen.getByTestId('ob-next'));
    expect(screen.getByLabelText(t('obPage', { n: 4, total: 5 }))).toBeTruthy();
    expect(screen.getByText(t('obStepsTitle'))).toBeTruthy();
    expect(screen.getByText(t('obStep3'))).toBeTruthy();
    expect(t('obStep4')).toContain('Aufkleber testen');
    expect(t('ob2Text')).toMatch(/10 Minuten.*wenn Sie möchten.*30 Minuten eine SMS/);
    expect(t('ob3Title')).toBe('Ihre Daten bleiben privat');
    // The store price (19,99 €) where the app buys through the App Store / Google Play (2026-11-23).
    expect(t('ob4Title', { price: '19,99 €' })).toBe('Alles drin für 19,99 € im Jahr');
    await fireEvent.press(screen.getByLabelText(t('obSkip')));
    expect(screen.getByLabelText(t('obPage', { n: 5, total: 5 }))).toBeTruthy();
    expect(screen.getByLabelText('Registrieren')).toBeTruthy();
    expect(screen.getByLabelText('Anmelden')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ob-start'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/registrieren'));
    expect(await getFlag('onboarded')).toBe(true);
  });
});

describe('„Ihre Angaben“ (optional since 2026-12-18)', () => {
  it('says it is optional, checks the German postcode, saves and goes back', async () => {
    mockSave.mockResolvedValue({ complete: true });
    await render(<ProfileScreen />);
    expect(screen.getByText(t('profileOptionalIntro'))).toBeTruthy();
    // No sign-up steps, no phone step on this screen.
    expect(screen.queryByTestId('next-hint')).toBeNull();
    expect(screen.queryByTestId('phone')).toBeNull();
    await fireEvent.changeText(screen.getByLabelText(pt('profile.firstName')), 'Erika');
    await fireEvent.changeText(screen.getByLabelText(pt('profile.lastName')), 'Mustermann');
    await fireEvent.changeText(screen.getByLabelText(pt('profile.street')), 'Musterstraße 12');
    await fireEvent.changeText(screen.getByLabelText(pt('profile.postalCode')), '٥٠٦٦'); // Arabic digits
    await fireEvent.changeText(screen.getByLabelText(pt('profile.city')), 'Köln');
    await fireEvent.press(screen.getByText(pt('vehicles.save')));
    expect(screen.getByText(pt('profile.postalCodeInvalid'))).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText(pt('profile.postalCode')), '50667');
    await fireEvent.press(screen.getByText(pt('vehicles.save')));
    await waitFor(() =>
      expect(mockSave).toHaveBeenCalledWith({
        firstName: 'Erika',
        lastName: 'Mustermann',
        street: 'Musterstraße 12',
        postalCode: '50667',
        city: 'Köln',
        country: 'DE',
      }),
    );
    expect(mockBack).toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('an old link with ?flow=complete opens the same optional form', async () => {
    mockParams = { flow: 'complete' };
    await render(<ProfileScreen />);
    expect(screen.getByText(t('profileOptionalIntro'))).toBeTruthy();
    expect(screen.queryByText(pt('profile.completeIntro'))).toBeNull();
  });
});

describe('helpers', () => {
  it('converts Arabic-Indic and Persian digits', () => {
    expect(asciiDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
    expect(asciiDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789');
    expect(asciiDigits('K-AB 12')).toBe('K-AB 12');
  });

  it('relative times for the alert cards', () => {
    const now = Date.parse('2026-11-20T12:00:00Z');
    expect(ago('2026-11-20T11:59:40Z', now)).toBe(t('agoNow'));
    expect(ago('2026-11-20T11:58:00Z', now)).toBe('vor 2 Min.');
    expect(ago('2026-11-20T09:00:00Z', now)).toBe('vor 3 Std.');
    expect(ago('2026-11-18T12:00:00Z', now)).toBe('vor 2 Tagen');
  });

  it('counts set-up steps the same way everywhere: car, app, tested decal (no phone step)', () => {
    const protection: Protection = {
      percent: 67,
      steps: { email: true, channel: true, phone: false, decal: false },
    };
    const v = { id: 'v1', nickname: 'Blue' } as PortalVehicle;
    const sum = setupSummary(setupSteps(protection, [v]));
    expect(sum).toMatchObject({ done: 2, total: 3, left: 1, complete: false });
    // The optional mobile number never blocks the guide (2026-12-18).
    expect(sum.next?.key).toBe('decal');
    const phone = protection;
    // The sticker step follows the order (2026-11-29).
    const next = (orders: SetupOrder[]) => setupSummary(setupSteps(phone, [v], orders)).next;
    expect(next([])).toMatchObject({ title: t('stickerOrderTitle'), go: t('stickerOrderGo') });
    expect(next([{ status: 'pending_payment', vehicleId: 'v1' }])?.title).toBe(
      t('stickerOrderTitle'),
    );
    expect(next([{ status: 'in_production', vehicleId: 'v1' }])?.title).toBe(t('stickerPackTitle'));
    expect(next([{ status: 'delivered', vehicleId: 'v1' }])).toMatchObject({
      title: t('stickerAttachTitle'),
      href: { pathname: '/fahrzeug/[id]', params: { id: 'v1' } },
    });
    // A returned parcel or another car's order: order (again).
    expect(next([{ status: 'returned', vehicleId: 'v1' }])?.title).toBe(t('stickerOrderTitle'));
    expect(stickerState([{ status: 'shipped', vehicleId: 'v2' }], 'v1')).toBe('order');
    const done = setupSummary(
      setupSteps({ ...protection, steps: { ...protection.steps, decal: true } }, [v]),
    );
    expect(done).toMatchObject({ left: 0, complete: true });
  });
});
