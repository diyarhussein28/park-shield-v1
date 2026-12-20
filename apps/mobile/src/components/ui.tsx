import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardMetrics,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type PressableProps,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, space, touch, type as typeScale, useTheme } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { TAB_BAR_SPACE } from './tab-bar';
import { Illustration, type IllustrationName } from './illustration';

export { useTheme, type Theme } from '@/theme/tokens';

/**
 * Bottom padding of a scroll view that runs to the screen's lower edge (simulator screen test
 * 2026-12-20, D2): the content scrolls on under the home indicator / navigation bar instead of being
 * cut off in a hard line above it, and its last row still ends clear of them. On iOS a scroll view
 * with `contentInsetAdjustmentBehavior="automatic"` adds the bottom safe-area inset itself; Android
 * (and an iOS scroll view without automatic insets, `autoInset: false`) needs it in the padding. A tab
 * screen adds the floating tab bar's space.
 */
export function scrollEndPadding(
  bottomInset: number,
  { tabBar = false, autoInset = true }: { tabBar?: boolean; autoInset?: boolean } = {},
  os: string = Platform.OS,
): number {
  return (autoInset && os === 'ios' ? 0 : bottomInset) + (tabBar ? TAB_BAR_SPACE : 0);
}

/** How far the keyboard's top (window coordinates) reaches into a frame ending at `frameBottom`. */
export function keyboardOverlap(frameBottom: number, keyboardTop: number): number {
  return Math.max(0, Math.round(frameBottom - keyboardTop));
}

/**
 * Fallback when the frame cannot be measured: RN reports the keyboard's height above the navigation
 * bar (`imeInsets.bottom - barInsets.bottom` in ReactRootView), and the bar it also covers is the
 * bottom inset. 0 while it is closed, and for a floating keyboard (RN then reports a negative height).
 * It assumes the window did not shrink for the keyboard; the measured overlap does not.
 */
export function keyboardLift(keyboardHeight: number, bottomInset: number): number {
  return keyboardHeight > 0 ? Math.round(keyboardHeight + bottomInset) : 0;
}

type ScreenFrame = ComponentRef<typeof SafeAreaView>;

/** Space kept between the focused field and the keyboard's top (D10). */
export const FIELD_GAP = 16;
/** Android: the wait after the last keyboard event or layout pass before the focused field is checked. */
export const SETTLE_MS = 250;
/** Android: how often to look, while the keyboard is open, whether another field got the focus. */
export const FOCUS_POLL_MS = 300;

/**
 * How far to scroll so the focused field ends FIELD_GAP above the visible bottom (the keyboard's top),
 * all in window coordinates; 0 when it already does. Never so far that the field's top leaves the
 * visible area (a multiline field taller than it).
 */
export function focusScrollDelta(a: {
  inputTop: number;
  inputBottom: number;
  visibleTop: number;
  visibleBottom: number;
}): number {
  const hidden = a.inputBottom + FIELD_GAP - a.visibleBottom;
  if (hidden <= 0) return 0;
  return Math.max(0, Math.round(Math.min(hidden, a.inputTop - a.visibleTop)));
}

/** How close (dp) a measured window/screen gap must be to 0 or the top inset to count as that. */
export const SNAP_TOLERANCE = 12;

/**
 * Android: RN's `measureInWindow` and the keyboard's `screenY` are not always in the same coordinates.
 * Without RN's edge-to-edge flag (Expo Go on the Pixel 9), window coordinates start below the status
 * bar (RootViewUtil subtracts the top system-bar inset, which is the safe-area top inset), while
 * `screenY` counts from the screen's top: about 52–54 dp apart there, which put the margin and the
 * field's scroll short by exactly that (device log 2026-12-20). So the gap is either 0 or the top inset.
 * It is measured while the keyboard is closed, when every stack screen's frame reaches the screen's
 * bottom (screen height − frame bottom), and snapped to one of the two; null = it tells nothing.
 */
export function snapWindowOffset(raw: number, topInset: number): number | null {
  if (!Number.isFinite(raw)) return null;
  if (Math.abs(raw - topInset) <= SNAP_TOLERANCE) return topInset;
  if (Math.abs(raw) <= SNAP_TOLERANCE) return 0;
  return null;
}

/**
 * Tolerance (dp) for „the field is in this screen's content“: its place in the window must match its
 * place in the content (measureLayout) minus the scroll offset, seen from the screen's frame.
 */
export const OWN_TOLERANCE = 12;

