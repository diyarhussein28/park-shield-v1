import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { AccessibilityInfo, Animated, AppState, StyleSheet } from 'react-native';
import { Intro, IntroCover, INTRO_TIMELINE, introTrackBottom } from '@/components/intro';
import { MARK_GRADIENT, MARK_SHIELD, MARK_SQUARES } from '@/components/icons';
import {
  deepLinkOf,
  forgetIntro,
  INTRO_FACTS_TIMEOUT_MS,
  INTRO_MAX_MS,
  INTRO_MS,
  shouldShowIntro,
} from '@/lib/intro';
import { t } from '@/lib/i18n';
import { setFlag } from '@/lib/prefs';
import { clearSession, setSession } from '@/lib/session';
import { dark } from '@/theme/tokens';
import RootLayout, { IntroLayer } from '@/app/_layout';

/**
 * The animated intro (redesign 2027, spec §4.5, frame 1.0 `Splash.dc.html`): only on a plain cold start,
 * never in front of an alert, a link or the app lock; at most 2.6 s, a tap skips it, no motion with
 * Reduce Motion.
 */

let mockSegments: string[] = ['(tabs)'];
const mockScreen = jest.fn((_props: { name: string; options?: { title?: string } }) => null);
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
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
    { Screen: (p: { name: string; options?: { title?: string } }) => mockScreen(p) },
  ),
  usePathname: () => '/',
  useSegments: () => mockSegments,
  ThemeProvider: ({ children }: { children?: unknown }) => children,
  DefaultTheme: { dark: false, colors: {}, fonts: {} },
}));
// The intro the layout renders is counted, so „never rendered“ covers every frame of the start.
jest.mock('@/components/intro', () => {
  const actual = jest.requireActual('@/components/intro');
  return { ...actual, Intro: jest.fn(actual.Intro) };
});
/* eslint-enable @typescript-eslint/no-require-imports */
const mockLinkingURL = jest.fn<string | null, []>(() => null);
jest.mock('expo-linking', () => ({
  getLinkingURL: () => mockLinkingURL(),
  createURL: (p: string) => `parkshield://${p}`,
  useURL: () => null,
}));
jest.mock('@/lib/funnel', () => ({ track: jest.fn() }));
// The real provider waits for native inset events that never come in tests.
jest.mock(
  'react-native-safe-area-context',
  () => jest.requireActual('react-native-safe-area-context/jest/mock').default,
);

const IntroSpy = Intro as unknown as jest.Mock;
const lastResponse = Notifications.getLastNotificationResponseAsync as jest.Mock;
const responseListener = Notifications.addNotificationResponseReceivedListener as jest.Mock;
const ALERT = '3f1e6a3c-1b2d-4c5e-8f90-1a2b3c4d5e6f';
const alertTap = {
  actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
  notification: {
    request: { content: { data: { alertId: ALERT, kind: 'alert' } }, trigger: null },
  },
};

const PLAIN = {
  coldStart: true,
  openedFromNotification: false,
  initialUrl: null,
  lockEnabled: false,
  provisional: false,
};

/** Lets pending promises (Keychain reads, the facts) settle without moving the fake clock. */
const flush = () => act(async () => {});
const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  forgetIntro();
  mockSegments = ['(tabs)'];
  mockLinkingURL.mockReturnValue(null);
  lastResponse.mockResolvedValue(null);
  (AccessibilityInfo.isReduceMotionEnabled as jest.Mock).mockResolvedValue(false);
  await setFlag('lockEnabled', false);
  await setFlag('mustSecure', false);
  await clearSession();
  // A signed-in start loads the alert list and the profile; nothing else matters here.
  global.fetch = jest.fn(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () => (String(url).includes('/v1/app/alerts') ? { alerts: [] } : {}),
  })) as unknown as typeof fetch;
});

afterEach(() => {
  jest.useRealTimers();
});

