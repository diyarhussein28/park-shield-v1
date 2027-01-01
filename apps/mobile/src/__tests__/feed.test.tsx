import type * as RN from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AlertsProvider } from '@/lib/alerts-store';
import { decalChanged } from '@/lib/decal';
import { t } from '@/lib/i18n';
import { pt } from '@/lib/portal-i18n';
import { setSession } from '@/lib/session';
import type { AlertListItem } from '@/lib/types';
import Home, { startHero } from '@/app/(tabs)/index';

const mockPush = jest.fn();
const mockNavigate = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    navigate: mockNavigate,
    back: jest.fn(),
    replace: jest.fn(),
  }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    // Like the real hook: again when the callback changes (the vehicle is known after loading).
    useEffect(cb, [cb]);
  },
}));
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ signedIn: true }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/profile', () => ({
  useOptionalProfile: () => ({ data: { profile: { firstName: 'Kim' } } }),
}));
// No car photo stored on this device (unless a test sets one): the bundled hero car.
const mockPhoto: { value: string | null } = { value: null };
jest.mock('@/lib/vehicle-photo', () => ({ vehiclePhoto: () => mockPhoto.value }));
jest.mock('expo-image', () => {
  const { Text } = jest.requireActual<typeof RN>('react-native');
  return {
    Image: (p: { testID?: string; source: { uri: string }; cachePolicy?: string }) => (
      <Text testID={p.testID} accessibilityHint={p.cachePolicy}>
        {p.source.uri}
      </Text>
    ),
  };
});

const alert = (over: Partial<AlertListItem> = {}): AlertListItem => ({
  id: 'a1',
  type: { code: 'blocking', de: 'Fahrzeug versperrt Ausfahrt', en: 'Vehicle blocks exit' },
  severity: 'urgent',
  status: 'delivered',
  isTest: false,
  createdAt: new Date(Date.now() - 2 * 60_000).toISOString(),
  seenAt: null,
  acknowledged: false,
  acknowledgedBy: null,
  escalationStage: 'none',
  vehicle: { id: 'v1', nickname: 'Blue' },
  photoCount: 0,
  chatStatus: null,
  senderBlocked: false,
  blockedUntil: null,
  ...over,
});
const subscription = (over: object = {}) => ({
  plan: 'standard',
  status: 'active',
  contractNo: 'PS-1',
  currentPeriodEnd: '2027-11-19T12:00:00Z',
  cancelAtPeriodEnd: false,
  canceledAt: null,
  ...over,
});
const decal = {
  tokenId: 't1',
  codeHint: 'K3Q9',
  status: 'assigned',
  cta: 'Bitte scannen',
  template: 'classic',
  activatedAt: null,
  lastTestAt: null,
  testWindowUntil: null,
};
const vehicle = {
  id: 'v1',
  nickname: 'Blue',
  plate: 'K-AB 1',
  makeModel: null,
  color: null,
  createdAt: '',
  decal: decal as object | null,
};