/**
 * Where to scroll so the focused field ends FIELD_GAP above the keyboard, or null for „leave it“.
 * `fieldTop` is the field's place in this screen's scroll content (measureLayout against the content);
 * `fieldWindowY`, `frameTop`/`frameHeight` and `keyboardTop` are window coordinates; `offset` is the
 * current scroll offset. A field whose window place does not match its content place is not in this
 * screen's content: Fabric measures a field inside a Modal (its own root, e.g. the „Bin gleich zurück“
 * sheet rendered inside a screen) up to the modal only, so measureLayout alone does not tell.
 */
export function revealTarget(a: {
  fieldTop: number;
  fieldHeight: number;
  fieldWindowY: number;
  frameTop: number;
  frameHeight: number;
  keyboardTop: number;
  offset: number;
}): number | null {
  if (!Object.values(a).every(Number.isFinite) || a.fieldHeight <= 0 || a.frameHeight <= 0)
    return null;
  const expectedY = a.frameTop + a.fieldTop - a.offset;
  if (Math.abs(a.fieldWindowY - expectedY) > OWN_TOLERANCE) return null;
  const delta = focusScrollDelta({
    inputTop: a.fieldWindowY,
    inputBottom: a.fieldWindowY + a.fieldHeight,
    visibleTop: a.frameTop,
    visibleBottom: Math.min(a.frameTop + a.frameHeight, a.keyboardTop),
  });
  return delta > 0 ? a.offset + delta : null;
}

/** Runs `fn`; any error means „do nothing“ (keyboard listeners, timers and measure callbacks never throw). */
function safely(fn: () => void): void {
  try {
    fn();
  } catch {
    // A view that is gone or cannot be measured: leave the screen as it is.
  }
}

/**
 * Android only (simulator screen test 2026-12-20, D10): the room to give the keyboard at the bottom of
 * a Screen. Measured, not assumed: the screen's frame (the scroll view's extent without this margin)
 * in the window against the keyboard's top, on every keyboard event and every layout pass of the frame
 * while it is open. So it converges instead of stacking, and it is 0 where Android shrank the window
 * or root for the keyboard itself (the 2× margin seen on the Pixel 9 emulator with the height-based
 * value). The keyboard's top is converted into window coordinates first (snapWindowOffset). The
 * reported height is only the fallback when measuring fails. iOS answers 0 (its scroll view adjusts
 * its own insets, D4); `remeasure` is then a no-op.
 */