describe('shouldShowIntro', () => {
  it('is true only for a plain cold start', () => {
    expect(shouldShowIntro(PLAIN)).toBe(true);
    expect(shouldShowIntro({ ...PLAIN, coldStart: false })).toBe(false);
  });

  it('is false for a start from a notification', () => {
    expect(shouldShowIntro({ ...PLAIN, openedFromNotification: true })).toBe(false);
  });

  it.each([
    '/app/alerts/x',
    '/auth/open',
    '/app/zurueck',
    'parkshield://app/alerts/x',
    'https://park-shield.de/s/ABC',
  ])('is false for any initial URL (%s)', (initialUrl) => {
    expect(shouldShowIntro({ ...PLAIN, initialUrl })).toBe(false);
  });

  it('is false with the app lock on', () => {
    expect(shouldShowIntro({ ...PLAIN, lockEnabled: true })).toBe(false);
  });

  it('is false for a pay-first session that has not secured its e-mail yet', () => {
    expect(shouldShowIntro({ ...PLAIN, provisional: true })).toBe(false);
  });

  it('Expo Go’s own project URL is no deep link, every real link is', () => {
    expect(deepLinkOf(null)).toBeNull();
    expect(deepLinkOf('')).toBeNull();
    expect(deepLinkOf('exp://192.168.1.20:8081')).toBeNull();
    expect(deepLinkOf('exp://192.168.1.20:8081/--/app/alerts/x')).toBe(
      'exp://192.168.1.20:8081/--/app/alerts/x',
    );
    expect(deepLinkOf('parkshield://app/zurueck')).toBe('parkshield://app/zurueck');
    expect(deepLinkOf('https://park-shield.de/auth/open#t=x')).toBe(
      'https://park-shield.de/auth/open#t=x',
    );
  });
});

