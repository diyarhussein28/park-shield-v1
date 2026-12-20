import type * as ReactTypes from 'react';
import type * as RN from 'react-native';
import {
  DeviceEventEmitter,
  Dimensions,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Field, ListRow, Segmented } from './form';
import { StepProgress } from './list';
import { TAB_BAR_SPACE } from './tab-bar';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ProgressBar,
  Screen,
  Section,
  StatusBarStrip,
  Title,
  FIELD_GAP,
  FOCUS_POLL_MS,
  OWN_TOLERANCE,
  SETTLE_MS,
  focusScrollDelta,
  keyboardLift,
  revealTarget,
  snapWindowOffset,
  keyboardOverlap,
  scrollEndPadding,
} from './ui';

/**
 * Where the screen's frame sits in the window (what `measureInWindow` answers): `'none'` = it cannot be
 * measured, `'throw'` = measuring throws, a height of 0 = an unusable answer.
 */
let mockFrame: { y: number; height: number } | 'none' | 'throw' = { y: 0, height: 923 };
/** The safe-area insets (an iPhone with a home indicator unless a test sets the Pixel 9's). */
let mockInsets = { top: 62, bottom: 34, left: 0, right: 0 };
// The safe area as plain views with their props (edges), on an iPhone with a home indicator.
jest.mock('react-native-safe-area-context', () => {
  const React = jest.requireActual<typeof ReactTypes>('react');
  const { View } = jest.requireActual<typeof RN>('react-native');
  return {
    SafeAreaView: ({ ref, ...props }: { ref?: ReactTypes.Ref<unknown> }) => {
      React.useImperativeHandle(ref, () =>
        mockFrame === 'none'
          ? {}
          : {
              measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => {
                if (mockFrame === 'throw')
                  throw new Error('Cannot convert undefined value to object');
                if (mockFrame !== 'none') cb(0, mockFrame.y, 411, mockFrame.height);
              },
            },
      );
      return React.createElement(View, { testID: 'safe-area', ...props });
    },
    useSafeAreaInsets: () => mockInsets,
  };
});

/** The display height RN reports as `screen` (the keyboard's screenY is measured in it). */
const realScreen = Dimensions.get('screen');
const setScreenHeight = (height: number) =>
  Dimensions.set({
    window: { ...Dimensions.get('window'), height },
    screen: { ...realScreen, height },
  });
afterAll(() => Dimensions.set({ window: Dimensions.get('window'), screen: realScreen }));

type AnyStyle = Parameters<typeof StyleSheet.flatten>[0];
const style = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(
    (typeof el.props.style === 'function'
      ? (el.props.style as (s: { pressed: boolean }) => unknown)({ pressed: false })
      : el.props.style) as AnyStyle,
  ) as Record<string, unknown>;

it('buttons are 56 pt pills, the large one 58; ghost has no border', async () => {
  await render(
    <>
      <Button label="Normal" onPress={() => {}} />
      <Button label="Ich komme" size="lg" onPress={() => {}} />
      <Button label="Leise" variant="ghost" onPress={() => {}} />
    </>,
  );
  expect(style(screen.getByLabelText('Normal')).minHeight).toBe(56);
  expect(style(screen.getByLabelText('Ich komme')).minHeight).toBe(58);
  expect(style(screen.getByLabelText('Normal')).borderRadius).toBe(999);
  expect(style(screen.getByLabelText('Leise')).borderWidth ?? 0).toBe(0);
});

