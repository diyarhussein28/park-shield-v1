import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as WebBrowser from 'expo-web-browser';
import { Alert, Linking, StyleSheet } from 'react-native';
import { shareDecalPdf } from '@/lib/decal';
import { lang, t } from '@/lib/i18n';
import { saveLang } from '@/lib/language';
import { pt } from '@/lib/portal-i18n';
import {
  claimCodeFromLink,
  euro,
  longDate,
  type PortalVehicle,
  type SubscriptionSummary,
} from '@/lib/portal';
import { setSession } from '@/lib/session';
import * as vehiclePhotos from '@/lib/vehicle-photo';
import Privacy from '@/app/daten';
import VehicleDetail from '@/app/fahrzeug/[id]';
import Vehicles from '@/app/(tabs)/fahrzeuge';
import { HistoryList as History } from '@/components/history-list';
import Cancel from '@/app/kuendigen';
import Account from '@/app/abo';
import { CheckoutForm, ContractCard, SubscriptionInfo } from '@/components/subscription';
import Notifications from '@/app/benachrichtigungen';
import PrintScreen from '@/app/fahrzeug/drucken/[id]';
import PaidNewCode from '@/app/fahrzeug/neuer-code/[id]';
import Claim from '@/app/aktivieren';
import Plans from '@/app/tarif';

const VEHICLE = '7c2e1f40-5b6a-4d3e-9f10-2a3b4c5d6e7f';
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockNavigate = jest.fn();
const mockBack = jest.fn();
const mockFiles: { uri: string; written?: Uint8Array; deleted: boolean }[] = [];
let mockScreenOptions: Record<string, unknown> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: '7c2e1f40-5b6a-4d3e-9f10-2a3b4c5d6e7f' }),
  useNavigation: () => ({ canGoBack: () => true, addListener: () => () => undefined }),
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
    navigate: mockNavigate,
    canGoBack: () => true,
  }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(cb, []);
  },
  // Like expo-router, <Stack.Screen options> merges into the screen's options (the header title).
  Stack: {
    Screen: ({ options }: { options?: Record<string, unknown> }) => {
      mockScreenOptions = { ...mockScreenOptions, ...options };
      return null;
    },
  },
}));
jest.mock('expo-image', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    // A decal loads with the session; a photo (the bundled car or envelope, the owner's own car) is
    // no decal: it keeps what it was given (its test id, source and cache policy) for the assertions.
    Image: (p: {
      source: { uri: string; headers?: Record<string, string> } | number;
      accessibilityLabel: string;
      testID?: string;
      cachePolicy?: string;
      recyclingKey?: string;
    }) =>
      typeof p.source === 'object' && p.source.headers ? (
        <Text testID="decal-image">{`${p.source.uri}|${p.source.headers.authorization}|${p.accessibilityLabel}`}</Text>
      ) : (
        <Text
          testID="photo"
          {...{
            imageTestID: p.testID,
            uri: typeof p.source === 'object' ? p.source.uri : null,
            cachePolicy: p.cachePolicy,
            recyclingKey: p.recyclingKey,
          }}
        >
          photo
        </Text>
      ),
  };
});
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn(),
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));
jest.mock('expo-linking', () => ({
  useURL: () => null,
  createURL: (path: string) => `exp://192.168.178.25:8082/--/${path}`,
  parse: (url: string) => ({
    queryParams: Object.fromEntries(new URL(url.replace('exp://', 'http://')).searchParams),
  }),
}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: jest.fn().mockImplementation((_dir: string, name: string) => {
    const f = {
      uri: `file:///cache/${name}`,
      deleted: false,
      written: undefined as Uint8Array | undefined,
      get exists() {
        return !f.deleted;
      },
      write(b: Uint8Array) {
        f.written = b;
      },
      delete() {
        f.deleted = true;
      },
    };
    mockFiles.push(f);
    return f;
  }),
}));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ signOut: jest.fn(async () => undefined) }),
  useOptionalAuth: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const SESSION = 'session-token-0000000000000000000001';

/** `GET /v1/vehicles/:id/new-code` (2026-11-24); default: after „Sperren“, the free code unused. */
const newCode = (over: object = {}) => ({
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
  ...over,
});
const json = (body: unknown, status = 200) =>
  Promise.resolve({
    ok: status < 300,
    status,
    json: async () => body,
    arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer,
  } as unknown as Response);

const vehicle = (over: Partial<PortalVehicle> = {}): PortalVehicle => ({
  id: VEHICLE,
  nickname: 'Der Blaue',
  plate: 'K-AB 123',
  makeModel: 'VW Golf',
  color: 'Blau',
  createdAt: '2026-11-19T12:00:00Z',
  decal: {
    tokenId: 't1',
    codeHint: 'K3Q9',
    status: 'assigned',
    cta: 'Bitte scannen bei Problemen',
    template: 'classic',
    activatedAt: null,
    lastTestAt: null,
    testWindowUntil: null,
  } as PortalVehicle['decal'],
  ...over,
});

const subscription = (over: Partial<SubscriptionSummary> = {}): SubscriptionSummary => ({
  plan: 'standard',
  status: 'active',
  contractNo: 'PS-7K3Q9X2M',
  currentPeriodEnd: '2027-11-19T12:00:00Z',
  cancelAtPeriodEnd: false,
  canceledAt: null,
  interval: 'year',
  renewalMode: 'annual',
  withdrawalOpenUntil: null,
  ...over,
});

const me = {
  email: 'kim@example.de',
  customerNo: 'PS-2026-000042',
  preferredLang: 'de',
  summaryFrequency: 'monthly',
  escalationMinutes: null,
  timezone: 'Europe/Berlin',
  passkeys: [],
};

type Handler = (init: RequestInit) => Promise<Response>;

/** Routes fetch by method + URL (query ignored), so each test only says what the API answers. */
function api(routes: Record<string, Handler>) {
  global.fetch = jest.fn((url: string, init: RequestInit = {}) => {
    const key = `${init.method ?? 'GET'} ${url.replace('https://api.test', '')}`;
    const handler = routes[key] ?? routes[key.split('?')[0]!];
    if (!handler) throw new Error(`unexpected ${key}`);
    return handler(init);
  }) as jest.Mock;
}
const sent = (method: string, path: string) => {
  const call = (global.fetch as jest.Mock).mock.calls.find(
    ([u, i]: [string, RequestInit | undefined]) =>
      u.split('?')[0]!.endsWith(path) && (i?.method ?? 'GET') === method,
  );
  return call ? JSON.parse(String(call[1].body)) : undefined;
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockFiles.length = 0;
  await setSession(SESSION);
});

/** Depth-first position of the element with `testID` under `root` (for „A comes before B“). */
interface TreeNode {
  props: { testID?: unknown };
  children: ReadonlyArray<TreeNode | string>;
}
function treeIndex(root: TreeNode, testID: string): number {
  let i = 0;
  let found = -1;
  const walk = (n: TreeNode) => {
    if (found >= 0) return;
    if (n.props.testID === testID) found = i;
    i++;
    for (const ch of n.children) if (typeof ch !== 'string') walk(ch);
  };
  walk(root);
  return found;
}

describe('vehicles', () => {
  it('lists the vehicles; a tap opens the vehicle', async () => {
    api({
      'GET /v1/vehicles': () => json({ vehicles: [vehicle()] }),
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
    });
    await render(<Vehicles />);
    expect(await screen.findByText('Der Blaue')).toBeTruthy();
    expect(screen.getByText('K-AB 123 · Blau · VW Golf')).toBeTruthy();
    // The card's status is part of its label, not only a hint.
    await fireEvent.press(
      screen.getByLabelText(`Der Blaue, ${t('vehicleCardUntested')}, ${pt('vehicles.open')}`),
    );
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/fahrzeug/[id]', params: { id: VEHICLE } });
  });

  // Adding a car (the request, its validation, the vehicle limit) moved into the car set-up:
  // sticker-test.test.tsx („car set-up“).
  it('„Auto anlegen“ opens the car set-up', async () => {
    api({
      'GET /v1/vehicles': () => json({ vehicles: [] }),
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
      'GET /v1/orders': () => json({ orders: [] }),
    });
    await render(<Vehicles />);
    await fireEvent.press(await screen.findByLabelText(t('addCarCta')));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/fahrzeug/[id]', params: { id: 'neu' } });
  });

  it('one vehicle per plan: „Fahrzeug hinzufügen“ is hidden at the limit, no upgrade prompt', async () => {
    api({
      'GET /v1/vehicles': () => json({ vehicles: [vehicle()] }),
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
    });
    await render(<Vehicles />);
    expect(await screen.findByText(t('vehicleLimitNote', { limit: 1 }))).toBeTruthy();
    expect(screen.queryByLabelText(pt('vehicles.plate'))).toBeNull();
    expect(screen.queryByText(/Premium|Plus/)).toBeNull();
  });

  it('a vehicle without an active code shows the warning with „Neuen Code erstellen“', async () => {
    api({
      'GET /v1/vehicles': () => json({ vehicles: [vehicle({ decal: null })] }),
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
      [`GET /v1/vehicles/${VEHICLE}/new-code`]: () => json(newCode()),
      [`POST /v1/vehicles/${VEHICLE}/tokens`]: () => json(vehicle()),
    });
    await render(<Vehicles />);
    expect(await screen.findByText(t('noCodeTitle'))).toBeTruthy();
    expect(screen.getByText(t('noCodeChip'))).toBeTruthy();
    expect(
      screen.getByLabelText(`Der Blaue, ${t('noCodeChip')}, ${pt('vehicles.open')}`),
    ).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('new-code'));
    await waitFor(() => expect(sent('POST', `/v1/vehicles/${VEHICLE}/tokens`)).toEqual({}));
  });

  it('without a subscription the form is replaced by the website notice', async () => {
    api({
      'GET /v1/vehicles': () => json({ vehicles: [] }),
      'GET /v1/billing/subscription': () => json({ subscription: null }),
    });
    await render(<Vehicles />);
    expect(await screen.findByText(pt('vehicles.noSubscription'))).toBeTruthy();
    expect(screen.queryByLabelText(pt('vehicles.plate'))).toBeNull();
  });
});