describe('the intro', () => {
  it('calls onDone after the animation, at most 2.6 s', async () => {
    const onDone = jest.fn();
    await render(<Intro onDone={onDone} />);
    await flush();
    await advance(2000);
    expect(onDone).not.toHaveBeenCalled();
    await advance(INTRO_MAX_MS - 2000);
    expect(onDone).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('every step of the timeline ends with the intro, and the intro within 2.6 s', () => {
    expect(INTRO_MS).toBeLessThanOrEqual(INTRO_MAX_MS);
    expect(INTRO_MAX_MS).toBeLessThanOrEqual(2600);
    const ends = [
      INTRO_TIMELINE.glow.at + INTRO_TIMELINE.glow.ms,
      INTRO_TIMELINE.shield.at + INTRO_TIMELINE.shield.ms,
      ...INTRO_TIMELINE.squares.map((at) => at + INTRO_TIMELINE.square),
      ...INTRO_TIMELINE.rings.map((at) => at + INTRO_TIMELINE.ring),
      INTRO_TIMELINE.sweep.at + INTRO_TIMELINE.sweep.ms,
      INTRO_TIMELINE.word.at + INTRO_TIMELINE.word.ms,
      INTRO_TIMELINE.tagline.at + INTRO_TIMELINE.tagline.ms,
      INTRO_TIMELINE.bar.at + INTRO_TIMELINE.bar.ms,
      INTRO_TIMELINE.fadeOut.at + INTRO_TIMELINE.fadeOut.ms,
    ];
    for (const end of ends) expect(end).toBeLessThanOrEqual(INTRO_MS);
    expect(INTRO_TIMELINE.fadeOut.at + INTRO_TIMELINE.fadeOut.ms).toBe(INTRO_MS);
  });

  it('calls onDone at once with Reduce Motion, and nothing moves', async () => {
    (AccessibilityInfo.isReduceMotionEnabled as jest.Mock).mockResolvedValue(true);
    const timing = jest.spyOn(Animated, 'timing');
    const onDone = jest.fn();
    await render(<Intro onDone={onDone} />);
    await flush();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(timing).not.toHaveBeenCalled();
    timing.mockRestore();
  });

  it('ends at once when Reduce Motion is switched on while it plays', async () => {
    const onDone = jest.fn();
    await render(<Intro onDone={onDone} />);
    await flush();
    const calls = (AccessibilityInfo.addEventListener as jest.Mock).mock.calls;
    const listener = calls.find(([name]) => name === 'reduceMotionChanged')?.[1] as (
      on: boolean,
    ) => void;
    await act(async () => listener(true));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('a tap skips it', async () => {
    const onDone = jest.fn();
    await render(<Intro onDone={onDone} />);
    await flush();
    await advance(500);
    await fireEvent.press(screen.getByTestId('intro'));
    expect(onDone).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('stops every animation and timer when it unmounts, and nothing loops', async () => {
    const stops: jest.Mock[] = [];
    const parallel = Animated.parallel;
    const spy = jest.spyOn(Animated, 'parallel').mockImplementation((anims, config) => {
      const composite = parallel(anims, config);
      const stop = jest.fn(composite.stop);
      stops.push(stop);
      return { ...composite, stop };
    });
    const loop = jest.spyOn(Animated, 'loop');
    const onDone = jest.fn();
    const view = await render(<Intro onDone={onDone} />);
    await flush();
    await advance(800);
    expect(stops.length).toBeGreaterThan(0);
    await view.unmount();
    for (const stop of stops) expect(stop).toHaveBeenCalled();
    await advance(5000);
    expect(onDone).not.toHaveBeenCalled();
    expect(loop).not.toHaveBeenCalled();
    spy.mockRestore();
    loop.mockRestore();
  });

  it('is one accessible element named „ParkShield“; its artwork is hidden', async () => {
    await render(<Intro onDone={jest.fn()} />);
    const root = screen.getByTestId('intro');
    expect(root.props.accessibilityLabel).toBe('ParkShield');
    expect(root.props.accessible).toBe(true);
    const art = screen.getByTestId('intro-art', { includeHiddenElements: true });
    expect(art.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(art.props.accessibilityElementsHidden).toBe(true);
    expect(screen.getAllByLabelText('ParkShield')).toHaveLength(1);
    // The whole layer is the modal view (VoiceOver stays inside it), not only the inner button.
    expect(screen.getByTestId('intro-root').props.accessibilityViewIsModal).toBe(true);
    expect(root.props.accessibilityViewIsModal).toBeUndefined();
  });

  it('the progress line never overlaps the tagline (360 × 640, text size 130 %)', async () => {
    await render(<Intro onDone={jest.fn()} />);
    const all = { includeHiddenElements: true };
    const layout = async (id: string, l: { y: number; height: number }) =>
      fireEvent(screen.getByTestId(id, all), 'layout', {
        nativeEvent: { layout: { x: 0, width: 360, ...l } },
      });
    const trackTop = (screenH: number) => {
      const bottom = StyleSheet.flatten(screen.getByTestId('intro-track', all).props.style).bottom;
      return screenH - Number(bottom) - 4;
    };
    // The words start 189 pt into the 150 pt logo stage, which is centred on the screen; at 130 %
    // the wordmark (46 × 1.3), the gap (10) and the tagline (24 × 1.3) are about 101 pt high.
    await layout('intro-art', { y: 0, height: 640 });
    await layout('intro-text', { y: 189, height: 101 });
    const textEnd = (640 - 150) / 2 + 189 + 101;
    expect(trackTop(640)).toBeGreaterThanOrEqual(textEnd + 16);
    expect(trackTop(640)).toBeLessThanOrEqual(640 - 4);
    // A tall phone with normal text keeps the frame's 110 pt.
    await layout('intro-art', { y: 0, height: 844 });
    await layout('intro-text', { y: 189, height: 80 });
    expect(StyleSheet.flatten(screen.getByTestId('intro-track', all).props.style).bottom).toBe(110);
    // No room below the words at all: the decorative line is left out rather than drawn over them.
    expect(introTrackBottom(480, 189 + 160)).toBeNull();
    await layout('intro-art', { y: 0, height: 480 });
    await layout('intro-text', { y: 189, height: 160 });
    expect(screen.queryByTestId('intro-track', all)).toBeNull();
  });

  it('first frame: the navy splash colour and the real logo, centred, nothing else visible', async () => {
    await render(<Intro onDone={jest.fn()} />);
    const root = screen.getByTestId('intro-bg', { includeHiddenElements: true });
    expect(StyleSheet.flatten(root.props.style).backgroundColor).toBe(dark.introBg);
    const shield = screen.getByTestId('intro-shield-path', { includeHiddenElements: true });
    expect(shield.props.d).toBe(MARK_SHIELD);
    const k = 150 / 32;
    MARK_SQUARES.forEach(([x, y, size, r, fill], i) => {
      const sq = StyleSheet.flatten(
        screen.getByTestId(`intro-square-${i}`, { includeHiddenElements: true }).props.style,
      );
      expect(sq).toEqual(
        expect.objectContaining({
          left: x * k,
          top: y * k,
          width: size * k,
          height: size * k,
          borderRadius: r * k,
          backgroundColor: fill,
          transform: [{ scale: 1 }],
        }),
      );
    });
    for (const id of [
      'intro-glow',
      'intro-words',
      'intro-ring-0',
      'intro-ring-1',
      'intro-ring-2',
    ]) {
      const style = StyleSheet.flatten(
        screen.getByTestId(id, { includeHiddenElements: true }).props.style,
      );
      expect([id, style.opacity]).toEqual([id, 0]);
    }
  });

  it('the cover before the facts are known is the same first frame', async () => {
    await render(<IntroCover mark />);
    const root = screen.getByTestId('intro-cover');
    expect(StyleSheet.flatten(root.props.style).backgroundColor).toBe(dark.introBg);
    expect(screen.getByTestId('intro-shield-path', { includeHiddenElements: true }).props.d).toBe(
      MARK_SHIELD,
    );
    expect(screen.getAllByTestId(/^intro-square-/, { includeHiddenElements: true })).toHaveLength(
      5,
    );
    expect(screen.queryByText('Shield', { includeHiddenElements: true })).toBeNull();
  });

  it('the cover without the mark is the plain navy background', async () => {
    await render(<IntroCover mark={false} />);
    const root = screen.getByTestId('intro-cover');
    expect(StyleSheet.flatten(root.props.style).backgroundColor).toBe(dark.introBg);
    expect(screen.queryByTestId('intro-shield-path', { includeHiddenElements: true })).toBeNull();
  });

  it('says „ParkShield“ and „Ihr Auto ist erreichbar.“ with the yellow word', async () => {
    await render(<Intro onDone={jest.fn()} />);
    expect(screen.getByText('Shield', { includeHiddenElements: true }).props.style).toEqual(
      expect.objectContaining({ color: dark.highlight }),
    );
    expect(screen.getByText('erreichbar.', { includeHiddenElements: true }).props.style).toEqual(
      expect.objectContaining({ color: dark.highlightYellow }),
    );
  });

  it('the logo geometry is the website’s (apps/web/lib/brand-mark.ts)', () => {
    const src = readFileSync(join(__dirname, '../../../web/lib/brand-mark.ts'), 'utf8');
    expect(/MARK_SHIELD = '([^']+)'/.exec(src)?.[1]).toBe(MARK_SHIELD);
    expect([.../MARK_GRADIENT = \['(#\w+)', '(#\w+)'\]/.exec(src)!.slice(1)]).toEqual([
      ...MARK_GRADIENT,
    ]);
    const squares = [...src.matchAll(/\[([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+), '(#\w+)'\]/g)].map(
      (m) => [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4]), m[5]],
    );
    expect(squares).toEqual(MARK_SQUARES.map((s) => [...s]));
  });
});

describe('the intro in the root layout', () => {
  it('a plain cold start plays it over the app, which is already mounted and routed beneath', async () => {
    const view = await render(<RootLayout />);
    await flush();
    expect(screen.getByTestId('intro')).toBeTruthy();
    // providers, the gate's routing and the navigator run underneath, not after the intro
    expect(screen.getByTestId('stack-child', { includeHiddenElements: true })).toBeTruthy();
    // … hidden from screen readers while the intro (the modal view) lies over them
    expect(screen.queryByTestId('stack-child')).toBeNull();
    expect(mockRouter.replace).toHaveBeenCalledWith('/willkommen');
    await advance(INTRO_MAX_MS);
    expect(screen.queryByTestId('intro')).toBeNull();
    expect(screen.queryByTestId('intro-cover')).toBeNull();
    expect(screen.getByTestId('stack-child')).toBeTruthy();
    // once per process: a second mount (Android re-creating the activity) shows nothing
    await view.unmount();
    IntroSpy.mockClear();
    await render(<RootLayout />);
    await flush();
    await advance(INTRO_MAX_MS);
    expect(IntroSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId('intro-cover')).toBeNull();
  });

  it('a cold start from an alert notification never shows it, and the alert opens at once', async () => {
    await setSession('s'.repeat(43));
    lastResponse.mockResolvedValue(alertTap);
    await render(<RootLayout />);
    await flush();
    expect(screen.queryByTestId('intro-cover')).toBeNull();
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/alerts/[id]',
      params: { id: ALERT },
    });
    await advance(INTRO_MAX_MS);
    expect(IntroSpy).not.toHaveBeenCalled();
  });

  it('a cold start with the app lock on never shows it', async () => {
    await setSession('s'.repeat(43));
    await setFlag('lockEnabled', true);
    await render(<RootLayout />);
    await flush();
    expect(screen.queryByTestId('intro-cover')).toBeNull();
    expect(screen.getByTestId('lock-screen')).toBeTruthy();
    await advance(INTRO_MAX_MS);
    expect(IntroSpy).not.toHaveBeenCalled();
  });

  it('a cold start from the lock-protected alert notification never shows it either', async () => {
    await setSession('s'.repeat(43));
    await setFlag('lockEnabled', true);
    lastResponse.mockResolvedValue(alertTap);
    await render(<RootLayout />);
    await flush();
    await advance(INTRO_MAX_MS);
    expect(IntroSpy).not.toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/alerts/[id]',
      params: { id: ALERT },
    });
  });

  it.each([
    `parkshield://app/alerts/${ALERT}`,
    'https://park-shield.de/auth/open#t=abcdefghijklmnopqrstuvwxyz',
    'https://park-shield.de/app/zurueck',
    'https://park-shield.de/s/ABCDEFGH',
  ])('a cold start from a link (%s) never shows it', async (url) => {
    mockLinkingURL.mockReturnValue(url);
    await render(<RootLayout />);
    await flush();
    expect(screen.queryByTestId('intro-cover')).toBeNull();
    await advance(INTRO_MAX_MS);
    expect(IntroSpy).not.toHaveBeenCalled();
  });

  it('a cold start with a purchase that waits for „Konto sichern“ never shows it (pay first)', async () => {
    await setSession('p'.repeat(43), 'provisional');
    await setFlag('mustSecure', true);
    mockSegments = [''];
    await render(<RootLayout />);
    await flush();
    expect(screen.queryByTestId('intro-cover')).toBeNull();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/konto-sichern');
    await advance(INTRO_MAX_MS);
    expect(IntroSpy).not.toHaveBeenCalled();
  });

  it('facts that stay unknown fall through to the app within a few hundred ms', async () => {
    lastResponse.mockReturnValue(new Promise(() => undefined));
    await render(<RootLayout />);
    await flush();
    // only the navy cover meanwhile, never white and never the animation
    expect(screen.getByTestId('intro-cover')).toBeTruthy();
    await advance(INTRO_FACTS_TIMEOUT_MS);
    expect(screen.queryByTestId('intro-cover')).toBeNull();
    expect(screen.getByTestId('stack-child')).toBeTruthy();
    await advance(INTRO_MAX_MS);
    expect(IntroSpy).not.toHaveBeenCalled();
  });

  it('an app that iOS woke in the background (silent push) never shows it later', async () => {
    // (React Native's jest mock makes `currentState` a function; the real one is the state string.)
    const real = Object.getOwnPropertyDescriptor(AppState, 'currentState')!;
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
    try {
      await render(<RootLayout />);
      await flush();
      expect(screen.queryByTestId('intro-cover')).toBeNull();
      await advance(INTRO_MAX_MS);
      expect(IntroSpy).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(AppState, 'currentState', real);
    }
  });

  it('the privacy screen has the name of its Konto row: „Datenschutz-Einstellungen“', async () => {
    await render(<RootLayout />);
    await flush();
    const daten = mockScreen.mock.calls.map(([p]) => p).find((p) => p.name === 'daten');
    expect(daten?.options?.title).toBe(t('measureLink'));
    expect(t('measureLink')).toBe('Datenschutz-Einstellungen');
  });

  it('a notification tap that arrives while it plays ends it at once', async () => {
    await render(<RootLayout />);
    await flush();
    await advance(400);
    expect(screen.getByTestId('intro')).toBeTruthy();
    await act(async () => {
      for (const [listener] of responseListener.mock.calls)
        (listener as (r: unknown) => void)(alertTap);
    });
    expect(screen.queryByTestId('intro')).toBeNull();
  });
});

describe('the cover while fonts and language load', () => {
  const shield = () => screen.queryByTestId('intro-shield-path', { includeHiddenElements: true });

  it('keeps the logo when the start settles to „no intro“ before the app is ready', async () => {
    const onDone = jest.fn();
    await render(<IntroLayer phase="pending" ready={false} onDone={onDone} />);
    expect(shield()).toBeTruthy();
    // The facts say „no intro“ while fonts and language still load: the logo stays (no plain navy).
    await screen.rerender(<IntroLayer phase="off" ready={false} onDone={onDone} />);
    expect(screen.getByTestId('intro-cover')).toBeTruthy();
    expect(shield()).toBeTruthy();
    // The app is there: the cover goes.
    await screen.rerender(<IntroLayer phase="off" ready onDone={onDone} />);
    expect(screen.queryByTestId('intro-cover')).toBeNull();
  });

  it('a start without the intro from the first frame stays plain navy', async () => {
    await render(<IntroLayer phase="off" ready={false} onDone={jest.fn()} />);
    expect(screen.getByTestId('intro-cover')).toBeTruthy();
    expect(shield()).toBeNull();
  });
});