it('an empty state shows title, text and its one action', async () => {
  const go = jest.fn();
  await render(
    <EmptyState
      illustration="empty-alerts"
      title="Keine Warnungen"
      text="Wenn jemand scannt, sehen Sie es hier."
      action={{ label: 'Aufkleber testen', onPress: go }}
    />,
  );
  expect(screen.getByText('Keine Warnungen')).toBeTruthy();
  expect(screen.getByText('Wenn jemand scannt, sehen Sie es hier.')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Aufkleber testen'));
  expect(go).toHaveBeenCalled();
});

it('a segmented control marks the chosen option and reports a change', async () => {
  const change = jest.fn();
  await render(
    <Segmented
      legend="Sprache"
      options={['de', 'en'] as const}
      value="de"
      onChange={change}
      label={(v) => (v === 'de' ? 'Deutsch' : 'English')}
    />,
  );
  expect(screen.getByLabelText('Deutsch').props.accessibilityState.checked).toBe(true);
  expect(screen.getByLabelText('English').props.accessibilityState.checked).toBe(false);
  await fireEvent.press(screen.getByLabelText('English'));
  expect(change).toHaveBeenCalledWith('en');
  expect(style(screen.getByLabelText('English')).minHeight).toBeGreaterThanOrEqual(48);
});

it('the progress bar exposes its value', async () => {
  await render(<ProgressBar percent={40} label="Schutz" />);
  expect(screen.getByLabelText('Schutz').props.accessibilityValue).toEqual({
    min: 0,
    max: 100,
    now: 40,
  });
});

it('a list row reads title and summary, and is at least 48 pt high', async () => {
  const open = jest.fn();
  await render(<ListRow icon="bell" title="Benachrichtigungen" text="2 Geräte" onPress={open} />);
  const row = screen.getByLabelText('Benachrichtigungen, 2 Geräte');
  expect(style(row).minHeight).toBeGreaterThanOrEqual(48);
  await fireEvent.press(row);
  expect(open).toHaveBeenCalled();
});

it('sections have a header; chips and inputs use the website roles', async () => {
  await render(
    <Section title="Rechnungen" intro="Alle Belege">
      <Chip tone="urgent">Dringend</Chip>
      <Field label="E-Mail" value="" onChangeText={() => {}} />
    </Section>,
  );
  expect(screen.getByRole('header', { name: 'Rechnungen' })).toBeTruthy();
  expect(screen.getByText('Alle Belege')).toBeTruthy();
  expect(screen.getByText('Dringend')).toBeTruthy();
  // Input outline: the website's border-strong (3:1 for UI boundaries), not the faint card border.
  expect(style(screen.getByLabelText('E-Mail')).borderColor).toBe('#64748b');
});

it('a title highlights one word', async () => {
  await render(<Title highlight="erreichbar">Ihr Auto ist erreichbar.</Title>);
  expect(style(screen.getByText('erreichbar')).color).toBe('#60a5fa');
  await render(
    <Title highlight="Auto" tone="yellow">
      Ihr Auto
    </Title>,
  );
  expect(style(screen.getByText('Auto')).color).toBe('#facc15');
});

it('a highlighted title can grow with large text: no line limit, no fixed height', async () => {
  const text = 'Ihr Auto ist erreichbar, auch wenn Sie nicht da sind.';
  await render(<Title highlight="erreichbar">{text}</Title>);
  const header = screen.getByRole('header');
  const word = screen.getByText('erreichbar');
  for (const el of [header, word]) {
    expect(el.props.numberOfLines).toBeUndefined();
    expect(el.props.allowFontScaling).not.toBe(false);
    const st = style(el);
    expect(st.height).toBeUndefined();
    expect(st.maxHeight).toBeUndefined();
  }
  expect(style(header).lineHeight).toBeGreaterThan(0);
  const flat = (n: unknown): string =>
    Array.isArray(n)
      ? n.map(flat).join('')
      : typeof n === 'string'
        ? n
        : n && typeof n === 'object' && 'props' in n
          ? flat((n as { props: { children?: unknown } }).props.children)
          : '';
  expect(flat(header.props.children)).toBe(text);
});

it('a card is glass', async () => {
  await render(
    <Card>
      <Chip dot>Live</Chip>
    </Card>,
  );
  const card = screen.getByText('Live').parent!.parent!;
  expect(style(card).backgroundColor).toBe('rgba(255,255,255,0.055)');
  expect(style(card).borderRadius).toBe(22);
  expect(screen.getByTestId('chip-dot')).toBeTruthy();
});

it('a row is at least 60 pt and shows its icon tile and value', async () => {
  await render(
    <ListRow icon="bell" iconTone="yellow" title="Sprache" value="Deutsch" onPress={() => {}} />,
  );
  const row = screen.getByRole('button');
  expect(style(row).minHeight).toBeGreaterThanOrEqual(60);
  expect(screen.getByText('Deutsch')).toBeTruthy();
  const tile = screen.getByTestId('row-icon-tile');
  expect(style(tile).width).toBe(40);
  expect(style(tile).height).toBe(40);
  expect(style(tile).borderRadius).toBe(12);
  expect(screen.getByTestId('row-chevron')).toBeTruthy();
});

it('step progress shows a back button only with onBack', async () => {
  const back = jest.fn();
  const view = await render(<StepProgress step={1} total={3} label="Schritt 1 von 3" />);
  expect(screen.queryByLabelText('Zurück')).toBeNull();
  expect(screen.getByText('1 von 3')).toBeTruthy();
  await view.rerender(<StepProgress step={1} total={3} label="Schritt 1 von 3" onBack={back} />);
  await fireEvent.press(screen.getByLabelText('Zurück'));
  expect(back).toHaveBeenCalled();
});

describe('Screen (simulator screen test 2026-12-20)', () => {
  it('D2: a scroll screen runs to the bottom edge, the bottom inset goes into its content', async () => {
    await render(
      <Screen>
        <Text>Inhalt</Text>
      </Screen>,
    );
    // No bottom edge on the frame: nothing cuts the scrolled content off above the home indicator.
    expect(screen.getByTestId('safe-area').props.edges).toEqual(['left', 'right']);
    const scroll = screen.getByTestId('screen-scroll');
    // iOS adds the home-indicator inset to the content itself (automatic insets), so no double space.
    expect(scroll.props.contentInsetAdjustmentBehavior).toBe('automatic');
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom).toBe(0);
  });

  it('D2: a tab screen keeps the room for the floating tab bar', async () => {
    await render(
      <Screen tabBar>
        <Text>Inhalt</Text>
      </Screen>,
    );
    const scroll = screen.getByTestId('screen-scroll');
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom).toBe(
      TAB_BAR_SPACE,
    );
  });

  it('D2: a screen that does not scroll keeps the bottom safe area', async () => {
    await render(
      <Screen scroll={false}>
        <Text>Inhalt</Text>
      </Screen>,
    );
    expect(screen.getByTestId('safe-area').props.edges).toEqual(['bottom', 'left', 'right']);
    expect(screen.queryByTestId('screen-scroll')).toBeNull();
  });

  it('D4: on iOS the focused field scrolls above the keyboard; a tap on a button still presses it', async () => {
    await render(
      <Screen>
        <Text>Inhalt</Text>
      </Screen>,
    );
    const scroll = screen.getByTestId('screen-scroll');
    expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
    expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  });
});