describe('vehicles tab (redesign)', () => {
  it('each vehicle card shows its QR thumbnail; „Was passiert beim Scannen?“ is on the tab', async () => {
    api({
      'GET /v1/vehicles': () => json({ vehicles: [vehicle()] }),
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
    });
    await render(<Vehicles />);
    expect(await screen.findByTestId('decal-image')).toBeTruthy();
    expect(screen.getByText(pt('portal.howTitle'))).toBeTruthy();
  });

  it('a photo card per car with an honest status chip and the last test (frame 5.1)', async () => {
    const decal = vehicle().decal!;
    const show = async (d: Partial<NonNullable<PortalVehicle['decal']>>) => {
      api({
        'GET /v1/vehicles': () => json({ vehicles: [vehicle({ decal: { ...decal, ...d } })] }),
        'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
        'GET /v1/orders': () => json({ orders: [] }),
      });
      return render(<Vehicles />);
    };
    let view = await show({ lastTestAt: null });
    expect(await screen.findByText(t('vehicleCardUntested'))).toBeTruthy();
    expect(screen.getByText(pt('decalTest.never'))).toBeTruthy();
    // No „aktiv“ before a test (the old chip said „Aufkleber: aktiv“ for any assigned code).
    expect(screen.queryByText(/aktiv/)).toBeNull();
    expect(screen.getByText(pt('vehicles.title'))).toBeTruthy();
    await view.unmount();

    view = await show({ lastTestAt: '2026-12-18T10:00:00Z', serial: 'PS-000042' });
    expect(await screen.findByText(t('startStickerActive'))).toBeTruthy();
    await view.unmount();
    view = await show({ lastTestAt: '2026-12-18T10:00:00Z' });
    expect(await screen.findByText(t('startQrActive'))).toBeTruthy();
    // The bundled car until the owner picks a photo of their own (nothing to keep out of a cache).
    const bundled = screen.getAllByTestId('photo').find((n) => n.props.imageTestID === 'hero-car');
    expect(bundled!.props.cachePolicy).toBeUndefined();
    await view.unmount();
  });

  it("the owner's own car photo stays out of the image disk cache (memory only)", async () => {
    const own = 'file:///docs/vehicle-photo-1.jpg';
    const spy = jest.spyOn(vehiclePhotos, 'vehiclePhoto').mockReturnValue(own);
    try {
      api({
        'GET /v1/vehicles': () => json({ vehicles: [vehicle()] }),
        'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
        'GET /v1/orders': () => json({ orders: [] }),
      });
      await render(<Vehicles />);
      await screen.findByText('Der Blaue');
      const photo = screen.getAllByTestId('photo').find((n) => n.props.imageTestID === 'car-photo');
      expect(photo!.props.uri).toBe(own);
      expect(photo!.props.cachePolicy).toBe('memory');
      expect(photo!.props.recyclingKey).toBe(own);
      expect(spy).toHaveBeenCalledWith(VEHICLE);
    } finally {
      spy.mockRestore();
    }
  });

  it('no vehicles yet: a friendly empty state', async () => {
    api({
      'GET /v1/vehicles': () => json({ vehicles: [] }),
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
    });
    await render(<Vehicles />);
    expect(await screen.findByText(t('emptyVehiclesTitle'))).toBeTruthy();
  });

  it('without a plan the notice leads to the plans', async () => {
    api({
      'GET /v1/vehicles': () => json({ vehicles: [] }),
      'GET /v1/billing/subscription': () => json({ subscription: null }),
    });
    await render(<Vehicles />);
    await screen.findByText(pt('vehicles.noSubscription'));
    await fireEvent.press(screen.getByLabelText(t('homeNoPlanCta')));
    expect(mockPush).toHaveBeenCalledWith('/tarif');
  });
});

