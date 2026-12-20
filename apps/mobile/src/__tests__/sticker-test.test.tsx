import type * as ReactModule from 'react';
import type * as RN from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { AppState, Linking } from 'react-native';
import { DEMO_VEHICLE_ID } from '@parkshield/shared/demo';
import { endDemo, startDemo } from '@/lib/demo-mode';
import { t } from '@/lib/i18n';
import type { PortalVehicle } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { setSession } from '@/lib/session';
import VehicleRoute from '@/app/fahrzeug/[id]';
import PrintScreen from '@/app/fahrzeug/drucken/[id]';
import OrderPlaced from '@/app/fahrzeug/bestellt';
import Vehicles from '@/app/(tabs)/fahrzeuge';

/**
 * The car set-up (redesign 2027, frames 3.1–3.5): car → sticker → test, counted „1 von 3“ … „3 von 3“,
 * and the sticker test by QR or NFC. The test result comes only from a real scan: the app waits until
 * the API reports a new last test, whichever way the phone opened the sticker's page.
 */
const VEHICLE = '7c2e1f40-5b6a-4d3e-9f10-2a3b4c5d6e7f';
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockNavigate = jest.fn();
const mockDismissAll = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: mockBack,
    navigate: mockNavigate,
    dismissAll: mockDismissAll,
    canDismiss: () => true,
    canGoBack: () => true,
  }),
  useNavigation: () => ({ canGoBack: () => true, addListener: () => () => undefined }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof ReactModule>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(cb, []);
  },
  Stack: { Screen: () => null },
}));
jest.mock('expo-image', () => {
  const { Text } = jest.requireActual<typeof RN>('react-native');
  return {
    Image: (p: { testID?: string; source: { uri?: string } | number }) => (
      <Text testID={p.testID}>
        {typeof p.source === 'number' ? 'bundled' : (p.source.uri ?? 'bundled')}
      </Text>
    ),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-print', () => ({ printAsync: jest.fn(async () => undefined) }));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-file-system', () => {
  const disk = new Map<string, unknown>();
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('');
    }
    get exists() {
      return disk.has(this.uri);
    }
    create() {
      disk.set(this.uri, '');
    }
    textSync() {
      return String(disk.get(this.uri) ?? '');
    }
    writeSync(content: string) {
      disk.set(this.uri, content);
    }
    write(content: unknown) {
      disk.set(this.uri, content);
    }
    delete() {
      disk.delete(this.uri);
    }
    async copy(target: File) {
      disk.set(target.uri, disk.get(this.uri));
    }
  }
  return { File, Paths: { document: { uri: 'file:///docs/' }, cache: { uri: 'file:///cache/' } } };
});
jest.mock('@/lib/push', () => ({
  ...jest.requireActual('@/lib/push'),
  permission: jest.fn(async () => 'granted'),
  demoPushToken: async () => 'fcm-demo-test-token-000000000000000000000000',
}));

type Handler = (init: RequestInit) => Promise<Response>;
const json = (body: unknown, status = 200) =>
  Promise.resolve({
    ok: status < 300,
    status,
    json: async () => body,
    arrayBuffer: async () => new Uint8Array([37, 80, 68, 70]).buffer,
  } as unknown as Response);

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

const decal = (over: Partial<NonNullable<PortalVehicle['decal']>> = {}) => ({
  tokenId: 't1',
  codeHint: 'K3Q9',
  status: 'assigned' as const,
  cta: 'Bitte scannen',
  template: 'classic' as const,
  activatedAt: null,
  lastTestAt: null,
  testWindowUntil: null,
  ...over,
});
const vehicle = (over: Partial<PortalVehicle> = {}): PortalVehicle => ({
  id: VEHICLE,
  nickname: 'Der Blaue',
  plate: 'K-AB 123',
  makeModel: null,
  color: null,
  createdAt: '2026-12-20T10:00:00Z',
  decal: decal(),
  ...over,
});
const printOptions = (free = true) => ({
  selfPrint: { priceCents: 0 },
  shipped: { priceCents: free ? 0 : 300, free, welcomePrint: free, stock: true },
  personalization: { label: 'Der Blaue', labelValid: true, template: 'classic', cta: 'x' },
  addressPrefill: null,
});
const until = () => new Date(Date.now() + 10 * 60_000).toISOString();

