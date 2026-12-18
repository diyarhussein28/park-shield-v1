import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { AccessibilityInfo, Animated, Text } from 'react-native';
import { Tour, TourProvider, TourTarget } from '@/components/tour';
import { demoTour } from '@/lib/demo';
import { t } from '@/lib/i18n';
import { gateTarget } from '@/app/_layout';
import DemoDone from '@/app/demo/fertig';
import DemoHome from '@/app/demo/index';
import DemoScan from '@/app/demo/scan';
import DemoAlert from '@/app/demo/warnung';

/**
 * The demo with its guided tour (owner request 2026-12-18): local data only, the demo notification is a
 * local one, the end leads to the paywall or the sign-up.
 */
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));
let mockSignedIn = false;
jest.mock('@/lib/auth', () => ({ useAuth: () => ({ signedIn: mockSignedIn }) }));
const mockTrack = jest.fn();
jest.mock('@/lib/funnel', () => ({ track: (s: string) => mockTrack(s) }));
const mockSetFlag = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock('@/lib/prefs', () => ({
  ...jest.requireActual('@/lib/prefs'),
  setFlag: (...a: unknown[]) => mockSetFlag(...a),
}));

const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
const getPerm = Notifications.getPermissionsAsync as jest.Mock;
const listen = Notifications.addNotificationResponseReceivedListener as jest.Mock;
let fetchMock: jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  demoTour.restart();
  mockParams = {};
  mockSignedIn = false;
  getPerm.mockResolvedValue({ granted: true, canAskAgain: true });
  fetchMock = jest.fn();
  global.fetch = fetchMock as unknown as typeof fetch;
});

it('is reachable without an account', () => {
  const out = {
    signedIn: false,
    first: 'demo',
    onboarded: false,
    newAccount: undefined,
    lockEnabled: undefined,
  };
  expect(gateTarget(out)).toBeNull();
});

it('the demo home shows the protected car and the demo sticker, starts the tour, calls no API', async () => {
  await render(<DemoHome />);
  expect(screen.getByText(t('demoCar'))).toBeTruthy();
  expect(screen.getByText(t('demoBadge'))).toBeTruthy();
  expect(screen.getByLabelText('QR-Code')).toBeTruthy();
  expect(screen.getByText(t('tourSticker'))).toBeTruthy();
  await fireEvent.press(screen.getByTestId('tour-next'));
  expect(screen.getByText(t('tourTest'))).toBeTruthy();
  // The last step's „Verstanden“ also does what the highlighted button does.
  await fireEvent.press(screen.getByTestId('tour-next'));
  expect(mockPush).toHaveBeenCalledWith('/demo/scan');
  expect(mockTrack).toHaveBeenCalledWith('demo_open');
  expect(fetchMock).not.toHaveBeenCalled();
});

it('scan page: pick, send, the local demo notification and the in-app card lead to the alert', async () => {
  {
    await render(<DemoScan />);
    await fireEvent.press(screen.getByTestId('tour-skip'));
    await fireEvent.press(screen.getByLabelText(t('demoP_lights')));
    await fireEvent.press(screen.getByTestId('demo-send'));
    expect(screen.getByText(t('demoSent'))).toBeTruthy();
    expect(await screen.findByTestId('demo-push-card', {}, { timeout: 3000 })).toBeTruthy();
    expect(schedule).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.objectContaining({ body: t('demoPushBody'), data: { kind: 'demo' } }),
      }),
    );
    expect(mockTrack).toHaveBeenCalledWith('demo_alert');
    await fireEvent.press(screen.getByTestId('demo-open-alert'));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/demo/warnung',
      params: { problem: 'lights' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  }
});

it('a tap on the real demo notification opens the demo alert, never a real one', async () => {
  await render(<DemoScan />);
  const handler = listen.mock.calls.at(-1)![0] as (r: unknown) => void;
  handler({ notification: { request: { content: { data: { kind: 'demo' } } } } });
  expect(mockReplace).toHaveBeenCalledWith({
    pathname: '/demo/warnung',
    params: { problem: 'blocking' },
  });
  mockReplace.mockClear();
  handler({ notification: { request: { content: { data: { alertId: 'x', kind: 'alert' } } } } });
  expect(mockReplace).not.toHaveBeenCalled();
});

it('the demo alert: „Ich komme“ shows what the person at the car sees, then the end', async () => {
  mockParams = { problem: 'window' };
  await render(<DemoAlert />);
  expect(screen.getByText(t('demoP_window'))).toBeTruthy();
  expect(screen.getByText(t('tourReply'))).toBeTruthy();
  await fireEvent.press(screen.getByTestId('tour-next'));
  expect(screen.getByText(t('demoReplied', { reply: t('demoReplyComing') }))).toBeTruthy();
  await fireEvent.press(screen.getByTestId('demo-next'));
  expect(mockReplace).toHaveBeenCalledWith('/demo/fertig');
  expect(fetchMock).not.toHaveBeenCalled();
});

it('the end leads to the sign-up (no account) or the paywall (signed in)', async () => {
  await render(<DemoDone />);
  expect(mockTrack).toHaveBeenCalledWith('demo_done');
  await fireEvent.press(screen.getByTestId('demo-protect'));
  expect(mockSetFlag).toHaveBeenCalledWith('onboarded', true);
  expect(mockReplace).toHaveBeenCalledWith('/registrieren');
  mockSignedIn = true;
  mockReplace.mockClear();
  await render(<DemoDone />);
  await fireEvent.press(screen.getAllByTestId('demo-protect').at(-1)!);
  expect(mockReplace).toHaveBeenCalledWith({ pathname: '/tarif', params: { flow: 'signup' } });
});

describe('tour overlay', () => {
  const steps = [
    { target: 'a', text: 'Erster Schritt' },
    { target: 'b', text: 'Zweiter Schritt' },
  ];
  const Harness = ({ onDone }: { onDone: (skipped: boolean) => void }) => (
    <TourProvider>
      <TourTarget id="a">
        <Text>A</Text>
      </TourTarget>
      <TourTarget id="b">
        <Text>B</Text>
      </TourTarget>
      <Tour visible steps={steps} onDone={onDone} />
    </TourProvider>
  );

  it('moves step by step, says which step it is, and can be skipped', async () => {
    const onDone = jest.fn();
    await render(<Harness onDone={onDone} />);
    expect(screen.getByText(t('tourStep', { step: 1, total: 2 }))).toBeTruthy();
    expect(screen.getByText('Erster Schritt')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tour-next'));
    expect(screen.getByText('Zweiter Schritt')).toBeTruthy();
    expect(screen.queryByTestId('tour-skip')).toBeNull(); // the last step has no „überspringen“
    await fireEvent.press(screen.getByTestId('tour-next'));
    expect(onDone).toHaveBeenCalledWith(false);

    const skipped = jest.fn();
    await render(<Harness onDone={skipped} />);
    await fireEvent.press(screen.getAllByTestId('tour-skip').at(-1)!);
    expect(skipped).toHaveBeenCalledWith(true);
  });

  it('announces each step to screen readers and does not pulse with reduced motion', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const reduce = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const loop = jest.spyOn(Animated, 'loop');
    try {
      await render(<Harness onDone={jest.fn()} />);
      await act(async () => undefined);
      expect(announce).toHaveBeenCalledWith('Erster Schritt');
      loop.mockClear();
      await fireEvent.press(screen.getByTestId('tour-next'));
      expect(loop).not.toHaveBeenCalled();
    } finally {
      announce.mockRestore();
      reduce.mockRestore();
      loop.mockRestore();
    }
  });
});