const calls: { path: string; body?: unknown }[] = [];
/** After „Sperren“, outside the 10-day wait, the free code of this contract year unused (2026-11-24). */
const NEW_CODE_FREE = {
  freeAvailable: true,
  paidAvailable: true,
  nextEligibleAt: null,
  lastIssuedAt: '2026-11-01T10:00:00Z',
  cooldownDays: 10,
  priceCents: 300,
  freePerYear: 1,
  freeUsed: 0,
  hasActiveCode: false,
  reason: null,
};
function api({
  alerts = [] as AlertListItem[] | 'down',
  sub = subscription() as object | null,
  done = true,
  vehicles = [vehicle] as object[],
  pushReady = true,
  orders = [] as object[],
  brb = null as { enabled: boolean; status: object | null } | null,
  free = false,
}: {
  alerts?: AlertListItem[] | 'down';
  sub?: object | null;
  done?: boolean;
  vehicles?: object[];
  pushReady?: boolean;
  orders?: object[];
  brb?: { enabled: boolean; status: object | null } | null;
  free?: boolean;
}) {
  calls.length = 0;
  global.fetch = jest.fn(async (url: string, init?: { body?: string }) => {
    const path = url.replace('https://api.test', '');
    calls.push({ path, body: init?.body ? JSON.parse(init.body) : undefined });
    const body =
      path === '/v1/app/alerts'
        ? alerts === 'down'
          ? null
          : { alerts, next: null, pushReady }
        : path === '/v1/billing/subscription'
          ? { subscription: sub }
          : path === '/v1/me/protection'
            ? {
                percent: done ? 100 : 50,
                steps: { email: true, channel: true, phone: true, decal: done },
              }
            : path === '/v1/vehicles'
              ? { vehicles }
              : path === '/v1/vehicles/v1/tokens'
                ? { ...vehicle, decal }
                : path === '/v1/vehicles/v1/new-code'
                  ? NEW_CODE_FREE
                  : path === '/v1/orders'
                    ? { includedAvailable: free, orders }
                    : path === '/v1/vehicles/v1/status'
                      ? (brb ?? { enabled: false, status: null })
                      : {};
    if (body === null) throw new Error('offline');
    return { ok: true, status: 200, json: async () => body } as Response;
  }) as unknown as typeof fetch;
}

const show = () =>
  render(
    <AlertsProvider>
      <Home />
    </AlertsProvider>,
  );

beforeEach(async () => {
  jest.clearAllMocks();
  mockPhoto.value = null;
  await setSession('session-token-0000000000000000000001');
});

describe('Start hero on small and large phones (simulator screen test 2026-12-20, D7)', () => {
  it("large phones keep today's hero (440 pt photo, 190 pt photo space)", () => {
    for (const h of [874, 923, 932, 1334])
      expect(startHero(h)).toEqual({ hero: 440, photoSpace: 190 });
  });

  it('small phones get a shorter photo; everything under it moves up by as much', () => {
    // Pixel scaled to 360 × 640 dp and iPhone SE 375 × 667 pt.
    expect(startHero(640)).toEqual({ hero: 333, photoSpace: 83 });
    expect(startHero(667)).toEqual({ hero: 347, photoSpace: 97 });
    // Never shorter than the minimum, never an empty photo space.
    expect(startHero(480).hero).toBe(300);
    expect(startHero(480).photoSpace).toBeGreaterThanOrEqual(48);
    // Monotonic: a taller window never gets a shorter photo.
    for (let h = 480; h < 1000; h += 10)
      expect(startHero(h + 10).hero).toBeGreaterThanOrEqual(startHero(h).hero);
  });

  it('the Start screen sizes its photo from the window height', async () => {
    const { Dimensions } = jest.requireActual<typeof RN>('react-native');
    const before = Dimensions.get('window');
    const set = (height: number) =>
      act(() =>
        Dimensions.set({
          window: { ...before, height },
          screen: { ...before, height },
        }),
      );
    try {
      await set(640);
      api({});
      await show();
      await screen.findByText('Blue');
      const hero = screen.getByTestId('photo-hero', { includeHiddenElements: true });
      // Insets are 0 in this file: the photo is exactly startHero(640).hero.
      expect(hero.props.style).toEqual(
        expect.arrayContaining([expect.objectContaining({ height: 333 })]),
      );
    } finally {
      await set(before.height);
    }
  });
});