describe('vehicle detail', () => {
  const routes = (over: Record<string, Handler> = {}) =>
    api({
      [`GET /v1/vehicles/${VEHICLE}`]: () => json(vehicle()),
      [`GET /v1/vehicles/${VEHICLE}/print-options`]: () =>
        json({
          selfPrint: { priceCents: 0 },
          shipped: { priceCents: 300, free: false, welcomePrint: false },
        }),
      [`GET /v1/vehicles/${VEHICLE}/mode`]: () => json({ mode: null }),
      [`GET /v1/vehicles/${VEHICLE}/protection`]: () =>
        json({ active: false, source: null, activeUntil: null }),
      [`GET /v1/vehicles/${VEHICLE}/new-code`]: () =>
        json(newCode({ freeAvailable: false, hasActiveCode: true, reason: 'code_active' })),
      ...over,
    });

  it('the vehicle shows its sticker with QR and NFC status', async () => {
    const decal = vehicle().decal!;
    const show = async (d: Partial<NonNullable<PortalVehicle['decal']>>) => {
      routes({
        [`GET /v1/vehicles/${VEHICLE}`]: () => json(vehicle({ decal: { ...decal, ...d } })),
      });
      const view = await render(<VehicleDetail />);
      await screen.findAllByTestId('decal-image');
      return view;
    };

    // Our QR + NFC sticker, tested: both active, and its serial number.
    let view = await show({ serial: 'PS-000042', lastTestAt: '2026-12-18T10:00:00Z' });
    const [sticker] = screen.getAllByTestId('decal-image');
    expect(sticker!.props.children).toContain(`/v1/vehicles/${VEHICLE}/decal.svg?k=t1`);
    expect(screen.getByTestId('chip-qr')).toHaveTextContent(t('vehicleQrActive'));
    expect(screen.getByTestId('chip-nfc')).toHaveTextContent(t('vehicleNfcActive'));
    expect(screen.getByText('PS-000042')).toBeTruthy();
    expect(screen.getByLabelText(t('stickerSerial', { serial: 'PS-000042' }))).toBeTruthy();
    await view.unmount();

    // Not tested yet: nothing says „aktiv“ (as on Start).
    view = await show({ serial: 'PS-000042', lastTestAt: null });
    expect(screen.getByTestId('chip-qr')).toHaveTextContent(t('vehicleQrUntested'));
    expect(screen.getByTestId('chip-nfc')).toHaveTextContent(t('vehicleNfcUntested'));
    expect(screen.queryByText(t('vehicleQrActive'))).toBeNull();
    await view.unmount();

    // A new sticker on its way (change-over): its code is not tested yet either.
    view = await show({
      serial: 'PS-000042',
      lastTestAt: '2026-12-18T10:00:00Z',
      changeOver: { oldCodeUntil: null },
    });
    expect(screen.getByTestId('chip-qr')).toHaveTextContent(t('vehicleQrUntested'));
    await view.unmount();

    // Self-printed (no chip): QR only, never NFC.
    view = await show({ lastTestAt: '2026-12-18T10:00:00Z' });
    expect(screen.getByTestId('chip-qr')).toHaveTextContent(t('vehicleQrActive'));
    expect(screen.queryByTestId('chip-nfc')).toBeNull();
    expect(within(screen.getByTestId('vehicle-sticker')).queryByText(/NFC/)).toBeNull();
    await view.unmount();
  });

  it('locking a code shows the three facts and Jetzt sperren', async () => {
    let current = vehicle();
    routes({
      [`GET /v1/vehicles/${VEHICLE}`]: () => json(current),
      [`POST /v1/vehicles/${VEHICLE}/tokens/revoke`]: () => {
        current = vehicle({ decal: null });
        return json(current);
      },
      [`GET /v1/vehicles/${VEHICLE}/new-code`]: () => json(newCode()),
    });
    const posts = () =>
      (global.fetch as jest.Mock).mock.calls
        .filter(([, i]: [string, RequestInit | undefined]) => i?.method === 'POST')
        .map(([u]: [string]) => u.replace('https://api.test', ''));
    await render(<VehicleDetail />);

    // „Code sperren“ opens the sheet (frame 5.3); „Abbrechen“ closes it, nothing is locked.
    await fireEvent.press(await screen.findByTestId('revoke'));
    expect(await screen.findByText(t('revokeSheetTitle'))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(pt('common.cancel')));
    expect(posts()).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('revoke'));
    // Three facts, in the approved wording: the old code, the lock itself, a new code and its cost.
    const facts = [1, 2, 3].map((n) => screen.getByTestId(`revoke-fact-${n}`));
    expect(facts[0]).toHaveTextContent(t('revokeConfirm1'));
    expect(facts[1]).toHaveTextContent(`${t('revokeFactFree')} ${t('revokeConfirm2')}`);
    expect(facts[2]).toHaveTextContent(
      `${t('revokeConfirm3', { days: 10 })} ${t('revokeConfirm4', { price: euro(300, 'de') })}`,
    );
    expect(t('revokeNow')).toBe('Jetzt sperren');
    await fireEvent.press(screen.getByLabelText(t('revokeNow')));

    expect(await screen.findByText(t('noCodeTitle'))).toBeTruthy();
    expect(screen.getByText(t('revokeDone'))).toBeTruthy();
    expect(sent('POST', '/tokens/revoke')).toEqual({ confirm: true, reason: 'leaked' });
    // No new code was requested: only the explicit button does that.
    expect(posts()).not.toContain(`/v1/vehicles/${VEHICLE}/tokens`);
    expect(screen.queryAllByTestId('decal-image')).toHaveLength(0);
    expect(screen.queryByText(t('revokeSheetTitle'))).toBeNull();
  });

  it('the actions are one list: test, print and order, photo, protected mode, lock', async () => {
    routes({
      [`PUT /v1/vehicles/${VEHICLE}/protection`]: () =>
        json({ active: true, source: 'manual', activeUntil: null }),
    });
    await render(<VehicleDetail />);
    // One test (the new screen, frame 3.5) and the coach's way to it: „Fahrzeuge → Ihr Auto → Aufkleber testen“.
    await fireEvent.press(await screen.findByTestId('vehicle-test'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/fahrzeug/[id]',
      params: { id: VEHICLE, test: '1' },
    });
    expect(t('coachTry2')).toContain(`„${pt('decalTest.button')}“`);
    expect(screen.getByLabelText(pt('decalTest.button'))).toBeTruthy();
    expect(screen.queryByTestId('decal-print')).toBeNull();
    await fireEvent.press(screen.getByTestId('vehicle-print'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/fahrzeug/drucken/[id]',
      params: { id: VEHICLE },
    });
    await fireEvent.press(screen.getByTestId('vehicle-photo'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/fahrzeug/foto/[id]',
      params: { id: VEHICLE, nickname: 'Der Blaue' },
    });
    await fireEvent(screen.getByTestId('protection-switch'), 'valueChange', true);
    await waitFor(() => expect(sent('PUT', '/protection')).toEqual({ active: true }));
    expect(await screen.findByText(pt('protectedMode.activeManual'))).toBeTruthy();
  });

  it('Protected Mode explains itself in visible text; while saving only the switch dims', async () => {
    let answer: ((r: Response) => void) | null = null;
    routes({
      [`PUT /v1/vehicles/${VEHICLE}/protection`]: () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    await render(<VehicleDetail />);
    const sw = await screen.findByTestId('protection-switch');
    // The intro is visible text (as on the old card), not only the switch's screen-reader hint.
    expect(screen.getByText(pt('protectedMode.intro'))).toBeTruthy();
    expect(sw.props.accessibilityHint).toBeUndefined();
    expect(screen.getByText(pt('protectedMode.off'))).toBeTruthy();
    expect(
      StyleSheet.flatten(screen.getByTestId('protection-switch-wrap').props.style)?.opacity,
    ).toBeUndefined();

    await fireEvent(sw, 'valueChange', true);
    expect(
      StyleSheet.flatten(screen.getByTestId('protection-switch-wrap').props.style).opacity,
    ).toBe(0.55);
    // The row's texts stay at full strength while the request runs.
    const intro = screen.getByText(pt('protectedMode.intro'));
    expect(StyleSheet.flatten(intro.props.style).opacity).toBeUndefined();
    expect(StyleSheet.flatten(intro.parent!.parent!.props.style).opacity).toBeUndefined();
    await act(async () => {
      answer!(await json({ active: true, source: 'manual', activeUntil: null }));
    });
    expect(await screen.findByText(pt('protectedMode.activeManual'))).toBeTruthy();
  });

  it('shows the QR code, loaded with the session', async () => {
    routes();
    await render(<VehicleDetail />);
    const [hero] = await screen.findAllByTestId('decal-image');
    expect(hero!.props.children).toBe(
      `https://api.test/v1/vehicles/${VEHICLE}/decal.svg?k=t1|Bearer ${SESSION}|${pt('portal.qrAlt', { nickname: 'Der Blaue' })}`,
    );
    expect(screen.getByText(pt('decalTest.never'))).toBeTruthy();
  });

  it('NFC stock sticker: serial number and the change-over notice (2026-11-27)', async () => {
    routes({
      [`GET /v1/vehicles/${VEHICLE}`]: () =>
        json(
          vehicle({
            decal: {
              ...vehicle().decal!,
              serial: 'PS-000042',
              changeOver: { oldCodeUntil: '2026-12-11T12:00:00Z' },
            },
          }),
        ),
    });
    await render(<VehicleDetail />);
    expect(await screen.findByLabelText(t('stickerSerial', { serial: 'PS-000042' }))).toBeTruthy();
    expect(screen.getByTestId('sticker-card')).toHaveTextContent('PS-000042');
    expect(screen.getByTestId('change-over')).toBeTruthy();
    expect(screen.getByText(t('changeOverTitle'), { exact: false })).toBeTruthy();
  });

  it('without a stock sticker there is no sticker card and no change-over notice', async () => {
    routes();
    await render(<VehicleDetail />);
    await screen.findAllByTestId('decal-image');
    expect(screen.queryByTestId('sticker-card')).toBeNull();
    expect(screen.queryByTestId('change-over')).toBeNull();
  });

  it('one QR preview; print and share are on „Drucken & bestellen“; the guide is folded (2026-11-29)', async () => {
    routes();
    await render(<VehicleDetail />);
    expect(await screen.findAllByTestId('decal-image')).toHaveLength(1); // one preview only
    // Printing and sharing the PDF moved to the print screen's „Selbst drucken“ (frame 5.4).
    expect(screen.queryByTestId('decal-print')).toBeNull();
    expect(screen.queryByTestId('decal-share')).toBeNull();
    expect(screen.getByLabelText(t('printOrderTitle'))).toBeTruthy();
    expect(screen.queryByText(t('decalGuideStep1'), { exact: false })).toBeNull();
    await fireEvent.press(screen.getByTestId('decal-guide'));
    expect(screen.getByText(`1. ${t('decalGuideStep1')}`)).toBeTruthy();
    expect(screen.queryByTestId('design-open')).toBeNull();
  });

  it('without a code: „Neuen Code erstellen“ (free) brings the QR code back', async () => {
    let current = vehicle({ decal: null });
    routes({
      [`GET /v1/vehicles/${VEHICLE}`]: () => json(current),
      [`POST /v1/vehicles/${VEHICLE}/tokens`]: () => {
        current = vehicle();
        return json(current);
      },
      [`GET /v1/vehicles/${VEHICLE}/new-code`]: () => json(newCode()),
    });
    await render(<VehicleDetail />);
    await fireEvent.press(await screen.findByTestId('new-code'));
    expect(await screen.findByText(t('newCodeDone'))).toBeTruthy();
    expect(screen.getAllByTestId('decal-image')).toHaveLength(1);
    expect(screen.queryByTestId('no-code')).toBeNull();
  });

  it('the free first sticker is the first thing on the screen and opens its order (2026-11-29)', async () => {
    routes({
      [`GET /v1/vehicles/${VEHICLE}/print-options`]: () =>
        json({
          selfPrint: { priceCents: 0 },
          shipped: { priceCents: 0, free: true, welcomePrint: true },
        }),
    });
    await render(<VehicleDetail />);
    expect(await screen.findByText(t('stickerFirstTitle'))).toBeTruthy();
    expect(screen.queryByTestId('sticker-new')).toBeNull();
    await fireEvent.press(screen.getByTestId('sticker-first-go'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/fahrzeug/drucken/[id]',
      params: { id: VEHICLE, bestellen: '1' },
    });
  });

  it('after the free sticker: its order status and a clear button for a new one', async () => {
    routes({
      'GET /v1/orders': () =>
        json({
          orders: [
            {
              id: 'o1',
              status: 'shipped',
              included: true,
              trackingNumber: null,
              createdAt: '2026-11-19T12:00:00Z',
              product: 'uv_vinyl_sticker',
              vehicleId: VEHICLE,
              nickname: 'Der Blaue',
            },
          ],
        }),
    });
    await render(<VehicleDetail />);
    expect(await screen.findByText(t('stickerNewTitle'))).toBeTruthy();
    expect(screen.queryByTestId('sticker-first')).toBeNull();
    expect(screen.getByTestId('sticker-last-order')).toHaveTextContent(pt('order.status_shipped'), {
      exact: false,
    });
    await fireEvent.press(screen.getByTestId('sticker-new-go'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/fahrzeug/drucken/[id]',
      params: { id: VEHICLE, bestellen: '1' },
    });
  });

  it('deleting the vehicle asks first', async () => {
    routes({ [`DELETE /v1/vehicles/${VEHICLE}`]: () => json({ ok: true }) });
    const ask = jest
      .spyOn(Alert, 'alert')
      .mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
    await render(<VehicleDetail />);
    await fireEvent.press((await screen.findAllByLabelText(pt('vehicles.delete'))).at(-1)!);
    expect(ask).toHaveBeenCalledWith(
      pt('vehicles.delete'),
      pt('vehicles.deleteConfirm'),
      expect.any(Array),
    );
    await waitFor(() =>
      expect(
        (global.fetch as jest.Mock).mock.calls.some(
          ([, i]: [string, RequestInit | undefined]) => i?.method === 'DELETE',
        ),
      ).toBe(true),
    );
  });
});

describe('print PDF', () => {
  it('is downloaded with the session, shared, and the temporary file is deleted', async () => {
    api({ [`GET /v1/vehicles/${VEHICLE}/decal.pdf`]: () => json({}) });
    await shareDecalPdf(VEHICLE);
    const [, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(init.headers.authorization).toBe(`Bearer ${SESSION}`);
    expect(Sharing.shareAsync).toHaveBeenCalledWith(mockFiles[0]!.uri, {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
    });
    expect(mockFiles[0]!.deleted).toBe(true);
  });
});

describe('subscription and checkout in the app', () => {
  const texts = {
    immediateStart: { version: 3, text: 'Ich verlange ausdrücklich den sofortigen Beginn.' },
    terms: { version: 2, text: 'Es gelten unsere AGB.' },
    renewalRule: 'Danach monatlich kündbar.',
  };

  it('pays on Stripe inside the app, returns through /app/zurueck and confirms at once', async () => {
    let active = false;
    api({
      'GET /v1/me': () => json(me),
      'GET /v1/billing/subscription': () =>
        json({ subscription: active ? subscription() : null, hadSubscription: false }),
      'GET /v1/billing/invoices': () => json({ invoices: [] }),
      'GET /v1/billing/credit-notes': () => json({ creditNotes: [] }),
      'GET /v1/legal/checkout-texts': () => json(texts),
      'POST /v1/billing/checkout': () =>
        json({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' }),
      'POST /v1/billing/checkout/confirm': () => {
        active = true;
        return json({ status: 'active' });
      },
    });
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
      type: 'success',
      url: 'exp://192.168.178.25:8082/--/zurueck?to=checkout&result=success&session_id=cs_test_1',
    });
    await render(<Plans />);
    const pay = await screen.findByLabelText(t('payButton', { price: euro(1999, 'de') }));
    expect(pay.props.accessibilityState.disabled).toBe(true); // § 312j: only after the declaration
    // Price and term stay visible next to the button (§ 312j BGB): the chosen plan with its price and
    // the term line; the renewal rule word for word one tap away (owner and lawyer 2026-12-20).
    expect(screen.getByText(t('planCardYearlyTitle', { price: euro(1999, 'de') }))).toBeTruthy();
    // PAngV § 6: the VAT line of the former plan header, with the yearly price.
    expect(screen.getByTestId('pay-facts-vat')).toHaveTextContent(
      pt('landing.priceInclVat', { price: euro(1999, 'de') }),
    );
    expect(screen.getByTestId('pay-facts-term')).toHaveTextContent(
      `${pt('checkout.summaryTerm')} · ${t('paywallYearly')}`,
    );
    await fireEvent.press(screen.getByTestId('pay-details'));
    expect(screen.getByText(texts.renewalRule)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pay-details-close'));
    await fireEvent.press(screen.getByLabelText(texts.immediateStart.text));
    await fireEvent.press(screen.getByTestId('pay'));

    await waitFor(() =>
      // After the payment: how to be alerted (push, optional SMS), then the success screen (2026-12-18).
      expect(mockReplace).toHaveBeenCalledWith('/benachrichtigung-einrichten'),
    );
    expect(sent('POST', '/v1/billing/checkout')).toEqual({
      plan: 'standard',
      immediateStart: true,
      immediateStartVersion: 3,
      termsVersion: 2,
      appReturn: 'exp://192.168.178.25:8082/--/zurueck',
    });
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
      'https://checkout.stripe.com/c/pay/cs_test_1',
      'exp://192.168.178.25:8082/--/zurueck',
    );
    expect(sent('POST', '/v1/billing/checkout/confirm')).toEqual({ sessionId: 'cs_test_1' });
  });

  it('a paying customer sees contract, invoices, summary e-mail and the way to cancel', async () => {
    api({
      'GET /v1/me': () => json(me),
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
      'GET /v1/billing/invoices': () =>
        json({
          invoices: [
            {
              id: 'i1',
              number: 'RE-2026-1',
              createdAt: '2026-11-19T12:00:00Z',
              totalCents: 1000,
              pdfUrl: 'https://pay.stripe.com/invoice/x',
            },
          ],
        }),
      'GET /v1/billing/credit-notes': () => json({ creditNotes: [] }),
      'PATCH /v1/me': () => json({ ok: true }),
    });
    await render(<Account />);
    expect(
      await screen.findByText(pt('account.contractNo', { contractNo: 'PS-7K3Q9X2M' })),
    ).toBeTruthy();
    expect(screen.getByText('PS-2026-000042')).toBeTruthy();
    await fireEvent.press(
      screen.getByLabelText(
        pt('account.invoiceLink', { number: 'RE-2026-1', date: new Date('2026-11-19T12:00:00Z') }),
      ),
    );
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://pay.stripe.com/invoice/x');
    await fireEvent.press(screen.getByLabelText(pt('summarySettings.weekly')));
    await waitFor(() => expect(sent('PATCH', '/v1/me')).toEqual({ summaryFrequency: 'weekly' }));
    await fireEvent.press(screen.getByLabelText(t('cancelButton')));
    expect(mockPush).toHaveBeenCalledWith('/kuendigen');
    // After the withdrawal period: only the cancel part of the „Vertrag“ card.
    expect(screen.queryByTestId('withdraw')).toBeNull();
  });

  it('Konto: the plan card comes first; the language is a segmented choice', async () => {
    api({
      'GET /v1/me': () => json(me),
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
      'GET /v1/billing/invoices': () => json({ invoices: [] }),
      'GET /v1/billing/credit-notes': () => json({ creditNotes: [] }),
      'PATCH /v1/me': () => json({ ok: true }),
    });
    const view = await render(<Account />);
    // The plan card comes first (frame 6.2): „ParkShield · Jährlich“ with its status, then invoices.
    expect(await screen.findByText(`${t('planName')} · ${t('planTermYear')}`)).toBeTruthy();
    expect(screen.getAllByRole('header')[0]!.props.children).toBe(
      `${t('planName')} · ${t('planTermYear')}`,
    );
    const root = view.toJSON() as unknown as TreeNode;
    expect(treeIndex(root, 'plan-card')).toBeLessThan(treeIndex(root, 'invoices'));
    // One plan: „ParkShield · Aktiv“ with what it includes; no upgrade, no Plus/Premium.
    expect(screen.getByText(pt('account.statusActive'))).toBeTruthy();
    expect(screen.getByText(t('planIncludes'))).toBeTruthy();
    expect(screen.getByText(t('planF4'))).toBeTruthy();
    expect(screen.queryByText(/Premium|Plus\b|Upgrade/)).toBeNull();
    expect(screen.getByLabelText(pt('account.paymentMethod'))).toBeTruthy();
    const english = screen.getByLabelText('English');
    expect(english.props.accessibilityRole).toBe('radio');
    await fireEvent.press(english);
    await waitFor(() => expect(sent('PATCH', '/v1/me')).toEqual({ preferredLang: 'en' }));
    // The same choice switches the app and is kept on this device (2026-11-22).
    await waitFor(() => expect(lang()).toBe('en'));
    await saveLang('de');
  });

  it('without a plan the subscription screen leads to the plans', async () => {
    api({
      'GET /v1/me': () => json(me),
      'GET /v1/billing/subscription': () => json({ subscription: null, hadSubscription: false }),
      'GET /v1/billing/invoices': () => json({ invoices: [] }),
      'GET /v1/billing/credit-notes': () => json({ creditNotes: [] }),
    });
    await render(<Account />);
    await fireEvent.press(await screen.findByLabelText(t('homeNoPlanCta')));
    expect(mockPush).toHaveBeenCalledWith('/tarif');
  });

  it('after a plan ended it says why instead of „noch kein Abo“ (2026-11-25)', async () => {
    const view = (ended: Record<string, unknown>) =>
      api({
        'GET /v1/me': () => json(me),
        'GET /v1/billing/subscription': () =>
          json({ subscription: null, hadSubscription: true, ended }),
        'GET /v1/billing/invoices': () => json({ invoices: [] }),
        'GET /v1/billing/credit-notes': () => json({ creditNotes: [] }),
      });
    view({
      provider: 'app_store',
      reason: 'moved',
      endedAt: '2026-11-23T23:44:00Z',
      contractNo: null,
    });
    await render(<Account />);
    await screen.findByTestId('sub-ended');
    expect(
      screen.getByText(
        t('endedMoved', { date: longDate('2026-11-23T23:44:00Z'), store: t('storeNameApple') }),
      ),
    ).toBeTruthy();
    expect(screen.queryByText(pt('account.noSubscription'))).toBeNull();
    expect(screen.getByLabelText(t('homeNoPlanCta'))).toBeTruthy();

    view({
      provider: 'stripe',
      reason: 'withdrawn',
      endedAt: '2026-11-23T00:28:00Z',
      contractNo: 'PS-1',
    });
    await render(<Account />);
    expect(
      await screen.findByText(t('endedWithdrawn', { date: longDate('2026-11-23T00:28:00Z') })),
    ).toBeTruthy();
  });

  it('the paywall: yearly or Lifetime, the § 312j facts and one order button; contract texts in a sheet (P7, 2026-12-20)', async () => {
    api({
      'GET /v1/billing/subscription': () => json({ subscription: null, hadSubscription: false }),
      'GET /v1/legal/checkout-texts': () => json(texts),
    });
    const view = await render(<Plans />);
    await screen.findByLabelText(t('payButton', { price: euro(1999, 'de') }));
    expect(t('payButton', { price: euro(1999, 'de') })).toBe(
      `Zahlungspflichtig bestellen – ${euro(1999, 'de')} / Jahr`,
    );
    // Owner and lawyer 2026-12-20: the two plans, the term line, the contract texts, the declaration,
    // then the one button, in this order.
    const root = view.toJSON() as unknown as TreeNode;
    const order = [
      'plan-year',
      'plan-lifetime',
      'pay-facts',
      'pay-details',
      'immediate-start',
      'pay',
    ];
    for (const [i, id] of order.entries()) {
      expect(treeIndex(root, id)).toBeGreaterThanOrEqual(0);
      if (i > 0) expect(treeIndex(root, order[i - 1]!)).toBeLessThan(treeIndex(root, id));
    }
    // The paywall shows its four benefits, not the feature list (the Abo screen keeps the list).
    expect(screen.queryByTestId('plan-features')).toBeNull();
    expect(screen.getByText(t('paywallBenefit1'))).toBeTruthy();
    expect(screen.queryByText(/Premium|Plus\b/)).toBeNull();
    expect(screen.getByText(t('paySecure'))).toBeTruthy();
    // The immediate-start declaration (§ 356 BGB) is kept.
    expect(screen.getByLabelText(texts.immediateStart.text)).toBeTruthy();
    expect(screen.queryByText(pt('checkout.withdrawalLink'))).toBeNull();
    await fireEvent.press(screen.getByTestId('pay-details'));
    expect(screen.getByText(pt('checkout.withdrawalLink'))).toBeTruthy();
  });

  it('CheckoutForm keeps the plan feature list by default (Abo screen)', async () => {
    api({
      'GET /v1/billing/subscription': () => json({ subscription: null, hadSubscription: false }),
      'GET /v1/legal/checkout-texts': () => json(texts),
    });
    await render(<CheckoutForm onPaid={() => undefined} />);
    await screen.findByTestId('pay');
    expect(screen.getByTestId('plan-features')).toBeTruthy();
    for (const k of ['planF1', 'planF7'] as const) expect(screen.getByText(t(k))).toBeTruthy();
  });

  it('Lifetime is the second plan: its facts, the § 312j label on the one button, sends term=lifetime', async () => {
    let body: Record<string, unknown> | null = null;
    api({
      'GET /v1/billing/subscription': () => json({ subscription: null, hadSubscription: false }),
      'GET /v1/legal/checkout-texts': () => json(texts),
      'POST /v1/billing/checkout': (init) => {
        body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return json({ url: 'https://checkout.stripe.com/c/pay/cs_test_life' });
      },
      'POST /v1/billing/checkout/confirm': () => json({ status: 'pending' }),
    });
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({ type: 'cancel' });
    await render(<Plans />);
    const label = t('lifetimePayButton', { price: euro(2999, 'de') });
    expect(label).toBe(`Zahlungspflichtig bestellen – ${euro(2999, 'de')} einmalig`);
    await fireEvent.press(await screen.findByTestId('plan-lifetime'));
    expect(screen.getByText(t('planCardLifetimeTitle', { price: euro(2999, 'de') }))).toBeTruthy();
    expect(screen.getByText(t('planCardLifetimeSub'))).toBeTruthy();
    expect(screen.getByText(t('planCardLifetimeChip'))).toBeTruthy();
    expect(screen.getByTestId('pay').props.accessibilityLabel).toBe(label);
    // Nothing renews, VAT included: said right under the plans.
    expect(screen.getByTestId('pay-facts-term')).toHaveTextContent(t('lifetimeNoRenew'));
    expect(screen.getByTestId('pay-facts-vat')).toHaveTextContent(
      t('lifetimePriceInclVat', { price: euro(2999, 'de') }),
    );
    // Locked until the immediate-start declaration is ticked, like the yearly button.
    expect(screen.getByTestId('pay').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(await screen.findByLabelText(texts.immediateStart.text));
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(body).not.toBeNull());
    expect(body).toMatchObject({ plan: 'standard', term: 'lifetime', immediateStart: true });
  });

  it('a lifetime contract shows „dauerhaft geschützt“ and nothing to cancel', async () => {
    const sub = {
      plan: 'standard' as const,
      status: 'active' as const,
      contractNo: 'PS-LIFE0001',
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      canceledAt: null,
      interval: 'lifetime' as const,
      lifetime: true,
      renewalMode: 'annual' as const,
      withdrawalOpenUntil: null,
      provider: 'stripe' as const,
    };
    await render(
      <>
        <SubscriptionInfo sub={sub} />
        <ContractCard sub={sub} onWithdraw={() => undefined} onCancel={() => undefined} />
      </>,
    );
    expect(screen.getByText(t('lifetimeActive'))).toBeTruthy();
    expect(screen.getByText(t('lifetimeNothingToCancel'))).toBeTruthy();
    expect(screen.queryByTestId('cancel')).toBeNull();
  });

  it('complimentary access: free, nothing to cancel, no withdrawal, no payment method', async () => {
    const sub = {
      plan: 'standard' as const,
      status: 'active' as const,
      contractNo: null,
      currentPeriodEnd: '2027-03-01T22:59:59.000Z',
      cancelAtPeriodEnd: false,
      canceledAt: null,
      interval: 'year' as const,
      renewalMode: 'annual' as const,
      withdrawalOpenUntil: null,
      provider: 'complimentary' as const,
      complimentary: { until: '2027-03-01T22:59:59.000Z' },
    };
    await render(
      <>
        <SubscriptionInfo sub={sub} />
        <ContractCard sub={sub} onWithdraw={() => undefined} onCancel={() => undefined} />
      </>,
    );
    expect(
      screen.getByText(t('complimentaryUntil', { date: longDate('2027-03-01T22:59:59.000Z') })),
    ).toBeTruthy();
    expect(screen.getByText(t('providerComplimentary'))).toBeTruthy();
    expect(screen.getByText(t('complimentaryNothingToCancel'))).toBeTruthy();
    expect(screen.queryByTestId('cancel')).toBeNull();
    expect(screen.queryByTestId('withdraw')).toBeNull();
    expect(
      screen.queryByText(pt('account.renewsOn', { date: new Date('2027-03-01T22:59:59.000Z') })),
    ).toBeNull();
  });

  it('the paywall is skipped for complimentary access: no price, no pay button, on to the car', async () => {
    api({
      'GET /v1/billing/subscription': () =>
        json({
          subscription: {
            plan: 'standard',
            status: 'active',
            provider: 'complimentary',
            complimentary: { until: null },
            interval: 'lifetime',
          },
        }),
      'GET /v1/legal/checkout-texts': () => json(texts),
    });
    await render(<Plans />);
    expect(await screen.findByTestId('complimentary-no-payment')).toBeTruthy();
    expect(screen.queryByTestId('pay')).toBeNull();
    expect(screen.queryByTestId('plan-lifetime')).toBeNull();
    await fireEvent.press(screen.getByTestId('complimentary-continue'));
    expect(mockReplace).toHaveBeenCalledWith({ pathname: '/erfolg', params: { kind: 'free' } });
  });

  it('a cancelled or closed payment page never says „Danke“ (P3)', async () => {
    let confirms = 0;
    api({
      'GET /v1/billing/subscription': () => json({ subscription: null, hadSubscription: false }),
      'GET /v1/legal/checkout-texts': () => json(texts),
      'POST /v1/billing/checkout': () =>
        json({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' }),
      'POST /v1/billing/checkout/confirm': () => {
        confirms += 1;
        return json({ status: 'pending' });
      },
    });
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
      type: 'success',
      url: 'exp://192.168.178.25:8082/--/zurueck?to=checkout&result=canceled',
    });
    await render(<Plans />);
    await fireEvent.press(await screen.findByLabelText(texts.immediateStart.text));
    await fireEvent.press(screen.getByTestId('pay'));
    expect(await screen.findByText(t('payCanceled'))).toBeTruthy();
    expect(confirms).toBe(0);

    // Closed by hand: one quiet check, then the same neutral message.
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({ type: 'cancel' });
    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() => expect(confirms).toBe(1));
    expect(screen.getByText(t('payCanceled'))).toBeTruthy();
    expect(screen.queryByText(pt('account.checkoutSuccess'), { exact: false })).toBeNull();
    expect(screen.queryByText(t('payChecking'))).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('§ 312k: cancelling in the app shows the receipt', async () => {
    api({
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
      'POST /v1/portal/cancellations': () =>
        json({ receivedAt: '2026-11-19T12:00:00Z', endsAt: '2027-11-19T12:00:00Z' }),
    });
    await render(<Cancel />);
    expect(
      await screen.findByText(pt('cancel.signedInHint', { contractNo: 'PS-7K3Q9X2M' })),
    ).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(pt('cancel.submit')));
    expect(await screen.findByText(pt('cancel.receivedTitle'))).toBeTruthy();
    expect(sent('POST', '/v1/portal/cancellations')).toEqual({
      type: 'ordinary',
      effective: 'next',
    });
  });

  it('cancelling keeps the approved § 312k form: „Jetzt kündigen“ is its only button', async () => {
    api({
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
      'POST /v1/portal/cancellations': () =>
        json({ receivedAt: '2026-11-19T12:00:00Z', endsAt: '2027-11-19T12:00:00Z' }),
    });
    await render(<Cancel />);
    await screen.findByText(pt('cancel.signedInHint', { contractNo: 'PS-7K3Q9X2M' }));
    // The approved texts and form (kind, date, confirmation address), then „Jetzt kündigen“.
    expect(screen.getByText(pt('cancel.title'))).toBeTruthy();
    expect(screen.getByText(pt('cancel.intro'))).toBeTruthy();
    expect(screen.getByLabelText(pt('cancel.ordinary'))).toBeTruthy();
    expect(screen.getByLabelText(pt('cancel.dateNext'))).toBeTruthy();
    expect(screen.getByLabelText(pt('cancel.confirmLabel'))).toBeTruthy();
    expect(screen.getByTestId('cancel-submit').props.accessibilityLabel).toBe(pt('cancel.submit'));
    expect(pt('cancel.submit')).toBe('Jetzt kündigen');
    // Nothing added before it (approved layout): no end-date card, no „Abo behalten“ (the header's
    // back arrow stays the way out).
    expect(screen.queryByTestId('cancel-ends')).toBeNull();
    expect(screen.queryByTestId('cancel-keep')).toBeNull();
    expect(screen.queryByText('Abo behalten')).toBeNull();
    expect(screen.queryByText(/Ihr Schutz läuft bis/i)).toBeNull();
    await fireEvent.press(screen.getByLabelText(pt('cancel.dateOn')));
    expect(screen.getByLabelText(pt('cancel.dateValue'))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(pt('cancel.dateNext')));
    await fireEvent.press(screen.getByTestId('cancel-submit'));
    expect(await screen.findByText(pt('cancel.receivedTitle'))).toBeTruthy();
    expect(sent('POST', '/v1/portal/cancellations')).toEqual({
      type: 'ordinary',
      effective: 'next',
    });
  });

  it('the cancellation receipt can be printed and saved as a PDF (QA 2026-11-25)', async () => {
    api({
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
      'POST /v1/portal/cancellations': () =>
        json({ receivedAt: '2026-11-19T12:00:00Z', endsAt: '2027-11-19T12:00:00Z' }),
    });
    await render(<Cancel />);
    await screen.findByText(pt('cancel.signedInHint', { contractNo: 'PS-7K3Q9X2M' }));
    await fireEvent.press(screen.getByLabelText(pt('cancel.submit')));
    await screen.findByText(pt('cancel.receivedTitle'));

    await fireEvent.press(screen.getByLabelText(pt('cancel.print')));
    await waitFor(() => expect(Print.printAsync).toHaveBeenCalledTimes(1));
    const { html } = (Print.printAsync as jest.Mock).mock.calls[0][0] as { html: string };
    expect(html).toContain(pt('cancel.receivedTitle'));
    expect(html).toContain(
      pt('cancel.endsText', { date: new Date('2027-11-19T12:00:00Z') }).replace(/'/g, '&#39;'),
    );

    await fireEvent.press(screen.getByLabelText(t('receiptSavePdf')));
    await waitFor(() =>
      expect(Sharing.shareAsync).toHaveBeenCalledWith('file:///cache/receipt.pdf', {
        mimeType: 'application/pdf',
        UTI: 'com.adobe.pdf',
      }),
    );
    expect(Print.printToFileAsync).toHaveBeenCalledWith({
      html: expect.stringContaining(pt('cancel.receivedTitle')),
    });
  });

  it('the hint under the pay buttons goes once the box is ticked, leaving no gap; locked while paying', async () => {
    api({
      'GET /v1/billing/subscription': () => json({ subscription: null, hadSubscription: false }),
      'GET /v1/legal/checkout-texts': () => json(texts),
      'POST /v1/billing/checkout': () =>
        json({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' }),
    });
    // The payment page stays open: the checkout is still running.
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockReturnValue(new Promise(() => undefined));
    await render(<Plans />);
    const box = await screen.findByTestId('immediate-start');
    expect(screen.getByText(pt('checkout.immediateRequired'))).toBeTruthy();
    await fireEvent.press(box);
    // Simulator screen test 2026-12-20 (D3): gone, with no empty block of its height left in the
    // card. It is the card's last line, under the buttons, so nothing above it moves.
    expect(screen.queryByTestId('immediate-required', { includeHiddenElements: true })).toBeNull();
    expect(
      screen.queryByText(pt('checkout.immediateRequired'), { includeHiddenElements: true }),
    ).toBeNull();

    await fireEvent.press(screen.getByTestId('pay'));
    await waitFor(() =>
      expect(screen.getByTestId('immediate-start').props.accessibilityState).toMatchObject({
        checked: true,
        disabled: true,
      }),
    );
    await fireEvent.press(screen.getByTestId('immediate-start'));
    expect(screen.getByTestId('immediate-start').props.accessibilityState.checked).toBe(true);
  });
});

describe('my data', () => {
  it('export needs a fresh sign-in; deletion needs the confirmation', async () => {
    api({
      'GET /v1/portal/documents': () => json({ welcomeLetter: false }),
      'POST /v1/me/export': () => json({ error: 'reauth_required', minutes: 15 }, 403),
      'DELETE /v1/me': () => json({ deletionDueAt: '2026-11-20T12:00:00Z' }),
    });
    await render(<Privacy />);
    await fireEvent.press(
      await screen.findByLabelText(`${pt('privacy.exportJson')}, ${t('dataExportText')}`),
    );
    expect(await screen.findByText(pt('privacy.reauth', { minutes: 15 }))).toBeTruthy();

    const del = screen.getByLabelText(pt('privacy.deleteButton'));
    expect(del.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText(pt('privacy.deleteConfirm')));
    await fireEvent.press(screen.getByLabelText(pt('privacy.deleteButton')));
    expect(
      await screen.findByText(
        pt('privacy.deleteRequested', { date: new Date('2026-11-20T12:00:00Z') }),
      ),
    ).toBeTruthy();
  });
});

describe('history', () => {
  it('blocks a sender with a reason', async () => {
    api({
      'GET /v1/alerts': () =>
        json({
          alerts: [
            {
              id: 'a1',
              vehicle: { id: VEHICLE, nickname: 'Der Blaue' },
              type: { code: 'custom', de: 'Eigene Nachricht', en: 'Custom message' },
              severity: 'normal',
              isTest: false,
              status: 'delivered',
              ownerReply: null,
              createdAt: '2026-11-19T12:00:00Z',
              message: 'Bitte Auto umparken',
              muted: null,
              deliveries: [],
              reported: false,
              canBlock: true,
              hiddenContent: false,
              verifiedSender: false,
            },
          ],
        }),
      'POST /v1/alerts/a1/report': () =>
        json({ blocked: true, phoneBanned: false, protectedMode: false }),
    });
    await render(<History />);
    expect(
      await screen.findByText(pt('history.message', { message: 'Bitte Auto umparken' })),
    ).toBeTruthy();
    // The car's name in the language's quotes (German „…“; English “…”, see the alert screen).
    expect(screen.getByText('Eigene Nachricht · „Der Blaue“')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(pt('history.report')));
    await fireEvent.press(screen.getByLabelText(pt('history.reason_spam')));
    await fireEvent.press(screen.getByLabelText(pt('history.reportSend')));
    expect(
      await screen.findByText(pt('history.reportedBlocked', { nickname: 'Der Blaue' })),
    ).toBeTruthy();
    expect(sent('POST', '/v1/alerts/a1/report')).toEqual({ reason: 'spam' });
  });
});

describe('„Vertrag“ card (§ 356a BGB)', () => {
  const now = new Date('2026-11-25T12:00:00Z');
  const show = (over: Partial<SubscriptionSummary>) => {
    const onWithdraw = jest.fn();
    const onCancel = jest.fn();
    return {
      onWithdraw,
      onCancel,
      view: render(
        <ContractCard
          sub={subscription(over)}
          onWithdraw={onWithdraw}
          onCancel={onCancel}
          now={now}
        />,
      ),
    };
  };

  it('during the withdrawal period: withdrawal with its date and button, then the cancel part', async () => {
    const { onWithdraw, onCancel, view } = show({ withdrawalOpenUntil: '2026-12-03T12:00:00Z' });
    await view;
    expect(
      screen.getByText(t('withdrawUntil', { date: longDate('2026-12-03T12:00:00Z', 'de') })),
    ).toBeTruthy();
    // As visible as „Vertrag hier kündigen“: same button style.
    const withdraw = screen.getByTestId('withdraw');
    const cancel = screen.getByTestId('cancel');
    expect(withdraw.props.accessibilityLabel).toBe(t('withdrawButton'));
    expect(withdraw.props.style).toEqual(cancel.props.style);
    await fireEvent.press(withdraw);
    expect(onWithdraw).toHaveBeenCalled();
    await fireEvent.press(cancel);
    expect(onCancel).toHaveBeenCalled();
    expect(screen.getByText(t('contractTitle'))).toBeTruthy();
  });

  it('after the period only „Kündigen“ remains (also when the date has just passed)', async () => {
    await show({ withdrawalOpenUntil: null }).view;
    expect(screen.queryByTestId('withdraw')).toBeNull();
    expect(screen.getByTestId('cancel')).toBeTruthy();
    await show({ withdrawalOpenUntil: '2026-11-20T12:00:00Z' }).view;
    expect(screen.queryByTestId('withdraw')).toBeNull();
  });
});

describe('store subscriptions (App Store / Google Play)', () => {
  const now = new Date('2026-11-25T12:00:00Z');

  it('„Vertrag hier kündigen“ opens the store management, „Vertrag widerrufen“ stays', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const onCancel = jest.fn();
    const onWithdraw = jest.fn();
    await render(
      <ContractCard
        sub={subscription({
          provider: 'app_store',
          managementUrl: null,
          refundRoute: 'apple',
          withdrawalOpenUntil: '2026-12-03T12:00:00Z',
        })}
        onWithdraw={onWithdraw}
        onCancel={onCancel}
        now={now}
      />,
    );
    expect(screen.getByText(t('storeManageText', { store: 'Apple' }))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('cancel'));
    expect(open).toHaveBeenCalledWith('https://apps.apple.com/account/subscriptions');
    expect(onCancel).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('withdraw'));
    expect(onWithdraw).toHaveBeenCalled();
    open.mockRestore();
  });

  it('the paywall shows the sticker value and notice, and no purchase while a subscription is live', async () => {
    api({
      'GET /v1/me': () => json(me),
      'GET /v1/billing/subscription': () =>
        json({ subscription: subscription({ provider: 'play_store' }), hadSubscription: false }),
      'GET /v1/legal/checkout-texts': () =>
        json({
          immediateStart: { version: 3, text: 'Ich verlange ausdrücklich den sofortigen Beginn.' },
          terms: { version: 2, text: 'Es gelten unsere AGB.' },
          renewalRule: 'Jährlich.',
        }),
    });
    await render(<Plans />);
    expect(await screen.findByTestId('already-subscribed')).toBeTruthy();
    expect(screen.getByText(t('providerPlayStore'))).toBeTruthy();
    expect(screen.queryByTestId('pay')).toBeNull();
  });

  it('a Google Play subscription on pause: „In Google Play fortsetzen“ instead of a purchase', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    api({
      'GET /v1/me': () => json(me),
      'GET /v1/billing/subscription': () =>
        json({
          subscription: null,
          hadSubscription: true,
          paused: {
            provider: 'play_store',
            pausedUntil: '2027-01-15T00:00:00Z',
            contractNo: 'PS-ABCD1234',
            managementUrl: 'https://play.google.com/store/account/subscriptions',
          },
        }),
      'GET /v1/legal/checkout-texts': () =>
        json({
          immediateStart: { version: 3, text: 'Ich verlange ausdrücklich den sofortigen Beginn.' },
          terms: { version: 2, text: 'Es gelten unsere AGB.' },
          renewalRule: 'Jährlich.',
        }),
    });
    await render(<Plans />);
    expect(await screen.findByTestId('subscription-paused')).toBeTruthy();
    expect(screen.getByText(pt('account.pausedTitle'))).toBeTruthy();
    expect(screen.queryByTestId('pay')).toBeNull();
    await fireEvent.press(screen.getByText(pt('account.pausedResume')));
    expect(open).toHaveBeenCalledWith('https://play.google.com/store/account/subscriptions');
    open.mockRestore();
  });

  it('the Stripe fallback paywall shows the price breakdown and the sticker notice', async () => {
    api({
      'GET /v1/me': () => json(me),
      'GET /v1/billing/subscription': () => json({ subscription: null, hadSubscription: false }),
      'GET /v1/legal/checkout-texts': () =>
        json({
          immediateStart: { version: 3, text: 'Ich verlange ausdrücklich den sofortigen Beginn.' },
          terms: { version: 2, text: 'Es gelten unsere AGB.' },
          renewalRule: 'Jährlich.',
        }),
    });
    await render(<Plans />);
    // In the contract sheet since 2026-12-20 (owner and lawyer), word for word.
    await fireEvent.press(await screen.findByTestId('pay-details'));
    expect(
      await screen.findByText(
        'Im Preis enthalten: Aufkleber mit QR-Code und NFC-Chip inkl. Versand im Wert von 3,00 €.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Hinweis: Bei einem Widerruf des Abos behalten wir den Wert des bereits versandten Aufklebers ein. Ihr Widerrufsrecht für das Abo bleibt bestehen.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('restore')).toBeNull(); // no store in tests (no key)
  });
});

describe('print options', () => {
  const order = {
    id: 'o1',
    status: 'paid',
    included: true,
    trackingNumber: null,
    createdAt: '2026-11-19T12:00:00Z',
    product: 'uv_vinyl_sticker',
    vehicleId: VEHICLE,
    nickname: 'Der Blaue',
  };
  const routes = (shipped: object, over: Record<string, Handler> = {}, extra: object = {}) =>
    api({
      [`GET /v1/vehicles/${VEHICLE}`]: () => json(vehicle()),
      [`GET /v1/vehicles/${VEHICLE}/print-options`]: () =>
        json({
          selfPrint: { priceCents: 0 },
          shipped,
          personalization: { label: 'Der Blaue', labelValid: true, template: 'classic', cta: 'x' },
          addressPrefill: null,
          ...extra,
        }),
      'GET /v1/orders': () => json({ orders: [] }),
      ...over,
    });
  /** „Weiter zur Bestätigung“, then the address in the one confirmation step (B1). */
  const address = async () => {
    await fireEvent.press(await screen.findByTestId('ship-start'));
    await fireEvent.changeText(await screen.findByLabelText(pt('order.name')), 'Kim Muster');
    await fireEvent.changeText(screen.getByLabelText(pt('order.line1')), 'Hauptstraße 1');
    await fireEvent.changeText(screen.getByLabelText(pt('order.postalCode')), '50667');
    await fireEvent.changeText(screen.getByLabelText(pt('order.city')), 'Köln');
  };

  it('a free trial sells no sticker, only self-printing (2027-01-01)', async () => {
    routes({ priceCents: 300, free: false, welcomePrint: false, trial: true });
    await render(<PrintScreen />);
    expect(await screen.findByText(t('trialStickerText'))).toBeTruthy();
    expect(screen.queryByTestId('ship-start')).toBeNull();
    expect(screen.queryByTestId('print-ship')).toBeNull();
    expect(screen.getByTestId('print-self')).toBeTruthy();
  });

  it('the order comes first, self-printing below it (2026-11-29)', async () => {
    routes({ priceCents: 0, free: true, welcomePrint: true });
    await render(<PrintScreen />);
    await screen.findByText(t('printShipTitle'));
    expect(screen.getAllByTestId(/^print-(ship|self)$/).map((n) => n.props.testID)).toEqual([
      'print-ship',
      'print-self',
    ]);
  });

  it('shows the price on each option: self-print free, the welcome print free', async () => {
    routes({ priceCents: 0, free: true, welcomePrint: true });
    await render(<PrintScreen />);
    expect(await screen.findByText(t('printSelfTitle'))).toBeTruthy();
    expect(t('printSelfTitle')).toBe('Selbst drucken – kostenlos');
    expect(screen.getByText(t('printPaper'))).toBeTruthy();
    expect(screen.getByText(t('printShipTitle'))).toBeTruthy();
    expect(screen.getByText('kostenlos (Willkommensdruck)')).toBeTruthy();
    // Nothing is ordered before the confirmation step.
    expect(screen.queryByLabelText(t('printConfirmFree'))).toBeNull();
    await fireEvent.press(screen.getByTestId('ship-start'));
    expect(await screen.findByLabelText(t('printConfirmFree'))).toBeTruthy();
    expect(screen.getByText(t('printConfirmLabel', { label: 'Der Blaue' }))).toBeTruthy();
    expect(screen.getByText(t('printPersonalNotice'))).toBeTruthy();
    expect(t('printPersonalNotice')).toBe(
      'Bei einem Widerruf des Abos behalten wir den Wert des versandten Aufklebers ein.',
    );
    // One design for every decal (2026-11-29).
    expect(screen.queryByTestId('ship-design')).toBeNull();
  });

  it('complimentary access: the free print without the withdrawal notice (nothing to withdraw)', async () => {
    routes(
      { priceCents: 0, free: true, welcomePrint: true },
      {
        'GET /v1/billing/subscription': () =>
          json({ subscription: { status: 'active', provider: 'complimentary' } }),
      },
    );
    await render(<PrintScreen />);
    expect(await screen.findByText('kostenlos (Willkommensdruck)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ship-start'));
    expect(await screen.findByLabelText(t('printConfirmFree'))).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('ship-notice')).toBeNull());
  });

  it('stock sticker: the confirmation shows the generic sticker and the new code, no name or design', async () => {
    routes({ priceCents: 0, free: true, welcomePrint: true, stock: true });
    await render(<PrintScreen />);
    await fireEvent.press(await screen.findByTestId('ship-start'));
    expect(await screen.findByText(t('printConfirmIntro'))).toBeTruthy();
    expect(screen.getByTestId('ship-new-code')).toBeTruthy();
    expect(screen.queryByText(t('printConfirmLabel', { label: 'Der Blaue' }))).toBeNull();
    expect(screen.queryByTestId('ship-design')).toBeNull();
    expect(screen.queryByTestId('ship-preview')).toBeNull();
  });

  it('stock sticker with the car’s own code (2026-12-21): same code plus chip, no new-code notice', async () => {
    routes({ priceCents: 0, free: true, welcomePrint: true, stock: true, sameCode: true });
    await render(<PrintScreen />);
    await fireEvent.press(await screen.findByTestId('ship-start'));
    expect(await screen.findByText(t('printConfirmSameCode'))).toBeTruthy();
    expect(screen.queryByTestId('ship-new-code')).toBeNull();
  });

  it('prefills the address and blocks the order while the vehicle label cannot be printed', async () => {
    routes(
      { priceCents: 0, free: true, welcomePrint: true },
      {},
      {
        personalization: { label: 'X', labelValid: false, template: 'classic', cta: 'x' },
        addressPrefill: {
          name: 'Kim Muster',
          line1: 'Hauptstraße 1',
          postalCode: '50667',
          city: 'Köln',
          country: 'DE',
        },
      },
    );
    await render(<PrintScreen />);
    await fireEvent.press(await screen.findByTestId('ship-start'));
    expect(await screen.findByDisplayValue('Kim Muster')).toBeTruthy();
    expect(screen.getByText(t('printLabelInvalid', { label: 'X' }))).toBeTruthy();
    expect(screen.getByTestId('ship-edit-name')).toBeTruthy();
    expect(screen.getByTestId('address-submit').props.accessibilityState.disabled).toBe(true);
  });

  it('the free welcome print is ordered without a payment page', async () => {
    routes(
      { priceCents: 0, free: true, welcomePrint: true },
      {
        [`POST /v1/vehicles/${VEHICLE}/order-print`]: () =>
          json({ id: 'o1', url: 'https://park-shield.de/konto', free: true }),
      },
    );
    await render(<PrintScreen />);
    await address();
    await fireEvent.press(screen.getByLabelText(t('printConfirmFree')));
    expect(await screen.findByText(t('printShipDone'))).toBeTruthy();
    expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
    expect(sent('POST', '/order-print')).toEqual({
      address: {
        name: 'Kim Muster',
        line1: 'Hauptstraße 1',
        postalCode: '50667',
        city: 'Köln',
        country: 'DE',
      },
      personalizationConfirmed: true,
      appReturn: 'exp://192.168.178.25:8082/--/zurueck',
    });
  });

  it('after the welcome print: 3 € one-time, paid on Stripe inside the app', async () => {
    routes(
      { priceCents: 300, free: false, welcomePrint: false },
      {
        [`POST /v1/vehicles/${VEHICLE}/order-print`]: () =>
          json({ url: 'https://checkout.stripe.com/c/pay/cs_print', free: false }),
        'GET /v1/orders': () => json({ orders: [order] }),
      },
    );
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
      type: 'success',
      url: 'exp://192.168.178.25:8082/--/zurueck?to=order&result=success',
    });
    await render(<PrintScreen />);
    const price = euro(300, 'de');
    expect(await screen.findByText(t('printShipPrice', { price }))).toBeTruthy();
    expect(t('printShipPrice', { price })).toBe(`${price} einmalig inkl. MwSt.`);
    await address();
    await fireEvent.press(screen.getByLabelText(t('printConfirmPaid', { price: '3 €' })));
    expect(t('printConfirmPaid', { price: '3 €' })).toBe('3 € bezahlen und zusenden');
    expect(await screen.findByText(t('printShipDone'))).toBeTruthy();
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
      'https://checkout.stripe.com/c/pay/cs_print',
      'exp://192.168.178.25:8082/--/zurueck',
    );
  });

  it('self-print files (PNG) are downloaded with the session and shared', async () => {
    routes(
      { priceCents: 300, free: false, welcomePrint: false },
      { [`GET /v1/vehicles/${VEHICLE}/decal.png`]: () => json({}) },
    );
    await render(<PrintScreen />);
    expect((await screen.findByTestId('self-pdf')).props.accessibilityLabel).toBe(t('printPdf'));
    await fireEvent.press(await screen.findByTestId('self-png'));
    await waitFor(() =>
      expect(Sharing.shareAsync).toHaveBeenCalledWith(mockFiles[0]!.uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
      }),
    );
    expect(mockFiles[0]!.deleted).toBe(true);
  });

  it('without a code: nothing to print until a new code exists', async () => {
    routes(
      { priceCents: 300, free: false, welcomePrint: false },
      { [`GET /v1/vehicles/${VEHICLE}`]: () => json(vehicle({ decal: null })) },
    );
    await render(<PrintScreen />);
    expect(await screen.findByText(t('noCodeTitle'))).toBeTruthy();
    expect(screen.queryByTestId('self-print')).toBeNull();
    expect(screen.queryByText(t('printShipTitle'))).toBeNull();
  });
});

