import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  Animated,
  Easing,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { coachNext, leaveDemo, setCoach, useDemo, type CoachStep } from '@/lib/demo-mode';
import { t, type Key } from '@/lib/i18n';
import { space, type as typeScale, useTheme } from '@/theme/tokens';
import { useReducedMotion } from './celebration';

/** How far (pt) a slide's text starts to the right before it slides into place. */
export const COACH_SHIFT = 16;

/** Each card is a short deck of slides (owner request 2026-12-19): little text per slide. */
const SLIDES: Record<Exclude<CoachStep, null>, Key[]> = {
  welcome: ['coachWelcome1', 'coachWelcome2', 'coachTry1', 'coachTry2', 'coachTry3'],
  try: ['coachTry1', 'coachTry2', 'coachTry3'],
  push: ['demoPushNeeded'],
  unavailable: ['demoPushUnavailable'],
  reply: ['coachReply1', 'coachReply2', 'coachReply3'],
  done: ['coachDone'],
};

interface Router {
  push: (href: Href) => void;
  replace: (href: Href) => void;
}

/**
 * The demo's guide (owner request 2026-12-18/19): one calm card at the bottom. Its text comes slide by
 * slide („Weiter“ or a swipe), with dots that say where the visitor is; only the last slide has
 * „Verstanden“. No spotlight, no ring; the screen stays usable around it. The last card leads to the
 * sign-up (or the paywall) or lets the visitor keep looking around.
 */
export function Coach({
  account,
  router,
  tabBarTop,
}: {
  account: boolean;
  router?: Router;
  /** Distance of the floating tab bar's upper edge from the screen bottom; the card sits above it. */
  tabBarTop?: number;
}) {
  const c = useTheme();
  const nav = useRouter();
  const reduced = useReducedMotion();
  const { active, coach } = useDemo();
  const slides = useMemo(() => (coach ? SLIDES[coach] : []), [coach]);
  const [index, setIndex] = useState(0);
  // The slide-in offset of the text (0 = in place). Only a short shift, never a fade: on the device the
  // native opacity animation from 0 stayed at 0 and the card showed no text (owner's recording
  // 2026-12-20). JS-driven, so a re-render always commits the value the animation is at, and a stuck or
  // skipped animation leaves the text fully visible a few points off at worst.
  const enter = useRef(new Animated.Value(0)).current;

  // A new card starts at its first slide.
  useEffect(() => setIndex(0), [coach]);

  const text = slides[index] ? t(slides[index]) : null;
  const last = index >= slides.length - 1;

  useEffect(() => {
    if (!active || !text) return;
    AccessibilityInfo.announceForAccessibility(text);
    if (reduced) {
      enter.setValue(0);
      return;
    }
    enter.setValue(COACH_SHIFT);
    const anim = Animated.timing(enter, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [active, text, reduced, enter]);

  const go = (step: 1 | -1) => setIndex((i) => Math.min(Math.max(i + step, 0), slides.length - 1));

  // A swipe left shows the next slide, a swipe right the one before.
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) =>
          Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
        onPanResponderRelease: (_e, g) => {
          if (g.dx < -40) go(1);
          else if (g.dx > 40) go(-1);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slides.length],
  );

  if (!active || !coach || !text) return null;
  return (
    <SafeAreaView
      edges={tabBarTop === undefined ? ['bottom'] : []}
      pointerEvents="box-none"
      style={[
        StyleSheet.absoluteFill,
        { justifyContent: 'flex-end' },
        tabBarTop !== undefined && { paddingBottom: tabBarTop },
      ]}
    >
      <View
        testID="coach"
        {...swipe.panHandlers}
        style={[s.card, { backgroundColor: c.coachBg, shadowColor: '#000' }]}
      >
        <Animated.View
          testID="coach-text"
          accessibilityLiveRegion="polite"
          style={{ transform: [{ translateX: enter }] }}
        >
          <Text style={[typeScale.body, { color: c.coachFg }]}>{text}</Text>
        </Animated.View>
        {slides.length > 1 && (
          <View
            style={s.dots}
            accessible
            accessibilityLabel={t('coachSlide', { n: index + 1, total: slides.length })}
          >
            {slides.map((k, i) => (
              <View
                key={k}
                style={[
                  s.dot,
                  i === index
                    ? { backgroundColor: c.coachAccent, width: 24 }
                    : { backgroundColor: c.coachDot },
                ]}
              />
            ))}
          </View>
        )}
        {coach === 'done' ? (
          <>
            <CoachButton
              label={t('coachProtect')}
              onPress={() => leaveDemo(router ?? nav, account)}
              testID="coach-protect"
            />
            <CoachButton
              label={t('coachStay')}
              quiet
              onPress={() => setCoach(null)}
              testID="coach-stay"
            />
          </>
        ) : last ? (
          <CoachButton label={t('coachOk')} onPress={coachNext} testID="coach-ok" />
        ) : (
          <CoachButton label={t('coachNext')} onPress={() => go(1)} testID="coach-next" />
        )}
      </View>
    </SafeAreaView>
  );
}

/** The card's pill button (`.cbtn`): blue with white text, or the quiet grey one (`.cbtn.alt`). */
function CoachButton({
  label,
  onPress,
  quiet,
  testID,
}: {
  label: string;
  onPress: () => void;
  quiet?: boolean;
  testID: string;
}) {
  const c = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        { backgroundColor: quiet ? c.coachAlt : c.coachAccent, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <Text style={[typeScale.label, s.buttonText, { color: quiet ? c.coachFg : c.actionFg }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  buttonText: { fontWeight: '700', textAlign: 'center' },
  card: {
    marginHorizontal: space.md,
    marginBottom: space.md,
    padding: space.md,
    gap: space.sm,
    borderRadius: 26,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 2 },
  dot: { height: 6, width: 6, borderRadius: 3 },
});
