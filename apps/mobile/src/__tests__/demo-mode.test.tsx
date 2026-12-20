import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { DEMO_VEHICLE_ID } from '@parkshield/shared/demo';
import { Animated } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Coach } from '@/components/coach';
import { DemoBar } from '@/components/demo-end';
import { api } from '@/lib/api';
import { decalPreviewUrl } from '@/lib/decal';
import {
  coachDone,
  demoState,
  endDemo,
  fetchDemoEnabled,
  demoExitPending,
  leaveDemo,
  openDemoPush,
  setCoach,
  startDemo,
} from '@/lib/demo-mode';
import { t } from '@/lib/i18n';
import { errorText, type PortalVehicle } from '@/lib/portal';
import { Gate, gateTarget, statusStripOn } from '@/app/_layout';
import { AlertsProvider } from '@/lib/alerts-store';
import { LockProvider } from '@/lib/lock';
import { ProfileProvider } from '@/lib/profile';
import { barTop } from '@/components/tab-bar';
import { AuthProvider, useAuth } from '@/lib/auth';
import { handleResponse } from '@/lib/push';
import { clearSession, getSession, setSession } from '@/lib/session';

/**
 * The read-only demo (design 2026-12-18): the real screens with fixed demo data, every change refused,
 * „Aufkleber testen“ opens the real scanner page through a demo session, and the real push of the demo
 * alert opens the real alert screen.
 */
let mockSegments: string[] = ['(tabs)'];
let mockNavTheme: unknown = null;
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
/* eslint-disable @typescript-eslint/no-require-imports -- lazy requires inside the jest.mock factory */
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
  Stack: Object.assign(
    ({ children }: { children?: unknown }) =>
      require('react').createElement(
        require('react-native').View,
        { testID: 'stack-child' },
        children,
      ),
    { Screen: () => null },
  ),
  usePathname: () => '/',
  useSegments: () => mockSegments,
  // The navigation theme the shell hands to the navigator (white corners, 2026-12-20).
  ThemeProvider: ({ value, children }: { value: unknown; children?: unknown }) => {
    mockNavTheme = value;
    return children;
  },
  DefaultTheme: { dark: false, colors: { background: 'rgb(242, 242, 242)' }, fonts: {} },
}));
/* eslint-enable @typescript-eslint/no-require-imports */
jest.mock('@/lib/funnel', () => ({ track: jest.fn() }));
jest.mock('@/lib/push', () => ({
  ...jest.requireActual('@/lib/push'),
  demoPushToken: async () => 'fcm-demo-test-token-000000000000000000000000',
}));

const requestPerm = Notifications.requestPermissionsAsync as jest.Mock;
let fetchMock: jest.Mock;
const SESSION = 's'.repeat(43);
const ALERT = '3f1e6a3c-1b2d-4c5e-8f90-1a2b3c4d5e6f';

const respond = (status: number, body: unknown) =>
  ({ ok: status < 400, status, json: async () => body }) as Response;

beforeEach(async () => {
  jest.clearAllMocks();
  endDemo();
  await SecureStore.deleteItemAsync('ps.demo');
  requestPerm.mockResolvedValue({ granted: true, canAskAgain: true });
  fetchMock = jest.fn(async (url: string) => {
    if (url.endsWith('/v1/app/demo/session'))
      return respond(201, {
        sessionId: SESSION,
        scanUrl: `https://park.test/s/DEMO#d=${SESSION}`,
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      });
    if (url.includes('/v1/app/demo/alerts/') && url.endsWith('/ack'))
      return respond(200, { reply: 'coming', escalating: false });
    return respond(200, {});
  });
  global.fetch = fetchMock as unknown as typeof fetch;
});