/** The app comes back to the foreground (after the phone opened the sticker's page). */
const backInTheApp = async () => {
  const handlers = (AppState.addEventListener as jest.Mock).mock.calls
    .filter(([event]: [string]) => event === 'change')
    .map(([, fn]: [string, (s: string) => void]) => fn);
  expect(handlers.length).toBeGreaterThan(0);
  await act(async () => {
    for (const fn of handlers) fn('active');
  });
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockParams = {};
  await setSession('session-token-0000000000000000000001');
});
afterEach(() => endDemo());

describe('car set-up', () => {
  it('the set-up shows 1 von 3, 2 von 3, 3 von 3', async () => {
    api({
      [`GET /v1/vehicles/${VEHICLE}`]: () => json(vehicle()),
      [`GET /v1/vehicles/${VEHICLE}/print-options`]: () => json(printOptions()),
      'GET /v1/orders': () => json({ orders: [] }),
      'GET /v1/billing/subscription': () => json({ subscription: null }),
    });
    const step = (n: number) => t('stepCount', { step: n, total: 3 });

    // 1: the car.
    mockParams = { id: 'neu' };
    const car = await render(<VehicleRoute />);
    expect(screen.getByText(step(1))).toBeTruthy();
    expect(screen.getByLabelText(pt('vehicles.nickname'))).toBeTruthy();
    await car.unmount();

    // 2: the sticker, ordered on the real order confirmation.
    mockParams = { id: VEHICLE, bestellen: '1', setup: '1' };
    const order = await render(<PrintScreen />);
    expect(await screen.findByText(step(2))).toBeTruthy();
    expect(screen.getByTestId('ship-confirm')).toBeTruthy();
    await order.unmount();

    // 2: still the sticker step after the order.
    mockParams = {
      orderId: 'abcd1234ef',
      name: 'Kim Muster',
      line1: 'Musterweg 1',
      postalCode: '51371',
      city: 'Leverkusen',
      paidCents: '0',
      vehicleId: VEHICLE,
      setup: '1',
    };
    const placed = await render(<OrderPlaced />);
    expect(screen.getByText(step(2))).toBeTruthy();
    await placed.unmount();

    // 3: the test.
    mockParams = { id: VEHICLE, test: '1', setup: '1' };
    await render(<VehicleRoute />);
    expect(await screen.findByText(step(3))).toBeTruthy();
  });

  it('outside the set-up the order confirmation and the test show no step count', async () => {
    api({ [`GET /v1/vehicles/${VEHICLE}`]: () => json(vehicle()) });
    mockParams = {
      orderId: 'abcd1234ef',
      name: 'Kim',
      line1: 'Weg 1',
      postalCode: '51371',
      city: 'L',
    };
    const placed = await render(<OrderPlaced />);
    expect(screen.queryByText(/von 3/)).toBeNull();
    await fireEvent.press(screen.getByTestId('order-done'));
    expect(mockBack).toHaveBeenCalled();
    await placed.unmount();

    mockParams = { id: VEHICLE, test: '1' };
    await render(<VehicleRoute />);
    expect(await screen.findByText(t('stickerTestTitle'))).toBeTruthy();
    expect(screen.queryByText(/von 3/)).toBeNull();
  });

  it('goes car → sticker order → test, with the same create request as before', async () => {
    api({
      'POST /v1/vehicles': () => json(vehicle()),
      [`GET /v1/vehicles/${VEHICLE}`]: () => json(vehicle()),
    });
    mockParams = { id: 'neu' };
    await render(<VehicleRoute />);
    await fireEvent.changeText(screen.getByLabelText(pt('vehicles.nickname')), 'Der Blaue');
    await fireEvent.changeText(screen.getByLabelText(pt('vehicles.plate')), 'K-AB 123');
    await fireEvent.press(screen.getByTestId('new-car-next'));
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/fahrzeug/drucken/[id]',
        params: { id: VEHICLE, bestellen: '1', setup: '1' },
      }),
    );
    // „Zurück“ from the order lands on the new car, never on the form again (a second car).
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/fahrzeug/[id]',
      params: { id: VEHICLE },
    });
    expect(sent('POST', '/v1/vehicles')).toEqual({
      nickname: 'Der Blaue',
      plate: 'K-AB 123',
      color: '',
      makeModel: '',
    });

    // After the order: „Weiter“ opens the test as step 3.
    mockParams = {
      orderId: 'abcd1234ef',
      name: 'Kim Muster',
      line1: 'Musterweg 1',
      postalCode: '51371',
      city: 'Leverkusen',
      paidCents: '0',
      vehicleId: VEHICLE,
      setup: '1',
    };
    await render(<OrderPlaced />);
    await fireEvent.press(screen.getByTestId('order-next'));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/fahrzeug/[id]',
      params: { id: VEHICLE, test: '1', setup: '1' },
    });
  });

  it('an invalid plate says what to check; at the vehicle limit it says so', async () => {
    let answer = json({ error: 'invalid_request' }, 400);
    api({ 'POST /v1/vehicles': () => answer });
    mockParams = { id: 'neu' };
    await render(<VehicleRoute />);
    await fireEvent.changeText(screen.getByLabelText(pt('vehicles.nickname')), 'Der Blaue');
    await fireEvent.changeText(screen.getByLabelText(pt('vehicles.plate')), 'BßQA 1');
    await fireEvent.press(screen.getByTestId('new-car-next'));
    expect(await screen.findByText(t('vehicleInvalid'))).toBeTruthy();

    answer = json({ error: 'vehicle_limit', limit: 1 }, 409);
    await fireEvent.press(screen.getByTestId('new-car-next'));
    expect(await screen.findByText(t('vehicleLimitNote', { limit: 1 }))).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('the vehicles tab starts the set-up instead of an inline form', async () => {
    api({
      'GET /v1/vehicles': () => json({ vehicles: [] }),
      'GET /v1/billing/subscription': () =>
        json({
          subscription: {
            plan: 'standard',
            status: 'active',
            contractNo: 'PS-1',
            currentPeriodEnd: '2027-11-19T12:00:00Z',
            cancelAtPeriodEnd: false,
          },
        }),
      'GET /v1/orders': () => json({ orders: [], includedAvailable: true }),
    });
    await render(<Vehicles />);
    await fireEvent.press(await screen.findByTestId('vehicle-add'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/fahrzeug/[id]', params: { id: 'neu' } });
    expect(screen.queryByLabelText(pt('vehicles.plate'))).toBeNull();
  });
});

describe('the sticker test', () => {
  it('the test offers QR and NFC and shows the same result card for both', async () => {
    for (const way of ['qr', 'nfc'] as const) {
      (AppState.addEventListener as jest.Mock).mockClear();
      mockBack.mockClear();
      let current = vehicle({ decal: decal({ serial: 'PS-000042' }) });
      api({
        [`GET /v1/vehicles/${VEHICLE}`]: () => json(current),
        [`POST /v1/vehicles/${VEHICLE}/test-window`]: () =>
          json({ until: until(), scanUrl: 'https://pkshd.de/s/K3Q9ABCDEFGH' }),
      });
      mockParams = { id: VEHICLE, test: '1' };
      const view = await render(<VehicleRoute />);
      expect(await screen.findByLabelText(t('stickerTestQr'))).toBeTruthy();
      expect(screen.getByText(t('stickerTestStep2'))).toBeTruthy();
      await fireEvent.press(
        screen.getByLabelText(t(way === 'qr' ? 'stickerTestQr' : 'stickerTestNfc')),
      );

      // What to do now: scan the code, or hold the phone to the sticker (the phone opens the page).
      expect(
        await screen.findByText(t(way === 'qr' ? 'stickerTestQrHint' : 'stickerTestNfcHint')),
      ).toBeTruthy();
      expect(sent('POST', `/v1/vehicles/${VEHICLE}/test-window`)).toEqual({});
      // A tap alone proves nothing: no result before the real scan.
      expect(screen.queryByTestId('sticker-test-result')).toBeNull();

      // The real scan sent the test alert; back in the app, the API reports the new test.
      current = vehicle({
        decal: decal({ serial: 'PS-000042', lastTestAt: '2026-12-20T12:00:00Z' }),
      });
      await backInTheApp();
      // The same card for both ways: the app cannot tell which way opened the page.
      const card = await screen.findByTestId('sticker-test-result');
      expect(within(card).getByText(t('stickerTestDoneTitle'))).toBeTruthy();
      expect(within(card).getByText(t('stickerTestDoneText'))).toBeTruthy();
      expect(screen.queryByText(t('stickerTestQrHint'))).toBeNull();
      expect(screen.queryByText(t('stickerTestNfcHint'))).toBeNull();
      await fireEvent.press(screen.getByTestId('sticker-test-done'));
      expect(mockBack).toHaveBeenCalled();
      await view.unmount();
    }
  });

  it('a sticker without a chip (self-printed) offers the QR test only', async () => {
    api({ [`GET /v1/vehicles/${VEHICLE}`]: () => json(vehicle()) });
    mockParams = { id: VEHICLE, test: '1' };
    await render(<VehicleRoute />);
    expect(await screen.findByLabelText(t('stickerTestQr'))).toBeTruthy();
    expect(screen.queryByLabelText(t('stickerTestNfc'))).toBeNull();
    expect(screen.getByText(t('stickerTestStep2Qr'))).toBeTruthy();
  });

  it('the scan page can also be opened on this phone; the window can close without a scan', async () => {
    let window = until();
    api({
      [`GET /v1/vehicles/${VEHICLE}`]: () => json(vehicle()),
      [`POST /v1/vehicles/${VEHICLE}/test-window`]: () =>
        json({ until: window, scanUrl: 'https://pkshd.de/s/K3Q9ABCDEFGH' }),
    });
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mockParams = { id: VEHICLE, test: '1' };
    await render(<VehicleRoute />);
    await fireEvent.press(await screen.findByLabelText(t('stickerTestQr')));
    await fireEvent.press(await screen.findByLabelText(pt('decalTest.openHere')));
    expect(open).toHaveBeenCalledWith('https://pkshd.de/s/K3Q9ABCDEFGH');

    // Opened again with a window that is already over: no result, the app says so.
    window = new Date(Date.now() - 1000).toISOString();
    await fireEvent.press(screen.getByLabelText(t('stickerTestQr')));
    await backInTheApp();
    expect(await screen.findByText(t('stickerTestExpired'))).toBeTruthy();
    expect(screen.queryByTestId('sticker-test-result')).toBeNull();
  });

  it('in the set-up, „Fertig“ and „Später testen“ lead to Start', async () => {
    api({ [`GET /v1/vehicles/${VEHICLE}`]: () => json(vehicle()) });
    mockParams = { id: VEHICLE, test: '1', setup: '1' };
    await render(<VehicleRoute />);
    await fireEvent.press(await screen.findByTestId('sticker-test-later'));
    expect(mockDismissAll).toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('in the demo it opens the real scanner page, without QR or NFC buttons', async () => {
    const scanUrl = 'https://park.test/s/DEMO#d=demo-session';
    api({
      'POST /v1/app/funnel': () => json({}),
      'POST /v1/app/demo/session': () =>
        json({ sessionId: 'demo-session', scanUrl, expiresAt: until() }),
    });
    (Notifications.requestPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: true });
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    startDemo();
    mockParams = { id: DEMO_VEHICLE_ID, test: '1' };
    await render(<VehicleRoute />);
    expect(screen.queryByLabelText(t('stickerTestQr'))).toBeNull();
    expect(screen.queryByLabelText(t('stickerTestNfc'))).toBeNull();
    await fireEvent.press(await screen.findByLabelText(pt('decalTest.button')));
    await fireEvent.press(await screen.findByLabelText(pt('decalTest.openHere')));
    expect(open).toHaveBeenCalledWith(scanUrl);
    // The demo's fixed data is no test result: its answer is the demo alert's push.
    await backInTheApp();
    expect(screen.queryByTestId('sticker-test-result')).toBeNull();
  });
});