function useAndroidKeyboardLift(
  frame: RefObject<ScreenFrame | null>,
  scroll: RefObject<ScrollViewInstance | null>,
  bottomInset: number,
  topInset: number,
): {
  lift: number;
  remeasure: () => void;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
} {
  const android = Platform.OS === 'android';
  const [lift, setLift] = useState(0);
  const keyboard = useRef<KeyboardMetrics | null>(
    android && Keyboard.isVisible() ? (Keyboard.metrics() ?? null) : null,
  );
  const offset = useRef(0);
  /** Window coordinates = screen coordinates − this (see snapWindowOffset); null until measured. */
  const windowOffset = useRef<number | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  const focused = useRef<unknown>(null);

  /**
   * Round 3: the native scroll view brings the field only partly into view while the margin changes
   * (Pixel 9: the label at the keyboard's edge, the box under it). Once everything has settled, the
   * focused field is measured in this screen's content and in the window, and the scroll view scrolled
   * by what is still hidden, plus FIELD_GAP (`revealTarget`). Every measure and the scroll are guarded:
   * a failure leaves the screen as it is.
   */
  const reveal = useCallback(() => {
    const k = keyboard.current;
    if (!k) return;
    safely(() => {
      const view = scroll.current;
      const content = view?.getInnerViewRef?.();
      const node = frame.current;
      const input = TextInput.State.currentlyFocusedInput();
      const off = windowOffset.current;
      if (!view || !content || !node || !input || off === null) return;
      // The keyboard's top in the same (window) coordinates as every measureInWindow here.
      const keyboardTop = k.screenY - off;
      node.measureInWindow((_fx: number, frameTop: number, _fw: number, frameHeight: number) =>
        safely(() =>
          input.measureLayout(
            content,
            (_l, fieldTop, _w, fieldHeight) =>
              safely(() =>
                input.measureInWindow((_ix, fieldWindowY) =>
                  safely(() => {
                    if (keyboard.current !== k) return;
                    const y = revealTarget({
                      fieldTop,
                      fieldHeight,
                      fieldWindowY,
                      frameTop,
                      frameHeight,
                      keyboardTop,
                      offset: offset.current,
                    });
                    if (y !== null) view.scrollTo({ y, animated: true });
                  }),
                ),
              ),
            // Not in this screen's content (another screen): leave it.
            () => undefined,
          ),
        ),
      );
    });
  }, [frame, scroll]);
  /** Every keyboard event, layout pass and focus change restarts the wait: one check when all is still. */
  const settleThenReveal = useCallback(() => {
    if (settle.current) clearTimeout(settle.current);
    settle.current = setTimeout(reveal, SETTLE_MS);
  }, [reveal]);

  /**
   * Measures the frame. Keyboard closed: learns the window/screen offset (the frame then reaches the
   * screen's bottom). Keyboard open: the margin = frame bottom − keyboard top, both in window
   * coordinates; the reported height is the fallback when the frame or the offset is not known.
   */
  const remeasure = useCallback(() => {
    if (!android) return;
    const k = keyboard.current;
    const fallback = () => {
      if (!k) return;
      setLift(keyboardLift(k.height, bottomInset));
      settleThenReveal();
    };
    const node = frame.current;
    if (typeof node?.measureInWindow !== 'function') return fallback();
    try {
      node.measureInWindow((_x: number, y: number, _w: number, h: number) =>
        safely(() => {
          if (!Number.isFinite(y) || !Number.isFinite(h) || h <= 0) return fallback();
          if (!k) {
            if (keyboard.current) return; // Opened meanwhile: its own event measures again.
            const raw = Dimensions.get('screen').height - (y + h);
            const snapped = snapWindowOffset(raw, topInset);
            if (snapped !== null) windowOffset.current = snapped;
            return;
          }
          // The keyboard closed or changed while this was measured: its own event measures again.
          if (keyboard.current !== k) return;
          const off = windowOffset.current;
          if (off === null) return fallback();
          setLift(keyboardOverlap(y + h, k.screenY - off));
          settleThenReveal();
        }),
      );
    } catch {
      fallback();
    }
  }, [android, frame, bottomInset, topInset, settleThenReveal]);

  useEffect(() => {
    if (!android) return;
    const stopLooking = () => {
      if (settle.current) clearTimeout(settle.current);
      if (poll.current) clearInterval(poll.current);
      settle.current = null;
      poll.current = null;
    };
    // Focus moving to another field while the keyboard stays open fires no keyboard event, and RN
    // has no focus event that bubbles to the screen: look every FOCUS_POLL_MS while it is open.
    const startLooking = () => {
      safely(() => {
        focused.current = TextInput.State.currentlyFocusedInput();
      });
      if (poll.current) return;
      poll.current = setInterval(
        () =>
          safely(() => {
            const now = TextInput.State.currentlyFocusedInput();
            if (now && now !== focused.current) {
              focused.current = now;
              settleThenReveal();
            }
          }),
        FOCUS_POLL_MS,
      );
    };
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      keyboard.current = e.endCoordinates;
      startLooking();
      remeasure();
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      keyboard.current = null;
      stopLooking();
      setLift(0);
    });
    // Learn the window/screen offset now (keyboard closed), or, on a screen opened while the
    // keyboard was already up (no show event for it), measure the margin.
    if (keyboard.current) startLooking();
    remeasure();
    return () => {
      show.remove();
      hide.remove();
      stopLooking();
    };
  }, [android, remeasure, settleThenReveal]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = e.nativeEvent.contentOffset.y;
  }, []);
  return { lift, remeasure, onScroll: android ? onScroll : undefined };
}