describe('the demo data on the real screens', () => {
  it('answers the real screens from the demo data and never calls the owner API', async () => {
    startDemo();
    const r = await api<{ vehicles: PortalVehicle[] }>('/v1/vehicles');
    expect(r.vehicles).toHaveLength(1);
    expect(r.vehicles[0]!.id).toBe(DEMO_VEHICLE_ID);
    expect(r.vehicles[0]!.decal?.status).toBe('assigned');
    const sub = await api<{ subscription: { status: string } }>('/v1/billing/subscription');
    expect(sub.subscription.status).toBe('active');
    const alerts = await api<{ alerts: unknown[] }>('/v1/app/alerts');
    expect(alerts.alerts).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses every change with the demo text and sends nothing', async () => {
    startDemo();
    for (const [path, method] of [
      ['/v1/quiet-hours', 'POST'],
      [`/v1/vehicles/${DEMO_VEHICLE_ID}`, 'PATCH'],
      ['/v1/me/profile', 'PUT'],
      ['/v1/auth/logout', 'POST'],
    ] as const) {
      const err = await api(path, { method, body: {} }).catch((e: unknown) => e);
      expect(errorText(err)).toBe(t('demoReadOnly'));
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the real demo sticker image', () => {
    startDemo();
    const url = decalPreviewUrl({ id: DEMO_VEHICLE_ID, decal: { tokenId: 'demo' } });
    expect(url).toMatch(/\/v1\/demo\/decal\.svg$/);
  });
});

describe('review fixes (2026-12-18)', () => {
  it('the history tab and unknown screens get an empty answer, never an error', async () => {
    startDemo();
    expect(await api('/v1/alerts')).toEqual({ alerts: [] });
    expect(await api('/v1/something/new')).toEqual({});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a second „Aufkleber testen“ keeps the same session', async () => {
    startDemo();
    const a = await api<{ scanUrl: string }>(`/v1/vehicles/${DEMO_VEHICLE_ID}/test-window`, {
      body: {},
    });
    const b = await api<{ scanUrl: string }>(`/v1/vehicles/${DEMO_VEHICLE_ID}/test-window`, {
      body: {},
    });
    expect(b.scanUrl).toBe(a.scanUrl);
    const sessions = fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/demo/session'));
    expect(sessions).toHaveLength(1);
  });

  it('„Abmelden“ inside the demo only leaves the demo and keeps the real session', async () => {
    await setSession('real-session-token-000000000000000001');
    let signOut: (() => Promise<void>) | undefined;
    const Probe = () => {
      signOut = useAuth().signOut;
      return null;
    };
    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    startDemo();
    await act(async () => {
      await signOut!();
    });
    expect(demoState().active).toBe(false);
    expect(await getSession()).toBe('real-session-token-000000000000000001');
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/v1/auth/logout'))).toBe(false);
  });

  it('a real alert push ends the demo, so its „Ich komme“ reaches the real alert', async () => {
    startDemo();
    const response = {
      actionIdentifier: 'PS_ACK',
      notification: { request: { content: { data: { alertId: ALERT, kind: 'alert' } } } },
    } as unknown as Notifications.NotificationResponse;
    await handleResponse(response, jest.fn());
    expect(demoState().active).toBe(false);
    expect(
      fetchMock.mock.calls.some(([u]) => String(u).endsWith(`/v1/app/alerts/${ALERT}/ack`)),
    ).toBe(true);
  });
});

describe('Aufkleber testen in the demo', () => {
  it('asks for notifications, creates the session and opens the real scanner page', async () => {
    startDemo();
    const r = await api<{ until: string; scanUrl: string }>(
      `/v1/vehicles/${DEMO_VEHICLE_ID}/test-window`,
      { body: {} },
    );
    expect(requestPerm).toHaveBeenCalled();
    expect(r.scanUrl).toBe(`https://park.test/s/DEMO#d=${SESSION}`);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/v1\/app\/demo\/session$/);
    expect(JSON.parse(String(init.body))).toMatchObject({
      pushToken: 'fcm-demo-test-token-000000000000000000000000',
    });
    expect(demoState().sessionId).toBe(SESSION);
    expect(await SecureStore.getItemAsync('ps.demo')).toContain(SESSION);
  });

  it('without notifications it explains that the test needs them', async () => {
    requestPerm.mockResolvedValue({ granted: false, canAskAgain: false });
    startDemo();
    const err = await api(`/v1/vehicles/${DEMO_VEHICLE_ID}/test-window`, { body: {} }).catch(
      (e: unknown) => e,
    );
    expect(errorText(err)).toBe(t('demoPushNeeded'));
    expect(demoState().coach).toBe('push');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('the demo alert', () => {
  it('a demo push opens the demo alert even after a cold start', async () => {
    await SecureStore.setItemAsync(
      'ps.demo',
      JSON.stringify({ sessionId: SESSION, expiresAt: Date.now() + 600_000 }),
    );
    const router = { push: jest.fn(), replace: jest.fn() };
    const opened = await openDemoPush({ kind: 'demo', demoAlertId: ALERT }, router);
    expect(opened).toBe(true);
    expect(demoState()).toMatchObject({ active: true, sessionId: SESSION });
    // From a cold start the tabs come first, so „Zurück“ lands in the demo, not on the welcome slides.
    expect(router.replace).toHaveBeenCalledWith('/');
    expect(router.push).toHaveBeenCalledWith({ pathname: '/alerts/[id]', params: { id: ALERT } });
    expect(await openDemoPush({ kind: 'alert', alertId: ALERT }, router)).toBe(false);
  });

  it('an expired demo session never opens anything', async () => {
    await SecureStore.setItemAsync(
      'ps.demo',
      JSON.stringify({ sessionId: SESSION, expiresAt: Date.now() - 1 }),
    );
    const router = { push: jest.fn(), replace: jest.fn() };
    expect(await openDemoPush({ kind: 'demo', demoAlertId: ALERT }, router)).toBe(false);
    expect(demoState().active).toBe(false);
  });

  it('„Ich komme“ goes to the demo API with the session and then shows the last card', async () => {
    await SecureStore.setItemAsync(
      'ps.demo',
      JSON.stringify({ sessionId: SESSION, expiresAt: Date.now() + 600_000 }),
    );
    await openDemoPush(
      { kind: 'demo', demoAlertId: ALERT },
      { push: jest.fn(), replace: jest.fn() },
    );
    await api(`/v1/app/alerts/${ALERT}/ack`, { body: { reply: 'coming' } });
    const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
    expect(url).toMatch(new RegExp(`/v1/app/demo/alerts/${ALERT}/ack$`));
    expect((init.headers as Record<string, string>)['x-demo-session']).toBe(SESSION);
    expect(demoState().coach).toBe('done');
  });
});

describe('the coach and leaving the demo', () => {
  it('shows short slides; „Weiter“ moves on and only the last slide has „Verstanden“', async () => {
    startDemo();
    await render(<Coach account={false} />);
    const slides = [
      t('coachWelcome1'),
      t('coachWelcome2'),
      t('coachTry1'),
      t('coachTry2'),
      t('coachTry3'),
    ];
    for (const [i, text] of slides.entries()) {
      expect(screen.getByText(text)).toBeTruthy();
      expect(
        screen.getByLabelText(t('coachSlide', { n: i + 1, total: slides.length })),
      ).toBeTruthy();
      // only the slide on screen, never the whole text at once
      for (const other of slides.filter((o) => o !== text))
        expect(screen.queryByText(other)).toBeNull();
      if (i < slides.length - 1) {
        expect(screen.queryByTestId('coach-ok')).toBeNull();
        await fireEvent.press(screen.getByTestId('coach-next'));
      }
    }
    await fireEvent.press(screen.getByTestId('coach-ok'));
    expect(screen.queryByTestId('coach')).toBeNull();
  });

  it('the reply card is a short deck too', async () => {
    startDemo();
    setCoach('reply');
    await render(<Coach account={false} />);
    expect(screen.getByText(t('coachReply1'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('coach-next'));
    await fireEvent.press(screen.getByTestId('coach-next'));
    expect(screen.getByText(t('coachReply3'))).toBeTruthy();
    expect(screen.getByTestId('coach-ok')).toBeTruthy();
  });

  it('the last card leads to the sign-up', async () => {
    startDemo();
    coachDone();
    const router = { push: jest.fn(), replace: jest.fn() };
    await render(<Coach account={false} router={router} />);
    expect(screen.getByText(t('coachDone'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('coach-protect'));
    expect(router.replace).toHaveBeenCalledWith('/registrieren');
    expect(demoState().active).toBe(false);
  });

  it('„Demo beenden“ returns to the sign-up or, with an account, to the paywall', () => {
    const router = { push: jest.fn(), replace: jest.fn() };
    startDemo();
    leaveDemo(router, false);
    expect(router.replace).toHaveBeenLastCalledWith('/registrieren');
    startDemo();
    leaveDemo(router, true);
    expect(router.replace).toHaveBeenLastCalledWith({
      pathname: '/tarif',
      params: { flow: 'signup' },
    });
    expect(demoState().active).toBe(false);
  });

  it('while „Demo beenden“ lands, the gate waits instead of sending a new person to the sign-in', () => {
    const router = { push: jest.fn(), replace: jest.fn() };
    startDemo();
    leaveDemo(router, false);
    // Still on the demo's screen: the gate must not route (it chose „Willkommen zurück“, 2026-12-20).
    expect(demoExitPending('(tabs)')).toBe(true);
    expect(demoExitPending('fahrzeug')).toBe(true);
    // On the sign-up the gate works again, also on later screens.
    expect(demoExitPending('registrieren')).toBe(false);
    expect(demoExitPending('(tabs)')).toBe(false);
    // With an account the way out is the paywall.
    startDemo();
    leaveDemo(router, true);
    expect(demoExitPending('(tabs)')).toBe(true);
    expect(demoExitPending('tarif')).toBe(false);
  });

  it('the gate never waits longer than two seconds for the way out', () => {
    const now = jest.spyOn(Date, 'now');
    try {
      now.mockReturnValue(1_000_000);
      startDemo();
      leaveDemo({ push: jest.fn(), replace: jest.fn() }, false);
      now.mockReturnValue(1_000_000 + 2_001);
      expect(demoExitPending('(tabs)')).toBe(false);
      expect(demoExitPending('(tabs)')).toBe(false);
    } finally {
      now.mockRestore();
    }
  });

  it('the kill switch hides the demo; a network error keeps it', async () => {
    fetchMock.mockImplementationOnce(async () => respond(200, { enabled: false }));
    expect(await fetchDemoEnabled()).toBe(false);
    fetchMock.mockImplementationOnce(async () => {
      throw new Error('offline');
    });
    expect(await fetchDemoEnabled()).toBe(true);
  });

  it('one fixed demo bar: the same label and button on every screen, and it leaves the demo', async () => {
    await clearSession();
    startDemo();
    await render(
      <AuthProvider>
        <DemoBar />
      </AuthProvider>,
    );
    expect(screen.getByText(t('demoBarLabel'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('demo-end'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/registrieren');
    expect(demoState().active).toBe(false);
  });

  it('the gate lets the demo stay on every screen', () => {
    expect(
      gateTarget({
        signedIn: true,
        first: 'willkommen',
        onboarded: false,
        newAccount: false,
        lockEnabled: false,
        demo: true,
      }),
    ).toBeNull();
  });
});

describe('the redesigned demo bar and coach card', () => {
  const flat = (el: { props: { style?: unknown } }) =>
    Object.assign({}, ...[el.props.style].flat(3).filter(Boolean));

  it('the demo bar is yellow with a dark exit button', async () => {
    await clearSession();
    startDemo();
    await render(
      <AuthProvider>
        <DemoBar />
      </AuthProvider>,
    );
    expect(flat(screen.getByTestId('demo-bar')).backgroundColor).toBe('#facc15');
    const exit = screen.getByLabelText(t('demoExit'));
    expect(flat(exit).backgroundColor).toBe('#0b1220');
    expect(flat(screen.getByText(t('demoBarLabel'))).color).toBe('#422006');
    expect(flat(screen.getByText(t('demoExit'))).color).toBe('#ffffff');
  });

  it('the coach card is light with dots and Weiter/Verstanden', async () => {
    startDemo();
    await render(<Coach account={false} />);
    const card = flat(screen.getByTestId('coach'));
    expect(card.backgroundColor).toBe('#f8fafc');
    expect(flat(screen.getByText(t('coachWelcome1'))).color).toBe('#0f172a');
    expect(flat(screen.getByTestId('coach-next')).backgroundColor).toBe('#1d4ed8');
    expect(screen.getByText(t('coachNext'))).toBeTruthy();
    const dots = screen.getByLabelText(t('coachSlide', { n: 1, total: 5 })).children;
    expect(flat(dots[0] as never).backgroundColor).toBe('#1d4ed8');
    expect(flat(dots[1] as never).backgroundColor).not.toBe('#1d4ed8');
  });

  it('the last slide has the blue Verstanden button', async () => {
    startDemo();
    setCoach('reply');
    await render(<Coach account={false} />);
    await fireEvent.press(screen.getByTestId('coach-next'));
    await fireEvent.press(screen.getByTestId('coach-next'));
    expect(screen.getByText(t('coachOk'))).toBeTruthy();
    expect(flat(screen.getByTestId('coach-ok')).backgroundColor).toBe('#1d4ed8');
  });

  it('shows no ring, spotlight or highlight frame', async () => {
    startDemo();
    await render(<Coach account={false} />);
    expect(screen.queryByTestId('coach-ring')).toBeNull();
    expect(screen.queryByTestId('coach-spotlight')).toBeNull();
    expect(screen.queryByTestId('coach-highlight')).toBeNull();
  });

  it('the coach card floats above the tab bar, so both stay visible', async () => {
    startDemo();
    await render(<Coach account={false} tabBarTop={barTop(34)} />);
    const wrap = flat(screen.getByTestId('coach').parent as never);
    expect(wrap.paddingBottom).toBe(barTop(34));
  });

  it.each([
    ['Start', ['(tabs)']],
    ['Warnungen', ['(tabs)', 'alerts']],
    ['Fahrzeuge', ['(tabs)', 'fahrzeuge']],
    ['Konto', ['(tabs)', 'konto']],
  ])(
    'the app shell mounts the demo bar once above the navigator on the %s tab',
    async (_name, segments) => {
      mockSegments = segments as string[];
      await clearSession();
      startDemo();
      await render(
        <SafeAreaInsetsContext.Provider value={{ top: 47, bottom: 34, left: 0, right: 0 }}>
          <AuthProvider>
            <ProfileProvider>
              <LockProvider>
                <AlertsProvider>
                  <Gate />
                </AlertsProvider>
              </LockProvider>
            </ProfileProvider>
          </AuthProvider>
        </SafeAreaInsetsContext.Provider>,
      );
      expect(screen.getAllByTestId('demo-bar')).toHaveLength(1);
      expect(screen.getAllByTestId('demo-end')).toHaveLength(1);
      const stack = screen.getByTestId('stack-child');
      // the bar and the navigator share one container, the bar first
      expect(stack.parent).toBe(screen.getByTestId('demo-bar').parent);
      const kids = stack.parent!.children as unknown[];
      expect(kids.indexOf(screen.getByTestId('demo-bar'))).toBeLessThan(kids.indexOf(stack));
    },
  );
});

describe('owner recordings 2026-12-20', () => {
  const flat = (el: { props: { style?: unknown } }) =>
    Object.assign({}, ...[el.props.style].flat(3).filter(Boolean));
  const shell = () => (
    <SafeAreaInsetsContext.Provider value={{ top: 47, bottom: 34, left: 0, right: 0 }}>
      <AuthProvider>
        <ProfileProvider>
          <LockProvider>
            <AlertsProvider>
              <Gate />
            </AlertsProvider>
          </LockProvider>
        </ProfileProvider>
      </AuthProvider>
    </SafeAreaInsetsContext.Provider>
  );

  it('the coach text never fades in from 0: visible at once, also when the animation never runs', async () => {
    const timing = jest.spyOn(Animated, 'timing').mockImplementation(
      () =>
        ({
          start: () => undefined,
          stop: () => undefined,
          reset: () => undefined,
        }) as unknown as Animated.CompositeAnimation,
    );
    try {
      startDemo();
      await render(<Coach account={false} />);
      const box = screen.getByTestId('coach-text');
      expect(flat(box).opacity ?? 1).toBe(1);
      expect(screen.getByText(t('coachWelcome1'))).toBeTruthy();
      // JS-driven (a native opacity animation from 0 stayed at 0 on the device)
      for (const [, config] of timing.mock.calls)
        expect((config as { useNativeDriver: boolean }).useNativeDriver).toBe(false);
      // the next slide and the end card: the same
      await fireEvent.press(screen.getByTestId('coach-next'));
      expect(flat(screen.getByTestId('coach-text')).opacity ?? 1).toBe(1);
      expect(screen.getByText(t('coachWelcome2'))).toBeTruthy();
      await act(async () => coachDone());
      expect(flat(screen.getByTestId('coach-text')).opacity ?? 1).toBe(1);
      expect(screen.getByText(t('coachDone'))).toBeTruthy();
    } finally {
      timing.mockRestore();
    }
  });

  it('leaving the demo clears the whole stack first, then goes to the sign-up or the paywall', () => {
    const calls: string[] = [];
    const router = {
      push: jest.fn(),
      replace: jest.fn(() => void calls.push('replace')),
      canDismiss: jest.fn(() => true),
      dismissAll: jest.fn(() => void calls.push('dismissAll')),
    };
    startDemo();
    leaveDemo(router, false);
    expect(calls).toEqual(['dismissAll', 'replace']);
    expect(router.replace).toHaveBeenLastCalledWith('/registrieren');
    // the exit hold still works: the gate waits until the sign-up has landed
    expect(demoExitPending('(tabs)')).toBe(true);
    expect(demoExitPending('registrieren')).toBe(false);
    // nothing to dismiss (a tab only): just the replace
    calls.length = 0;
    router.canDismiss.mockReturnValue(false);
    startDemo();
    leaveDemo(router, true);
    expect(calls).toEqual(['replace']);
    expect(router.replace).toHaveBeenLastCalledWith({
      pathname: '/tarif',
      params: { flow: 'signup' },
    });
    expect(demoState().active).toBe(false);
  });

  it('„Demo beenden“ in the bar and „Jetzt schützen“ on the last card both clear the stack', async () => {
    const dismissAll = jest.fn();
    Object.assign(mockRouter, { canDismiss: () => true, dismissAll });
    try {
      await clearSession();
      startDemo();
      await render(
        <AuthProvider>
          <DemoBar />
        </AuthProvider>,
      );
      await fireEvent.press(screen.getByTestId('demo-end'));
      expect(dismissAll).toHaveBeenCalledTimes(1);
      expect(dismissAll.mock.invocationCallOrder[0]).toBeLessThan(
        mockRouter.replace.mock.invocationCallOrder.at(-1)!,
      );
      await act(async () => {
        startDemo();
        coachDone();
      });
      await render(<Coach account={false} />);
      await fireEvent.press(screen.getByTestId('coach-protect'));
      expect(dismissAll).toHaveBeenCalledTimes(2);
    } finally {
      delete (mockRouter as Partial<{ canDismiss: unknown; dismissAll: unknown }>).canDismiss;
      delete (mockRouter as Partial<{ canDismiss: unknown; dismissAll: unknown }>).dismissAll;
    }
  });

  it('the navy strip lies behind the status bar on the tabs and the SMS step, not in the demo', () => {
    expect(statusStripOn('(tabs)', false)).toBe(true);
    expect(statusStripOn('benachrichtigung-einrichten', false)).toBe(true);
    expect(statusStripOn('(tabs)', true)).toBe(false);
    expect(statusStripOn('alerts', false)).toBe(false);
    expect(statusStripOn('tarif', false)).toBe(false);
  });

  it('the shell lays the strip over the tabs with the top inset height, and gives the navigator a navy theme', async () => {
    mockSegments = ['(tabs)', 'fahrzeuge'];
    mockNavTheme = null;
    await clearSession();
    await render(shell());
    const strip = await screen.findByTestId('status-bar-strip', { includeHiddenElements: true });
    expect(flat(strip)).toMatchObject({ position: 'absolute', top: 0, height: 47 });
    expect(flat(strip).backgroundColor).toBe('#0b1220');
    expect(strip.props.pointerEvents).toBe('none');
    // never the library's light background behind a sliding screen
    const theme = mockNavTheme as { colors: { background: string; card: string } };
    expect(theme.colors.background).toBe('#0b1220');
    expect(theme.colors.card).toBe('#0b1220');
  });

  it('no strip in the demo (its bar fills the status bar area) or on a pushed screen', async () => {
    mockSegments = ['(tabs)'];
    await clearSession();
    startDemo();
    await render(shell());
    await screen.findByTestId('demo-bar');
    expect(screen.queryByTestId('status-bar-strip', { includeHiddenElements: true })).toBeNull();
  });
});