describe('notification settings', () => {
  const channels = (over: object = {}) => ({
    order: ['native_push', 'webpush', 'email', 'sms'],
    email: { address: 'kim@example.de' },
    push: { publicKey: 'x', devices: [] },
    app: {
      devices: [
        { id: 'd1', platform: 'ios', appVersion: '1.0.0', lastSeenAt: '2026-11-20T12:00:00Z' },
      ],
    },
    sms: { phone: '+49 ••• 4567', verifiedAt: '2026-11-19T12:00:00Z', enabled: true },
    available: { sms: true },
    ...over,
  });
  const routes = (c: object, usage: object = { sms: { used: 2, limit: 20, capReached: false } }) =>
    api({
      'GET /v1/channels': () => json(c),
      'GET /v1/me/usage': () => json(usage),
      'GET /v1/quiet-hours': () => json({ timezone: 'Europe/Berlin', rules: [] }),
    });

  it('only push, the verified number and quiet hours; no e-mail, browser push or channel order', async () => {
    routes(channels());
    await render(<Notifications />);
    expect(await screen.findByText('+49 ••• 4567')).toBeTruthy();
    expect(screen.getByText(t('phoneVerified'))).toBeTruthy();
    expect(screen.getByText(t('phoneSmsRule'))).toBeTruthy();
    expect(screen.getByText(t('appPushTitle'))).toBeTruthy();
    expect(screen.getByText(pt('quiet.title'))).toBeTruthy();
    expect(screen.getByText(t('quietSmsNote'))).toBeTruthy();
    expect(screen.queryByText(/Reihenfolge|Browser|E-Mail-Adresse|kim@example\.de/)).toBeNull();
    expect(screen.queryByText(/WhatsApp/)).toBeNull();
    // The system settings are always one tap away.
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await fireEvent.press(screen.getByTestId('open-settings'));
    expect(open).toHaveBeenCalled();
  });

  it('no device registered: the warning about the SMS after 30 minutes', async () => {
    routes(channels({ app: { devices: [] } }));
    await render(<Notifications />);
    expect(await screen.findByText(t('pushOffWarning'))).toBeTruthy();
  });

  it('the number can be changed (new code) and removed (optional since 2026-12-18); the SMS cap is shown', async () => {
    routes(channels(), { sms: { used: 20, limit: 20, capReached: true } });
    await render(<Notifications />);
    expect(await screen.findByTestId('sms-cap')).toBeTruthy();
    expect(screen.getByTestId('phone-remove')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('phone-change'));
    expect(screen.getByText(t('phoneChangeHint'))).toBeTruthy();
    expect(screen.getByTestId('phone')).toBeTruthy();
    expect(
      (global.fetch as jest.Mock).mock.calls.some(
        ([, i]: [string, RequestInit | undefined]) => i?.method === 'DELETE',
      ),
    ).toBe(false);
  });
});