describe('scrollEndPadding (D2)', () => {
  it('iOS with automatic insets: the system adds the home indicator, the padding does not', () => {
    expect(scrollEndPadding(34, {}, 'ios')).toBe(0);
    expect(scrollEndPadding(34, { tabBar: true }, 'ios')).toBe(TAB_BAR_SPACE);
  });
  it('Android: the navigation bar inset is in the padding, so the last row stays above it', () => {
    expect(scrollEndPadding(48, {}, 'android')).toBe(48);
    expect(scrollEndPadding(48, { tabBar: true }, 'android')).toBe(48 + TAB_BAR_SPACE);
  });
  it('a scroll view without automatic insets carries the inset on iOS too', () => {
    expect(scrollEndPadding(34, { autoInset: false }, 'ios')).toBe(34);
    expect(scrollEndPadding(34, { autoInset: false, tabBar: true }, 'ios')).toBe(
      34 + TAB_BAR_SPACE,
    );
  });
});

it('D8: a long chip shrinks and wraps inside its parent instead of running out of it', async () => {
  const text = 'Aktiv · verlängert sich am 20.12.2027';
  await render(
    <Chip tone="ok" dot testID="long-chip">
      {text}
    </Chip>,
  );
  expect(style(screen.getByTestId('long-chip')).maxWidth).toBe('100%');
  const label = screen.getByText(text);
  expect(style(label).flexShrink).toBe(1);
  expect(label.props.numberOfLines).toBeUndefined();
  // The dot keeps its size next to the wrapped text.
  expect(style(screen.getByTestId('chip-dot')).flexShrink ?? 0).toBe(0);
});