describe('Start (Home)', () => {
  it('no alert cards on Home: one yellow status card with the count that opens the alert', async () => {
    api({ alerts: [alert(), alert({ id: 'a2', acknowledged: true })] });
    await show();
    const link = await screen.findByTestId('home-alerts-link');
    expect(link.props.accessibilityLabel).toBe(t('homeOpenAlertsLink', { count: 1 }));
    expect(screen.queryByTestId('open-alert')).toBeNull();
    expect(screen.queryByTestId('home-coming')).toBeNull();
    expect(screen.queryByText('Fahrzeug versperrt Ausfahrt')).toBeNull();
    // The alert beats „Alles ruhig“ and the set-up step: it is the only status card.
    expect(screen.queryByTestId('home-quiet')).toBeNull();
    await fireEvent.press(link);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/alerts/[id]', params: { id: 'a1' } });
  });

  it('the bell carries the number of open alerts (owner request 2026-12-20)', async () => {
    api({ alerts: [alert(), alert({ id: 'a2' }), alert({ id: 'a3', acknowledged: true })] });
    await show();
    await screen.findByTestId('home-alerts-link');
    const bell = screen.getByTestId('home-bell');
    expect(screen.getByTestId('home-bell-badge')).toHaveTextContent('2');
    expect(bell.props.accessibilityLabel).toBe(t('homeOpenAlertsLink', { count: 2 }));
  });

  it('the bell has no number when nothing is open', async () => {
    api({ alerts: [alert({ acknowledged: true })] });
    await show();
    await screen.findByTestId('home-quiet');
    expect(screen.queryByTestId('home-bell-badge')).toBeNull();
    expect(screen.getByTestId('home-bell').props.accessibilityLabel).toBe(t('tabAlerts'));
  });

  it('after a trial the free sticker stays on Start until it is ordered (2027-01-01)', async () => {
    const tested = [{ ...vehicle, decal: { ...decal, lastTestAt: '2026-11-19T12:00:00Z' } }];
    api({ sub: subscription({ afterTrial: true }), vehicles: tested, free: true });
    const view = await show();
    expect(await screen.findByTestId('welcome-print-cta')).toBeTruthy();
    await view.unmount();
    // Ordered, or a customer who never had a trial: Start as before.
    api({ sub: subscription({ afterTrial: true }), vehicles: tested });
    const ordered = await show();
    await screen.findByTestId('home-tiles');
    expect(screen.queryByTestId('welcome-print-cta')).toBeNull();
    await ordered.unmount();
    api({ vehicles: tested, free: true });
    await show();
    await screen.findByTestId('home-tiles');
    expect(screen.queryByTestId('welcome-print-cta')).toBeNull();
  });

  it('a closed („Erledigt“) alert is not open on Start either', async () => {
    api({ alerts: [alert({ resolved: true })] });
    await show();
    expect(await screen.findByTestId('home-quiet')).toBeTruthy();
    expect(screen.queryByTestId('home-alerts-link')).toBeNull();
  });

  it('several open alerts: the card leads to the Warnungen tab', async () => {
    api({ alerts: [alert(), alert({ id: 'a2' })] });
    await show();
    await fireEvent.press(await screen.findByTestId('home-alerts-link'));
    expect(mockNavigate).toHaveBeenCalledWith('/alerts');
  });

  it('greets by first name; the car with its sticker line and the tile „Aufkleber testen“', async () => {
    api({});
    await show();
    expect(await screen.findByText('Hallo Kim')).toBeTruthy();
    expect(screen.getByText('Blue')).toBeTruthy();
    // Not tested yet: no sticker claim, only the plate.
    expect(screen.getByText('K-AB 1')).toBeTruthy();
    // One design for every decal (2026-11-29): nothing to choose.
    expect(screen.queryByTestId('home-design')).toBeNull();
    expect(screen.queryByText('Klassisch')).toBeNull();
    // The tile opens the sticker test itself (frame 3.5), not the vehicle page.
    await fireEvent.press(screen.getByTestId('home-view'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/fahrzeug/[id]',
      params: { id: 'v1', test: '1' },
    });
  });

  it('shows the owner photo when there is one, the hero car otherwise, and never an empty box', async () => {
    api({});
    await show();
    // Nothing loaded yet and no photo on the phone: the bundled car, not an empty box.
    expect(screen.getByTestId('hero-car', { includeHiddenElements: true })).toBeTruthy();
    await screen.findByText('Blue');
    expect(screen.getByTestId('hero-car', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('car-photo', { includeHiddenElements: true })).toBeNull();
    mockPhoto.value = 'file:///docs/vehicle-v1-1.jpg';
    await screen.unmount();
    api({});
    await show();
    expect(
      (await screen.findByTestId('car-photo', { includeHiddenElements: true })).props.children,
    ).toBe('file:///docs/vehicle-v1-1.jpg');
  });

  it('also with no car yet the hero shows the bundled car', async () => {
    api({ vehicles: [] });
    await show();
    expect(await screen.findByText(pt('setup.vehicleTitle'))).toBeTruthy();
    expect(screen.getByTestId('hero-car', { includeHiddenElements: true })).toBeTruthy();
  });

  it('the owner photo stays out of the image disk cache; the bundled car may use it', async () => {
    mockPhoto.value = 'file:///docs/vehicle-v1-1.jpg';
    api({});
    await show();
    const own = await screen.findByTestId('car-photo', { includeHiddenElements: true });
    expect(own.props.accessibilityHint).toBe('memory');
  });

  it('says only what is true about the sticker', async () => {
    const tested = { ...decal, lastTestAt: '2026-11-20T10:00:00Z' };
    api({ vehicles: [{ ...vehicle, decal: { ...tested, serial: 'PS-000001' } }] });
    await show();
    expect(await screen.findByText(`K-AB 1 · ${t('startStickerActive')}`)).toBeTruthy();
    await screen.unmount();
    api({ vehicles: [{ ...vehicle, decal: tested }] });
    await show();
    expect(await screen.findByText(`K-AB 1 · ${t('startQrActive')}`)).toBeTruthy();
    await screen.unmount();
    // A change-over (new code, old sticker not replaced yet): no claim.
    api({
      vehicles: [
        {
          ...vehicle,
          decal: { ...tested, serial: 'PS-000002', changeOver: { oldCodeUntil: null } },
        },
      ],
    });
    await show();
    expect(await screen.findByText('K-AB 1')).toBeTruthy();
  });

  it('keeps the next set-up step and its funnel step', async () => {
    // No car yet: the card is the „create the car“ step (no second card, no „Alles ruhig“).
    api({ vehicles: [], done: false });
    await show();
    expect(await screen.findByText(pt('setup.vehicleTitle'))).toBeTruthy();
    expect(screen.queryByTestId('home-quiet')).toBeNull();
    await fireEvent.press(screen.getByTestId('setup-go'));
    expect(mockPush).toHaveBeenCalledWith('/fahrzeuge');
    await screen.unmount();

    // A car and the free sticker: the card IS the sticker step with the order target.
    mockPush.mockClear();
    api({ done: false, free: true });
    await show();
    expect(await screen.findByText(t('stickerOrderTitle'))).toBeTruthy();
    expect(screen.queryByTestId('home-quiet')).toBeNull();
    expect(screen.queryByTestId('welcome-print-cta')).toBeNull();
    await fireEvent.press(screen.getByTestId('setup-go'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/fahrzeug/drucken/[id]',
      params: { id: 'v1', bestellen: '1' },
    });
    await screen.unmount();

    // No active code: the code card says what to do, never „Alles ruhig“.
    api({ vehicles: [{ ...vehicle, decal: null }], done: false });
    await show();
    expect(await screen.findByText(t('noCodeTitle'))).toBeTruthy();
    expect(screen.queryByTestId('home-quiet')).toBeNull();
    expect(screen.queryByTestId('setup-strip')).toBeNull();
    await screen.unmount();

    // Everything set up: „Alles ruhig“.
    api({});
    await show();
    expect(await screen.findByTestId('home-quiet')).toBeTruthy();
    expect(screen.queryByTestId('setup-strip')).toBeNull();
  });

  it('„Alles ruhig“ never before it is known: not while the car and the set-up load', async () => {
    api({});
    const real = global.fetch as unknown as (url: string, init?: object) => Promise<Response>;
    const asked: string[] = [];
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    global.fetch = jest.fn(async (url: string, init?: object) => {
      const path = url.replace('https://api.test', '');
      asked.push(path);
      if (path === '/v1/me/protection' || path === '/v1/vehicles') await held;
      return real(url, init);
    }) as unknown as typeof fetch;
    await show();
    // The plan and the alerts are known, the car and its set-up not yet: no status card at all.
    await waitFor(() => expect(asked).toContain('/v1/me/protection'));
    await waitFor(() => expect(asked).toContain('/v1/app/alerts'));
    await act(async () => {});
    expect(screen.queryByTestId('home-quiet')).toBeNull();
    expect(screen.queryByTestId('setup-strip')).toBeNull();
    // Loaded, everything set up and an active code: now it is true.
    await act(async () => release());
    expect(await screen.findByTestId('home-quiet')).toBeTruthy();
  });

  it('„Alles ruhig“ is not shown when the set-up cannot be read', async () => {
    api({});
    const real = global.fetch as unknown as (url: string, init?: object) => Promise<Response>;
    global.fetch = jest.fn(async (url: string, init?: object) => {
      if (url.endsWith('/v1/me/protection')) throw new Error('offline');
      return real(url, init);
    }) as unknown as typeof fetch;
    await show();
    // The car with its active code is there (the tiles), but whether it is set up is unknown.
    expect(await screen.findByTestId('home-view')).toBeTruthy();
    await act(async () => {});
    expect(screen.queryByTestId('home-quiet')).toBeNull();
    expect(screen.queryByText(t('startQuietTitle'))).toBeNull();
  });

  it('has the two tiles Bin gleich zurück and Aufkleber testen', async () => {
    api({ brb: { enabled: true, status: null } });
    await show();
    expect(await screen.findByTestId('brb-open')).toBeTruthy();
    expect(screen.getByLabelText(t('brbButton'))).toBeTruthy();
    expect(screen.getByLabelText(t('startTileTest'))).toBeTruthy();
    // „Bin gleich zurück“ is switched off on the server: only the other tile.
    await screen.unmount();
    api({});
    await show();
    await screen.findByTestId('home-view');
    expect(screen.queryByTestId('brb-open')).toBeNull();
  });

  it('a running „Bin gleich zurück“ is the status card, with its time left', async () => {
    const status = {
      presetKey: null,
      customText: 'Bin gleich da',
      durationMin: 15,
      startedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      canExtend: true,
      waitingCount: 0,
    };
    api({ brb: { enabled: true, status } });
    await show();
    expect(await screen.findByTestId('brb-banner')).toBeTruthy();
    expect(screen.getByTestId('brb-countdown')).toBeTruthy();
    expect(screen.queryByTestId('home-quiet')).toBeNull();
    // The banner has the controls; the tile for starting one is not shown twice.
    expect(screen.queryByTestId('brb-open')).toBeNull();
  });

  it('a tap on the car opens the photo picker screen', async () => {
    api({});
    await show();
    await fireEvent.press(await screen.findByTestId('car'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/fahrzeug/foto/[id]',
      params: { id: 'v1', nickname: 'Blue' },
    });
  });

  it('a plan that ends shows its end date as the status', async () => {
    api({ sub: subscription({ cancelAtPeriodEnd: true }) });
    await show();
    expect(await screen.findByText(t('homeEnding', { date: '19. November 2027' }))).toBeTruthy();
  });

  it('a new code is loaded at once, without leaving Home (Stage 4.3)', async () => {
    api({});
    await show();
    await screen.findByText('Blue');
    const vehicleCalls = () => calls.filter((c) => c.path === '/v1/vehicles').length;
    const before = vehicleCalls();
    await act(async () => decalChanged());
    await waitFor(() => expect(vehicleCalls()).toBeGreaterThan(before));
  });

  it('without a plan: the car and one button to the plans, no three-step explainer (P9)', async () => {
    api({ sub: null });
    await show();
    expect(await screen.findByText(t('homeNoPlanTitle'))).toBeTruthy();
    expect(screen.queryByText(pt('portal.startTitle'))).toBeNull();
    await fireEvent.press(screen.getByLabelText(t('lockedCta')));
    expect(mockPush).toHaveBeenCalledWith('/tarif');
  });

  it('protected: the car with „Geschützt“ and the card „Alles ruhig“', async () => {
    api({});
    await show();
    expect(await screen.findByText('Blue')).toBeTruthy();
    expect(screen.getByText(t('homeProtected'))).toBeTruthy();
    expect(screen.getByText(t('startQuietTitle'))).toBeTruthy();
    expect(screen.getByText(t('startQuietSub'))).toBeTruthy();
    expect(screen.queryByTestId('setup-strip')).toBeNull();
  });

  it('one step left: one compact strip with one primary button for the next step (P11)', async () => {
    api({ done: false });
    await show();
    expect(await screen.findByText(t('homeStepsLeft', { count: 1 }))).toBeTruthy();
    expect(screen.getByTestId('setup-strip')).toBeTruthy();
    // No sticker ordered yet (2026-11-29): order it (or print it), with what happens next.
    expect(screen.getByText(t('stickerOrderTitle'))).toBeTruthy();
    expect(screen.getByTestId('setup-info')).toHaveTextContent(t('stickerOrderInfo'));
    await fireEvent.press(screen.getByTestId('setup-go'));
    // The order confirmation is open at once (2026-11-29).
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/fahrzeug/drucken/[id]',
      params: { id: 'v1', bestellen: '1' },
    });
  });

  it('the sticker step follows the order: being packed, then stick on and test (2026-11-29)', async () => {
    api({ done: false, orders: [{ status: 'packed', vehicleId: 'v1' }] });
    await show();
    expect(await screen.findByText(t('stickerPackTitle'))).toBeTruthy();
    expect(screen.getByTestId('setup-info')).toHaveTextContent(t('stickerPackInfo'));
    await act(async () => {
      api({ done: false, orders: [{ status: 'shipped', vehicleId: 'v1' }] });
      decalChanged();
    });
    expect(await screen.findByText(t('stickerAttachTitle'))).toBeTruthy();
    expect(screen.getByTestId('setup-info')).toHaveTextContent(t('stickerAttachInfo'));
    await fireEvent.press(screen.getByTestId('setup-go'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/fahrzeug/[id]', params: { id: 'v1' } });
  });

  it('a failed payment is shown on Home too', async () => {
    api({ sub: subscription({ status: 'past_due' }) });
    await show();
    expect(await screen.findByText(pt('account.pastDueNotice'))).toBeTruthy();
  });

  it('the development notice is a small footer note, not a banner on top (P18)', async () => {
    api({});
    await show();
    expect(await screen.findByTestId('dev-note')).toBeTruthy();
  });

  it('never opens the notification permission by itself (P6)', async () => {
    api({});
    await show();
    await screen.findByText(t('startQuietTitle'));
    expect(mockPush).not.toHaveBeenCalledWith('/push-erlauben');
  });

  it('push off or no device: the persistent warning about the SMS after 30 minutes', async () => {
    api({ pushReady: false });
    await show();
    expect(await screen.findByTestId('push-off')).toBeTruthy();
    expect(screen.getByText(t('pushOffWarning'))).toBeTruthy();
    // Never asked by itself (P6): only the banner's button would ask.
    expect(mockPush).not.toHaveBeenCalledWith('/push-erlauben');
  });

  it('no warning while this phone gets alerts', async () => {
    api({});
    await show();
    await screen.findByText(t('startQuietTitle'));
    expect(screen.queryByTestId('push-off')).toBeNull();
  });

  it('a vehicle without an active code: the warning and „Neuen Code erstellen“ (free)', async () => {
    api({ vehicles: [{ ...vehicle, decal: null }], done: false });
    await show();
    expect(await screen.findByText(t('noCodeTitle'))).toBeTruthy();
    // The status says so too; no decal preview without a code.
    expect(screen.getByText(t('noCodeChip'))).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('new-code'));
    await waitFor(() => expect(calls).toContainEqual({ path: '/v1/vehicles/v1/tokens', body: {} }));
  });

  it('when the API is unreachable it says so and the screen stays usable', async () => {
    api({ alerts: 'down' });
    await show();
    expect(await screen.findByText(t('offline'))).toBeTruthy();
  });
});