describe('new code (2026-11-24): free once a year, 3 € with the printed decal, 10-day wait', () => {
  const vehicleRoutes = (code: object, over: Record<string, Handler> = {}, decal = true) =>
    api({
      [`GET /v1/vehicles/${VEHICLE}`]: () => json(decal ? vehicle() : vehicle({ decal: null })),
      [`GET /v1/vehicles/${VEHICLE}/print-options`]: () =>
        json({
          selfPrint: { priceCents: 0 },
          shipped: { priceCents: 300, free: false, welcomePrint: false },
          personalization: {
            label: 'Der Blaue',
            labelValid: true,
            template: 'classic',
            cta: 'Bitte scannen bei Problemen',
          },
          addressPrefill: {
            name: 'Kim Muster',
            line1: 'Hauptstraße 1',
            postalCode: '50667',
            city: 'Köln',
            country: 'DE',
          },
        }),
      [`GET /v1/vehicles/${VEHICLE}/mode`]: () => json({ mode: null }),
      [`GET /v1/vehicles/${VEHICLE}/protection`]: () =>
        json({ active: false, source: null, activeUntil: null }),
      [`GET /v1/vehicles/${VEHICLE}/new-code`]: () => json(code),
      ...over,
    });

  it('texts say it exactly (German)', () => {
    // The free new code follows the action's own label („Code sperren“ on the vehicle page).
    expect(t('newCodeFreeInfo')).toBe(
      `Nach „${t('revokeRow')}“ ist ein neuer Code einmal pro Vertragsjahr kostenlos.`,
    );
    // One label wherever the PDF goes to the share sheet (print screen and paid new code).
    expect(t('printPdf')).toBe('PDF teilen oder sichern');
    expect(t('newCodeFree')).toBe('Neuen Code erstellen (kostenlos)');
    expect(t('newCodePaid', { price: '3 €' })).toBe('Neuer Code + gedruckter Aufkleber (3 €)');
    expect(t('newCodeLimit', { days: 10 })).toBe(
      'Ein neuer Code ist höchstens alle 10 Tage möglich.',
    );
    expect(t('newCodeWait', { date: '4. Dezember 2026' })).toBe(
      'Ein neuer Code ist ab dem 4. Dezember 2026 möglich.',
    );
  });

  it('with an active code: only the 3 € option, the hint, and it opens the paid screen', async () => {
    vehicleRoutes(newCode({ freeAvailable: false, hasActiveCode: true, reason: 'code_active' }));
    await render(<VehicleDetail />);
    expect(await screen.findByText(t('newCodeTitle'))).toBeTruthy();
    expect(screen.getByText(t('newCodeActiveInfo'))).toBeTruthy();
    expect(screen.getByText(t('newCodeLimit', { days: 10 }))).toBeTruthy();
    expect(screen.queryByTestId('new-code')).toBeNull();
    await fireEvent.press(screen.getByLabelText(t('newCodePaid', { price: '3 €' })));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/fahrzeug/neuer-code/[id]',
      params: { id: VEHICLE },
    });
  });

  it('within the 10 days: the buttons are off and the exact date is shown (German time)', async () => {
    vehicleRoutes(
      newCode({
        freeAvailable: false,
        paidAvailable: false,
        reason: 'cooldown',
        // 23:30 UTC on 3 Dec = 00:30 on 4 Dec in Germany.
        nextEligibleAt: '2026-12-03T23:30:00Z',
      }),
      {},
      false,
    );
    await render(<VehicleDetail />);
    expect(await screen.findByText(t('newCodeWait', { date: '4. Dezember 2026' }))).toBeTruthy();
    const free = screen.getByTestId('new-code');
    expect(free.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(free);
    const posts = (global.fetch as jest.Mock).mock.calls.filter(
      ([, i]: [string, RequestInit | undefined]) => i?.method === 'POST',
    );
    expect(posts).toHaveLength(0);
  });

  it('the free code of this contract year is used: the 3 € option instead', async () => {
    vehicleRoutes(newCode({ freeAvailable: false, freeUsed: 1, reason: 'free_used' }), {}, false);
    await render(<VehicleDetail />);
    expect(await screen.findByTestId('new-code-free-used')).toBeTruthy();
    expect(screen.queryByTestId('new-code')).toBeNull();
    expect(screen.getByTestId('new-code-paid')).toBeTruthy();
  });

  it('pays 3 € on Stripe inside the app, then shows the new code with print and PDF', async () => {
    let current = vehicle();
    vehicleRoutes(newCode({ freeAvailable: false, hasActiveCode: true, reason: 'code_active' }), {
      [`GET /v1/vehicles/${VEHICLE}`]: () => json(current),
      [`POST /v1/vehicles/${VEHICLE}/new-code/order`]: () => {
        // The payment webhook issues the new code on the server.
        current = vehicle({ decal: { ...vehicle().decal!, tokenId: 't2', codeHint: 'ZZ99' } });
        return json({ id: 'o9', url: 'https://checkout.stripe.com/c/pay/cs_new_code' });
      },
    });
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
      type: 'success',
      url: 'exp://192.168.178.25:8082/--/zurueck?to=order&result=success',
    });
    await render(<PaidNewCode />);
    expect(await screen.findByText(t('newCodePaidTitle'))).toBeTruthy();
    expect(screen.getByText('3 €')).toBeTruthy();
    expect(screen.getByText(t('printPersonalNotice'))).toBeTruthy();
    expect(await screen.findByDisplayValue('Kim Muster')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(t('printConfirmPaid', { price: '3 €' })));
    expect(await screen.findByTestId('new-code-done')).toBeTruthy();
    expect(screen.getByText(t('newCodePaidDone'))).toBeTruthy();
    expect(screen.getByTestId('new-code-print')).toBeTruthy();
    expect(screen.getByTestId('new-code-pdf').props.accessibilityLabel).toBe(t('printPdf'));
    expect(sent('POST', '/new-code/order')).toEqual({
      address: {
        name: 'Kim Muster',
        line1: 'Hauptstraße 1',
        postalCode: '50667',
        city: 'Köln',
        country: 'DE',
      },
      personalizationConfirmed: true,
      appReturn: 'exp://192.168.178.25:8082/--/zurueck',
    });
    expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith(
      'https://checkout.stripe.com/c/pay/cs_new_code',
      'exp://192.168.178.25:8082/--/zurueck',
    );
  });

  it('the paid screen within the wait: the date, no address form, no payment page', async () => {
    vehicleRoutes(
      newCode({
        freeAvailable: false,
        paidAvailable: false,
        hasActiveCode: true,
        reason: 'cooldown',
        nextEligibleAt: '2026-12-04T09:00:00Z',
      }),
    );
    await render(<PaidNewCode />);
    expect(await screen.findByTestId('new-code-paid-wait')).toBeTruthy();
    expect(screen.getByText(t('newCodeWait', { date: '4. Dezember 2026' }))).toBeTruthy();
    expect(screen.queryByLabelText(t('printConfirmPaid', { price: '3 €' }))).toBeNull();
    expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
  });

  it('„Tarif und Rechnungen“ lists the 3 € purchases', async () => {
    api({
      'GET /v1/me': () => json(me),
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
      'GET /v1/billing/invoices': () => json({ invoices: [] }),
      'GET /v1/billing/credit-notes': () => json({ creditNotes: [] }),
      'GET /v1/orders': () =>
        json({
          orders: [
            {
              id: 'o2',
              status: 'in_production',
              included: false,
              totalCents: 300,
              paidPrint: true,
              newCode: true,
              trackingNumber: null,
              createdAt: '2026-11-24T10:00:00Z',
              product: 'uv_vinyl_sticker',
              vehicleId: VEHICLE,
              nickname: 'Der Blaue',
            },
            {
              id: 'o1',
              status: 'delivered',
              included: true,
              totalCents: 0,
              paidPrint: false,
              newCode: false,
              trackingNumber: null,
              createdAt: '2026-11-19T10:00:00Z',
              product: 'uv_vinyl_sticker',
              vehicleId: VEHICLE,
              nickname: 'Der Blaue',
            },
          ],
        }),
    });
    await render(<Account />);
    expect(await screen.findByText(t('purchasesTitle'))).toBeTruthy();
    expect(
      screen.getByText(
        t('purchaseLine', {
          what: t('purchaseNewCode'),
          date: '24.11.2026',
          price: euro(300, 'de'),
        }),
      ),
    ).toBeTruthy();
    // The free welcome print is no purchase.
    expect(screen.queryAllByText(new RegExp(`^${t('purchasePrint')} ·`))).toHaveLength(0);
  });
});