describe('the keyboard on Android (simulator screen test 2026-12-20, D10)', () => {
  // A 411 × 923 dp window; RN reports the keyboard's top (screenY) and its height above the bar.
  const keyboard = (event: 'keyboardDidShow' | 'keyboardDidHide', screenY = 923, height = 0) =>
    act(() => {
      DeviceEventEmitter.emit(event, {
        endCoordinates: { height, screenX: 0, screenY, width: 411 },
      });
    });
  const lift = () =>
    StyleSheet.flatten(screen.getByTestId('screen-scroll').props.style)?.marginBottom ?? 0;
  const layout = (height: number) =>
    act(() => {
      fireEvent(screen.getByTestId('safe-area'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 411, height } },
      });
    });
  const onAndroid = async (run: () => Promise<void>) => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await render(
        <Screen>
          <Text>Inhalt</Text>
        </Screen>,
      );
      await run();
    } finally {
      os.restore();
    }
  };
  beforeEach(() => {
    mockFrame = { y: 0, height: 923 };
    mockInsets = { top: 62, bottom: 34, left: 0, right: 0 };
    // Edge-to-edge window coordinates: the frame (closed keyboard) ends at the screen's bottom.
    setScreenHeight(923);
    // RN's Keyboard module remembers an open keyboard across tests: start closed.
    DeviceEventEmitter.emit('keyboardDidHide', { endCoordinates: { height: 0, screenY: 923 } });
  });

  it('keyboardOverlap: how far the keyboard reaches into the frame, never below 0', () => {
    expect(keyboardOverlap(923, 628)).toBe(295);
    expect(keyboardOverlap(628, 628)).toBe(0);
    expect(keyboardOverlap(600, 628)).toBe(0);
  });

  it('keyboardLift (fallback): the keyboard plus the navigation bar; nothing while it is closed', () => {
    expect(keyboardLift(300, 34)).toBe(334);
    expect(keyboardLift(0, 34)).toBe(0);
    // A floating keyboard covers nothing at the bottom (RN reports a negative height then).
    expect(keyboardLift(-34, 34)).toBe(0);
  });

  it('Android: the scroll view gives way exactly to the keyboard measured in the window', () =>
    onAndroid(async () => {
      // A screen under a stack header: its frame starts at 88 and ends at the window bottom.
      mockFrame = { y: 88, height: 835 };
      expect(lift()).toBe(0);
      await keyboard('keyboardDidShow', 628, 247);
      // 923 − 628, not the reported height plus the bar (247 + 34).
      expect(lift()).toBe(295);
      // A taller keyboard (emoji panel): a new show event, measured again.
      await keyboard('keyboardDidShow', 578, 297);
      expect(lift()).toBe(345);
      await keyboard('keyboardDidHide');
      expect(lift()).toBe(0);
    }));

  it('converges instead of stacking: a layout pass measures again, and a window that shrank itself needs no room', () =>
    onAndroid(async () => {
      await keyboard('keyboardDidShow', 628, 247);
      expect(lift()).toBe(295);
      // The frame (without the margin) is unchanged: the same room, not twice.
      await layout(923);
      expect(lift()).toBe(295);
      // Android shrank the window / root for the keyboard as well: the frame ends at its top.
      mockFrame = { y: 0, height: 628 };
      await layout(628);
      expect(lift()).toBe(0);
      // No layout while the keyboard is closed changes anything.
      await keyboard('keyboardDidHide');
      mockFrame = { y: 0, height: 923 };
      await layout(923);
      expect(lift()).toBe(0);
    }));

  it('falls back to the reported height when the frame cannot be measured', () => {
    mockFrame = 'none';
    return onAndroid(async () => {
      await keyboard('keyboardDidShow', 628, 247);
      // The bottom inset in this file is 34.
      expect(lift()).toBe(281);
    });
  });

  it('falls back to the reported height when the measurement is unusable', () =>
    onAndroid(async () => {
      mockFrame = { y: 0, height: 0 };
      await keyboard('keyboardDidShow', 628, 247);
      expect(lift()).toBe(281);
    }));

  it('iOS: no extra room, the scroll view adjusts its own insets (no double adjustment)', async () => {
    await render(
      <Screen>
        <Text>Inhalt</Text>
      </Screen>,
    );
    await keyboard('keyboardDidShow', 628, 247);
    await layout(923);
    expect(lift()).toBe(0);
    expect(screen.getByTestId('screen-scroll').props.automaticallyAdjustKeyboardInsets).toBe(true);
  });
});