export function Screen({
  children,
  scroll = true,
  tabBar = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** A tab screen: leave room below the content for the floating tab bar. */
  tabBar?: boolean;
}) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const frame = useRef<ScreenFrame>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { lift, remeasure, onScroll } = useAndroidKeyboardLift(
    frame,
    scrollRef,
    insets.bottom,
    insets.top,
  );
  const body = <View style={s.screenBody}>{children}</View>;
  if (!scroll)
    return (
      <SafeAreaView
        style={[s.screen, { backgroundColor: c.bg }]}
        edges={['bottom', 'left', 'right']}
      >
        {body}
      </SafeAreaView>
    );
  // No bottom edge here: the scroll view runs to the screen edge, the inset is in its content (D2).
  return (
    <SafeAreaView
      ref={frame}
      // Android, keyboard open: a frame that changes (the window or root shrank for the keyboard)
      // is measured again, so the margin follows it (D10).
      onLayout={remeasure}
      style={[s.screen, { backgroundColor: c.bg }]}
      edges={['left', 'right']}
    >
      <ScrollView
        ref={scrollRef}
        testID="screen-scroll"
        // Android: the keyboard's room comes off the scroll view, and the focused field is then
        // scrolled above the keyboard (D10). Always 0 on iOS.
        style={lift ? { marginBottom: lift } : undefined}
        // Android: the current offset, for scrolling the focused field into view (undefined on iOS).
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          s.scroll,
          { paddingBottom: scrollEndPadding(insets.bottom, { tabBar }) },
        ]}
        // iOS: the focused field scrolls above the keyboard (D4; Android: `lift` above).
        automaticallyAdjustKeyboardInsets
        // A tap on a button while the keyboard is open presses the button (not only closes it).
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * An opaque strip in the app's navy behind the status bar (clock, Dynamic Island), exactly the top
 * safe-area inset high, laid over the screen's top edge: on the tab screens and the SMS step the content
 * scrolled under the clock with nothing behind it (owner's recording 2026-12-20). It covers only the
 * status bar area, so the screens' own insets stay as they are; it takes no touches and is no element
 * for screen readers. Nothing without a top inset.
 */
export function StatusBarStrip() {
  const c = useTheme();
  const { top } = useSafeAreaInsets();
  if (top <= 0) return null;
  return (
    <View
      testID="status-bar-strip"
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.statusStrip, { height: top, backgroundColor: c.bg }]}
    />
  );
}

/**
 * Screen title. With `highlight` (a substring of `children`) that part is drawn in the highlight
 * colour (blue, or yellow with `tone="yellow"`); the text still wraps and scales with Dynamic Type.
 */
export function Title({
  children,
  highlight,
  tone = 'blue',
}: {
  children: ReactNode;
  highlight?: string;
  tone?: 'blue' | 'yellow';
}) {
  const c = useTheme();
  const at = typeof children === 'string' && highlight ? children.indexOf(highlight) : -1;
  return (
    <Text accessibilityRole="header" style={[typeScale.title, { color: c.fg }]}>
      {at >= 0 && typeof children === 'string' && highlight ? (
        <>
          {children.slice(0, at)}
          <Text style={{ color: tone === 'yellow' ? c.highlightYellow : c.highlight }}>
            {highlight}
          </Text>
          {children.slice(at + highlight.length)}
        </>
      ) : (
        children
      )}
    </Text>
  );
}

export function P({
  children,
  muted,
  style,
}: {
  children: ReactNode;
  muted?: boolean;
  style?: object;
}) {
  const c = useTheme();
  return <Text style={[typeScale.body, { color: muted ? c.muted : c.fg }, style]}>{children}</Text>;
}

/**
 * Primary · secondary · ghost · danger · accent (the logo's yellow, the paywall's order button like the
 * website's); 56 pt high pills, `lg` 58 pt (the alert's „Ich komme“).
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  busy,
  disabled,
  accessibilityHint,
  testID,
}: {
  label: string;
  onPress: PressableProps['onPress'];
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
  size?: 'md' | 'lg';
  busy?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
}) {
  const c = useTheme();
  const bg =
    variant === 'primary'
      ? c.action
      : variant === 'danger'
        ? c.danger
        : variant === 'accent'
          ? c.accent
          : variant === 'secondary'
            ? c.glass
            : 'transparent';
  const fg =
    variant === 'primary'
      ? c.actionFg
      : variant === 'danger'
        ? c.dangerFg
        : variant === 'accent'
          ? c.accentFg
          : variant === 'secondary'
            ? c.fg
            : c.highlight;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        {
          minHeight: size === 'lg' ? touch.primaryAction : touch.button,
          backgroundColor: bg,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
        variant === 'secondary' && { borderWidth: 1, borderColor: c.glassBorder },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Text
          style={[typeScale.body, s.buttonText, { color: fg }, size === 'lg' && { fontSize: 19 }]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Banner({
  tone = 'info',
  children,
  style,
  testID,
}: {
  tone?: 'info' | 'ok' | 'warn' | 'err';
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const c = useTheme();
  const [bg, fg] = {
    info: [c.infoBg, c.infoFg],
    ok: [c.successBg, c.successFg],
    warn: [c.warningBg, c.warningFg],
    err: [c.dangerBg, c.dangerText],
  }[tone];
  return (
    <View
      testID={testID}
      accessibilityRole={tone === 'err' ? 'alert' : 'summary'}
      accessibilityLiveRegion="polite"
      style={[s.banner, { backgroundColor: bg }, style]}
    >
      {typeof children === 'string' ? (
        <Text style={[typeScale.body, { color: fg }]}>{children}</Text>
      ) : (
        children
      )}
    </View>
  );
}

/** Glass surface, 1 px glass border, radius 22, padding 16. */
export function Card({
  children,
  style,
  testID,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const c = useTheme();
  return (
    <View
      testID={testID}
      style={[s.card, { backgroundColor: c.glass, borderColor: c.glassBorder }, style]}
    >
      {children}
    </View>
  );
}

/** A card with a header and an optional one-line intro. */
export function Section({
  title,
  intro,
  children,
  style,
}: {
  title: string;
  intro?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  return (
    <Card style={style}>
      <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg }]}>
        {title}
      </Text>
      {intro ? (
        <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>{intro}</Text>
      ) : null}
      {children}
    </Card>
  );
}

