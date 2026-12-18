import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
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
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';
import { useReducedMotion } from './celebration';
import { Button } from './ui';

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
export function Coach({ account, router }: { account: boolean; router?: Router }) {
  const c = useTheme();
  const nav = useRouter();
  const reduced = useReducedMotion();
  const { active, coach } = useDemo();
  const slides = useMemo(() => (coach ? SLIDES[coach] : []), [coach]);
  const [index, setIndex] = useState(0);
  const enter = useRef(new Animated.Value(1)).current;

  // A new card starts at its first slide.
  useEffect(() => setIndex(0), [coach]);

  const text = slides[index] ? t(slides[index]) : null;
  const last = index >= slides.length - 1;

  useEffect(() => {
    if (!active || !text) return;
    AccessibilityInfo.announceForAccessibility(text);
    if (reduced) return;
    enter.setValue(0);
    Animated.timing(enter, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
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
  const shift = enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] });
  return (
    <SafeAreaView
      edges={['bottom']}
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]}
    >
      <View
        testID="coach"
        {...swipe.panHandlers}
        style={[s.card, { backgroundColor: c.bg, borderColor: c.border, shadowColor: '#000' }]}
      >
        <Animated.View
          accessibilityLiveRegion="polite"
          style={{ opacity: enter, transform: [{ translateX: shift }] }}
        >
          <Text style={[typeScale.body, { color: c.fg }]}>{text}</Text>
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
                    ? { backgroundColor: c.primary, width: 18 }
                    : { backgroundColor: c.border },
                ]}
              />
            ))}
          </View>
        )}
        {coach === 'done' ? (
          <>
            <Button
              label={t('coachProtect')}
              onPress={() => leaveDemo(router ?? nav, account)}
              testID="coach-protect"
            />
            <Button
              label={t('coachStay')}
              variant="secondary"
              onPress={() => setCoach(null)}
              testID="coach-stay"
            />
          </>
        ) : last ? (
          <Button label={t('coachOk')} onPress={coachNext} testID="coach-ok" />
        ) : (
          <Button label={t('coachNext')} onPress={() => go(1)} testID="coach-next" />
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  card: {
    marginHorizontal: space.md,
    marginBottom: space.md,
    padding: space.md,
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.lg,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingVertical: 2 },
  dot: { height: 6, width: 6, borderRadius: 3 },
});
