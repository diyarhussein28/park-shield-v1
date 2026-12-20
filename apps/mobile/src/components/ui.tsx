import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type PressableProps,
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

/**
 * How far the keyboard reaches into a screen whose bottom is the window's lower edge (D10): RN reports
 * the keyboard's height above the navigation bar (`imeInsets.bottom - barInsets.bottom` in
 * ReactRootView), and the bar it also covers is the bottom inset. 0 while it is closed, and for a
 * floating keyboard (RN then reports a negative height).
 */
export function keyboardLift(keyboardHeight: number, bottomInset: number): number {
  return keyboardHeight > 0 ? Math.round(keyboardHeight + bottomInset) : 0;
}

/**
 * Android only (simulator screen test 2026-12-20, D10): with edge-to-edge (SDK 58) the window no
 * longer shrinks for the keyboard, so a focused field near the bottom stayed under it. This is the
 * room to give the keyboard; iOS answers 0 (its scroll view adjusts its own insets, D4).
 */
function useAndroidKeyboardLift(bottomInset: number): number {
  const [height, setHeight] = useState(() =>
    Platform.OS === 'android' && Keyboard.isVisible() ? (Keyboard.metrics()?.height ?? 0) : 0,
  );
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return keyboardLift(height, bottomInset);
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
  const lift = useAndroidKeyboardLift(insets.bottom);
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
    <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]} edges={['left', 'right']}>
      <ScrollView
        testID="screen-scroll"
        // Android: the keyboard's room comes off the scroll view; the native scroll view then keeps
        // the focused field in view as it shrinks (D10). Always 0 on iOS.
        style={lift ? { marginBottom: lift } : undefined}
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