describe('„Aufkleber einrichten“ in the app (moved from the website, 2026-11-24)', () => {
  it('reads the code from the set-up link', () => {
    expect(claimCodeFromLink('https://park-shield.de/app/aktivieren#c=K7QX4M2R9T')).toBe(
      'K7QX4M2R9T',
    );
    expect(claimCodeFromLink('parkshield://aktivieren#c=K7QX4M2R9T')).toBe('K7QX4M2R9T');
    expect(claimCodeFromLink('https://park-shield.de/app/aktivieren')).toBeNull();
  });

  it('checks the code, shows the partner and puts the decal on the vehicle', async () => {
    api({
      'GET /v1/claim/K7QX4M2R9T': () => json({ partner: 'HV Süd', promoCode: null }),
      'GET /v1/billing/subscription': () => json({ subscription: subscription() }),
      'GET /v1/vehicles': () => json({ vehicles: [vehicle()] }),
      [`POST /v1/vehicles/${VEHICLE}/claim`]: () => json(vehicle()),
    });
    await render(<Claim />);
    await fireEvent.changeText(screen.getByTestId('claim-code'), 'K7QX4M2R9T');
    await fireEvent.press(screen.getByTestId('claim-check'));
    expect(await screen.findByText(pt('claim.fromPartner', { partner: 'HV Süd' }))).toBeTruthy();
    await fireEvent.press(await screen.findByTestId('claim-submit'));
    expect(await screen.findByTestId('claim-done')).toBeTruthy();
    expect(sent('POST', `/v1/vehicles/${VEHICLE}/claim`)).toEqual({ code: 'K7QX4M2R9T' });
    expect(pt('claim.subscribeFirst')).not.toMatch(/Plus/);
  });

  it('an unknown code says so; without a plan it leads to the plan first', async () => {
    api({
      'GET /v1/claim/FALSCH1234': () => json({ error: 'code_not_claimable' }, 404),
    });
    await render(<Claim />);
    await fireEvent.changeText(screen.getByTestId('claim-code'), 'FALSCH1234');
    await fireEvent.press(screen.getByTestId('claim-check'));
    expect(await screen.findByText(pt('claim.invalid'))).toBeTruthy();

    api({
      'GET /v1/claim/K7QX4M2R9T': () => json({ partner: null, promoCode: null }),
      'GET /v1/billing/subscription': () => json({ subscription: null }),
      'GET /v1/vehicles': () => json({ vehicles: [] }),
    });
    await fireEvent.changeText(screen.getByTestId('claim-code'), 'K7QX4M2R9T');
    await fireEvent.press(screen.getByTestId('claim-check'));
    await fireEvent.press(await screen.findByLabelText(pt('claim.subscribe')));
    expect(mockPush).toHaveBeenCalledWith('/tarif');
  });
});