describe('the focused field on Android (simulator screen test 2026-12-20, D10 round 3)', () => {
  /** This screen's scroll content (what getInnerViewRef answers). */
  const content = { name: 'content' };
  /**
   * A focused field: `top` in this screen's content, `windowY` in the window (by default where the
   * content puts it: frame top + top − offset). Its methods use `this`, like Fabric's elements, so an
   * unbound call fails (the crash of 9cac033).
   */
  class Field {
    constructor(
      public top: number,
      public windowY: number,
      public fail: 'layout' | 'window' | 'outside' | null = null,
      public height = 48,
    ) {}
    measureLayout(rel: unknown, ok: (...a: number[]) => void, fail: () => void) {
      if (this.fail === 'layout') throw new Error('Cannot convert undefined value to object');
      if (rel !== content || this.fail === 'outside') return fail();
      ok(24, this.top, 363, this.height);
    }
    measureInWindow(cb: (...a: number[]) => void) {
      if (this.fail === 'window') throw new Error('Cannot convert undefined value to object');
      cb(24, this.windowY, 363, this.height);
    }
  }
  const keyboard = (event: 'keyboardDidShow' | 'keyboardDidHide', screenY = 923, height = 0) =>
    act(() => {
      DeviceEventEmitter.emit(event, {
        endCoordinates: { height, screenX: 0, screenY, width: 411 },
      });
    });
  const wait = (ms: number) =>
    act(() => {
      jest.advanceTimersByTime(ms);
    });
  let focused: unknown;
  let scrollTo: jest.SpyInstance;
  let os: { restore: () => void };
  beforeEach(() => {
    jest.useFakeTimers();
    DeviceEventEmitter.emit('keyboardDidHide', { endCoordinates: { height: 0, screenY: 923 } });
    mockFrame = { y: 0, height: 923 };
    mockInsets = { top: 62, bottom: 34, left: 0, right: 0 };
    setScreenHeight(923);
    focused = new Field(600, 600);
    jest
      .spyOn(TextInput.State, 'currentlyFocusedInput')
      .mockImplementation(
        () => focused as ReturnType<typeof TextInput.State.currentlyFocusedInput>,
      );
    jest.spyOn(ScrollView.prototype, 'getInnerViewRef').mockImplementation(() => content as never);
    // The preset's ScrollView mock shares one jest.fn per method across tests: start with no calls.
    scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => undefined);
    scrollTo.mockClear();
    os = jest.replaceProperty(Platform, 'OS', 'android');
  });
  afterEach(() => {
    os.restore();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });
  const show = () =>
    render(
      <Screen>
        <Text>Inhalt</Text>
      </Screen>,
    );
  const scrolled = (y: number) =>
    act(() =>
      fireEvent.scroll(screen.getByTestId('screen-scroll'), {
        nativeEvent: { contentOffset: { x: 0, y } },
      }),
    );

  it('focusScrollDelta: nothing while the field is visible with its gap, else the overlap plus the gap', () => {
    const visible = { visibleTop: 88, visibleBottom: 628 };
    // Ends 16 dp or more above the keyboard: no scroll.
    expect(focusScrollDelta({ inputTop: 500, inputBottom: 548, ...visible })).toBe(0);
    expect(focusScrollDelta({ inputTop: 564, inputBottom: 612, ...visible })).toBe(0);
    // The label at the keyboard's edge, the box 20–30 dp under it (the Pixel 9 finding).
    expect(focusScrollDelta({ inputTop: 610, inputBottom: 658, ...visible })).toBe(
      658 - 628 + FIELD_GAP,
    );
    // Wholly under the keyboard.
    expect(focusScrollDelta({ inputTop: 700, inputBottom: 748, ...visible })).toBe(136);
    // Never so far that the field's top leaves the visible area (a tall multiline field).
    expect(focusScrollDelta({ inputTop: 300, inputBottom: 900, ...visible })).toBe(212);
    expect(FIELD_GAP).toBe(16);
  });

  it('revealTarget: scrolls by the overlap plus the gap only for a field of this screen', () => {
    const base = { fieldHeight: 48, frameTop: 88, frameHeight: 835, keyboardTop: 628 };
    // In the content at 612, scrolled 100: in the window at 88 + 612 − 100 = 600 → 36 more.
    expect(revealTarget({ ...base, fieldTop: 612, fieldWindowY: 600, offset: 100 })).toBe(136);
    // Visible: leave it.
    expect(revealTarget({ ...base, fieldTop: 412, fieldWindowY: 400, offset: 100 })).toBeNull();
    // Small differences (rounding, a scroll still settling) are tolerated …
    expect(
      revealTarget({ ...base, fieldTop: 612, fieldWindowY: 600 + OWN_TOLERANCE, offset: 100 }),
    ).not.toBeNull();
    // … a field whose window place does not fit this content is not ours (a Modal's field:
    // Fabric gives its place in the modal, which here is also its window place).
    expect(revealTarget({ ...base, fieldTop: 600, fieldWindowY: 600, offset: 0 })).toBeNull();
    expect(revealTarget({ ...base, fieldTop: 600, fieldWindowY: 600, offset: 300 })).toBeNull();
    // Unusable numbers: leave it.
    expect(revealTarget({ ...base, fieldTop: NaN, fieldWindowY: 600, offset: 0 })).toBeNull();
    expect(
      revealTarget({ ...base, fieldHeight: 0, fieldTop: 600, fieldWindowY: 600, offset: 0 }),
    ).toBeNull();
  });

  it('scrolls the hidden field above the keyboard once the keyboard and the margin have settled', async () => {
    await show();
    // The user had scrolled 100 dp before tapping the field (content 700 → window 600).
    await scrolled(100);
    focused = new Field(700, 600);
    await keyboard('keyboardDidShow', 628, 247);
    expect(scrollTo).not.toHaveBeenCalled();
    await wait(SETTLE_MS);
    // Field bottom 648 + 16 − keyboard top 628 = 36, from the current offset 100.
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 136, animated: true });
  });

  it('does not scroll a field that is already visible', async () => {
    focused = new Field(400, 400);
    await show();
    await keyboard('keyboardDidShow', 628, 247);
    await wait(SETTLE_MS);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('checks again after the frame changed (the margin converged), not before it settled', async () => {
    await show();
    await keyboard('keyboardDidShow', 628, 247);
    await wait(SETTLE_MS - 50);
    // Android shrank the root as well: a layout pass restarts the wait.
    mockFrame = { y: 0, height: 628 };
    await act(() => {
      fireEvent(screen.getByTestId('safe-area'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 411, height: 628 } },
      });
    });
    await wait(SETTLE_MS - 50);
    expect(scrollTo).not.toHaveBeenCalled();
    await wait(50);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith({ y: 36, animated: true });
  });

  it('a field that gets the focus while the keyboard stays open is brought into view too', async () => {
    focused = new Field(400, 400);
    await show();
    await keyboard('keyboardDidShow', 628, 247);
    await wait(SETTLE_MS);
    expect(scrollTo).not.toHaveBeenCalled();
    // The next field (no keyboard event: same keyboard).
    focused = new Field(700, 700);
    await wait(FOCUS_POLL_MS + SETTLE_MS);
    expect(scrollTo).toHaveBeenCalledWith({ y: 136, animated: true });
  });

  it('leaves a field of another screen alone (measureLayout fails)', async () => {
    focused = new Field(600, 600, 'outside');
    await show();
    await keyboard('keyboardDidShow', 628, 247);
    await wait(SETTLE_MS + FOCUS_POLL_MS);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('leaves a field in a sheet alone (the „Bin gleich zurück“ Modal inside the screen)', async () => {
    await show();
    await scrolled(100);
    // Fabric measures it up to the modal only: content place 600, window place 600, offset 100.
    focused = new Field(600, 600);
    await keyboard('keyboardDidShow', 628, 247);
    await wait(SETTLE_MS + FOCUS_POLL_MS);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  describe('Pixel 9 in Expo Go: window coordinates start below the status bar (device log 2026-12-20)', () => {
    // 411 × 923.4 dp screen, status bar 52 dp, navigation bar 24 dp. measureInWindow answers from
    // below the status bar, the keyboard's screenY from the screen's top.
    beforeEach(() => {
      mockInsets = { top: 52, bottom: 24, left: 0, right: 0 };
      setScreenHeight(923.4);
      mockFrame = { y: 56, height: 813.3 };
    });

    it('snapWindowOffset: the measured gap is the status bar (or 0 on edge-to-edge window coordinates)', () => {
      // 923.4 − (56 + 813.3) = 54.1 → the 52 dp status bar.
      expect(snapWindowOffset(923.4 - 869.3, 52)).toBe(52);
      expect(snapWindowOffset(0.4, 52)).toBe(0);
      // A frame that does not reach the screen's bottom tells nothing.
      expect(snapWindowOffset(300, 52)).toBeNull();
      expect(snapWindowOffset(NaN, 52)).toBeNull();
    });

    it('the margin is the keyboard measured in the same coordinates (290, not 238)', async () => {
      await show();
      await keyboard('keyboardDidShow', 631.2, 268.2);
      // Frame bottom 869.3 − keyboard top in window coordinates (631.2 − 52 = 579.2).
      expect(StyleSheet.flatten(screen.getByTestId('screen-scroll').props.style).marginBottom).toBe(
        290,
      );
    });

    it('scrolls the field by what the keyboard really covers plus the gap (≈ 52 + 16)', async () => {
      await show();
      await scrolled(310.9);
      // measureLayout 835.8 in the content, measureInWindow 581 (= 56 + 835.8 − 310.9), 50.3 high.
      focused = new Field(835.8, 581, null, 50.3);
      await keyboard('keyboardDidShow', 631.2, 268.2);
      await wait(SETTLE_MS);
      // Field bottom 631.3 + 16 − visible bottom 579.2 = 68.1 → 68, from the offset 310.9.
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo.mock.calls[0][0].y).toBeCloseTo(310.9 + 68, 5);
      expect(scrollTo.mock.calls[0][0].animated).toBe(true);
    });

    it('still converges when Android shrinks the screen for the keyboard as well', async () => {
      await show();
      await keyboard('keyboardDidShow', 631.2, 268.2);
      // The frame now ends at the keyboard's top (579.2 in window coordinates): no extra room.
      mockFrame = { y: 56, height: 523.2 };
      await act(() => {
        fireEvent(screen.getByTestId('safe-area'), 'layout', {
          nativeEvent: { layout: { x: 0, y: 0, width: 411, height: 523.2 } },
        });
      });
      expect(
        StyleSheet.flatten(screen.getByTestId('screen-scroll').props.style)?.marginBottom ?? 0,
      ).toBe(0);
    });

    it('without a known offset (the frame never reached the bottom) it falls back and does not scroll', async () => {
      mockFrame = { y: 56, height: 500 };
      await show();
      await keyboard('keyboardDidShow', 631.2, 268.2);
      // The reported height plus the navigation bar.
      expect(StyleSheet.flatten(screen.getByTestId('screen-scroll').props.style).marginBottom).toBe(
        292,
      );
      await wait(SETTLE_MS + FOCUS_POLL_MS);
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['no focused field (null)', () => null],
    ['no focused field (undefined)', () => undefined],
    ['measureLayout throws', () => new Field(600, 600, 'layout')],
    ["the field's measureInWindow throws", () => new Field(600, 600, 'window')],
    ['an object that is no element', () => ({})],
  ])('never throws and never scrolls: %s', async (_name, make) => {
    focused = make();
    await show();
    await keyboard('keyboardDidShow', 628, 247);
    await wait(SETTLE_MS + FOCUS_POLL_MS * 2);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('never throws and never scrolls when the frame cannot be measured (it throws)', async () => {
    mockFrame = 'throw';
    await show();
    await keyboard('keyboardDidShow', 628, 247);
    // The margin falls back to the reported height (247 + 34) …
    expect(StyleSheet.flatten(screen.getByTestId('screen-scroll').props.style).marginBottom).toBe(
      281,
    );
    await wait(SETTLE_MS + FOCUS_POLL_MS);
    // … and nothing is scrolled.
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('never throws when looking for the focused field fails', async () => {
    (TextInput.State.currentlyFocusedInput as jest.Mock).mockImplementation(() => {
      throw new Error('gone');
    });
    await show();
    await keyboard('keyboardDidShow', 628, 247);
    await wait(SETTLE_MS + FOCUS_POLL_MS * 2);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('stops looking once the keyboard is closed', async () => {
    await show();
    await keyboard('keyboardDidShow', 628, 247);
    await keyboard('keyboardDidHide');
    await wait(SETTLE_MS + FOCUS_POLL_MS * 3);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('iOS: never scrolls itself (automaticallyAdjustKeyboardInsets does)', async () => {
    os.restore();
    await show();
    await keyboard('keyboardDidShow', 628, 247);
    await wait(SETTLE_MS + FOCUS_POLL_MS);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('screen-scroll').props.onScroll).toBeUndefined();
  });
});

describe('the navy strip behind the status bar (owner recording 2026-12-20)', () => {
  const insets = mockInsets;
  afterEach(() => {
    mockInsets = insets;
  });

  it('is exactly the top inset high, opaque navy, over the top edge, and takes no touches', async () => {
    mockInsets = { top: 62, bottom: 34, left: 0, right: 0 };
    await render(<StatusBarStrip />);
    const strip = screen.getByTestId('status-bar-strip', { includeHiddenElements: true });
    expect(style(strip)).toMatchObject({
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      height: 62,
      backgroundColor: '#0b1220',
    });
    expect(strip.props.pointerEvents).toBe('none');
    // decoration: no element for screen readers
    expect(screen.queryByTestId('status-bar-strip')).toBeNull();
  });

  it('follows the inset (an Android status bar) and is not there without one', async () => {
    mockInsets = { top: 24, bottom: 0, left: 0, right: 0 };
    const view = await render(<StatusBarStrip />);
    expect(
      style(screen.getByTestId('status-bar-strip', { includeHiddenElements: true })).height,
    ).toBe(24);
    await view.unmount();
    mockInsets = { top: 0, bottom: 0, left: 0, right: 0 };
    await render(<StatusBarStrip />);
    expect(screen.queryByTestId('status-bar-strip', { includeHiddenElements: true })).toBeNull();
  });
});