/**
 * The canvas' yellow chip (`.chip.y`, an open alert): a translucent yellow over the dark page with a
 * light yellow text (about 10:1 on `bg`, alert-screen.test checks it).
 */
export const YELLOW_CHIP = { bg: 'rgba(250,204,21,0.16)', fg: '#fde68a' } as const;

/** Small status pill. */
export function Chip({
  children,
  tone = 'info',
  dot,
  icon,
  testID,
}: {
  children: string;
  tone?: 'info' | 'ok' | 'warn' | 'urgent' | 'neutral' | 'yellow';
  /** An 8 pt live dot before the text. */
  dot?: boolean;
  /** A 14 pt icon before the text (canvas `.chip svg`), in the text colour. */
  icon?: IconName;
  testID?: string;
}) {
  const c = useTheme();
  const [bg, fg] = {
    info: [c.infoBg, c.infoFg],
    ok: [c.successBg, c.successFg],
    warn: [c.warningBg, c.warningFg],
    urgent: [c.dangerBg, c.dangerText],
    neutral: [c.secondary, c.secondaryFg],
    yellow: [YELLOW_CHIP.bg, YELLOW_CHIP.fg],
  }[tone];
  return (
    <View testID={testID} style={[s.chip, { backgroundColor: bg }]}>
      {dot ? <View testID="chip-dot" style={[s.chipDot, { backgroundColor: fg }]} /> : null}
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      {/* A long text wraps inside the pill instead of running out of its card (D8, 360 dp). */}
      <Text style={[typeScale.caption, s.chipText, { color: fg }]}>{children}</Text>
    </View>
  );
}

/** Friendly empty state: illustration slot, title, one sentence, one action. */
export function EmptyState({
  illustration,
  title,
  text,
  action,
}: {
  illustration: IllustrationName;
  title: string;
  text: string;
  action?: { label: string; onPress: () => void };
}) {
  const c = useTheme();
  return (
    <View style={s.empty}>
      <Illustration name={illustration} />
      <Text
        accessibilityRole="header"
        style={[typeScale.heading, { color: c.fg, textAlign: 'center' }]}
      >
        {title}
      </Text>
      <Text style={[typeScale.body, { color: c.muted, textAlign: 'center' }]}>{text}</Text>
      {action && <Button label={action.label} variant="secondary" onPress={action.onPress} />}
    </View>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const c = useTheme();
  const now = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now }}
      style={[s.bar, { backgroundColor: c.secondary }]}
    >
      <View style={[s.barFill, { width: `${now}%`, backgroundColor: c.primary }]} />
    </View>
  );
}

export function Loading() {
  const c = useTheme();
  return (
    <View style={[s.center, { backgroundColor: c.bg }]} accessibilityLabel="…">
      <ActivityIndicator color={c.primary} size="large" />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1 },
  screenBody: { flex: 1, padding: space.lg, gap: space.md },
  statusStrip: { position: 'absolute', top: 0, left: 0, right: 0 },
  button: {
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontWeight: '700', textAlign: 'center' },
  banner: { borderRadius: radius.md, padding: space.md + 2, gap: space.sm },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: space.lg,
    gap: space.sm,
  },
  chip: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  chipText: { fontWeight: '700', flexShrink: 1 },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  empty: {
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.xxl,
    paddingHorizontal: space.lg,
  },
  bar: { height: 10, borderRadius: radius.pill, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radius.pill },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl },
});