describe('owner recordings 2026-12-20', () => {
  const texts = {
    immediateStart: { version: 3, text: 'Ich verlange ausdrücklich den sofortigen Beginn.' },
    terms: { version: 2, text: 'Es gelten unsere AGB.' },
    renewalRule: 'Danach monatlich kündbar.',
  };
  const storePlan = (over: Partial<SubscriptionSummary>) =>
    api({
      'GET /v1/me': () => json(me),
      'GET /v1/billing/subscription': () =>
        json({
          subscription: subscription({
            provider: 'app_store',
            withdrawalOpenUntil: '2099-01-03T12:00:00Z',
            ...over,
          }),
        }),
      'GET /v1/billing/invoices': () => json({ invoices: [] }),
      'GET /v1/billing/credit-notes': () => json({ creditNotes: [] }),
    });

  beforeEach(() => {
    mockScreenOptions = {};
  });

  it('Lifetime bought at Apple: „Tarif“ and „Kauf“; the withdrawal line stays the approved legal text', async () => {
    storePlan({ interval: 'lifetime', lifetime: true, currentPeriodEnd: null });
    await render(<Account />);
    const store = t('storeNameApple');
    expect(await screen.findByText(t('storeReceiptsLifetime', { store }))).toBeTruthy();
    expect(screen.getByText(t('storeWithdrawText', { store }))).toBeTruthy();
    expect(screen.queryByText(t('storeReceipts', { store }))).toBeNull();
    expect(mockScreenOptions.title).toBe(t('planRowLifetime'));
  });

  it('a yearly store subscription keeps today’s „Abo“ texts', async () => {
    storePlan({ interval: 'year' });
    await render(<Account />);
    const store = t('storeNameApple');
    expect(await screen.findByText(t('storeReceipts', { store }))).toBeTruthy();
    expect(screen.getByText(t('storeWithdrawText', { store }))).toBeTruthy();
    expect(mockScreenOptions.title).toBe(t('planRow'));
  });

  it('Fahrzeuge: the free first sticker is „in Ihrem Tarif enthalten“ for Lifetime, „im Abo“ for yearly', async () => {
    const show = (over: Partial<SubscriptionSummary>) =>
      api({
        'GET /v1/vehicles': () => json({ vehicles: [vehicle()] }),
        'GET /v1/billing/subscription': () => json({ subscription: subscription(over) }),
        'GET /v1/orders': () => json({ includedAvailable: true, orders: [] }),
      });
    show({ interval: 'lifetime', lifetime: true });
    const view = await render(<Vehicles />);
    expect(await screen.findByText(t('welcomeCtaTextLifetime'))).toBeTruthy();
    expect(screen.queryByText(t('welcomeCtaText'))).toBeNull();
    await view.unmount();
    show({ interval: 'year' });
    await render(<Vehicles />);
    expect(await screen.findByText(t('welcomeCtaText'))).toBeTruthy();
  });

  it('after „Zahlung erhalten“ only the confirmation stays until the next screen has landed', async () => {
    api({
      'GET /v1/me': () => json(me),
      'GET /v1/billing/subscription': () => json({ subscription: null, hadSubscription: false }),
      'GET /v1/legal/checkout-texts': () => json(texts),
      'POST /v1/billing/checkout': () =>
        json({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' }),
      'POST /v1/billing/checkout/confirm': () => json({ status: 'active' }),
    });
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
      type: 'success',
      url: 'exp://192.168.178.25:8082/--/zurueck?to=checkout&result=success&session_id=cs_test_1',
    });
    await render(<Plans />);
    await fireEvent.press(await screen.findByLabelText(texts.immediateStart.text));
    expect(screen.getByTestId('plan-choice')).toBeTruthy();
    expect(screen.getByTestId('paywall-demo')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('pay'));
    // The next screen is on its way (the mock router never lands): the form must not come back.
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/benachrichtigung-einrichten'));
    await act(async () => undefined);
    expect(screen.getByTestId('pay-checking')).toHaveTextContent(t('payChecking'));
    expect(screen.queryByTestId('plan-choice')).toBeNull();
    expect(screen.queryByTestId('immediate-start')).toBeNull();
    expect(screen.queryByTestId('pay')).toBeNull();
    expect(screen.queryByTestId('paywall-demo')).toBeNull();
    expect(screen.queryByTestId('paywall-later')).toBeNull();
  });
});
