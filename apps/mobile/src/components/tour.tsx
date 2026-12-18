import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { t } from '@/lib/i18n';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';
import { useReducedMotion } from './celebration';
import { Button } from './ui';

/**
 * Guided tour of the demo (owner request 2026-12-18): the screen is dimmed except the element the step
 * talks about, a ring pulses around it, and a bubble explains it with „Weiter“ and „Tour überspringen“.
 * A tap on the highlighted element does what the element does and moves on. With „Bewegung reduzieren“
 * the ring stands still; screen readers get the bubble as a modal and hear its text.
 */
export interface TourStep {
  /** Id of a target registered with `useTourTarget`. */
  target: string;
  text: string;
  /** What a tap on the highlighted element does (the element's own action). */
  onTargetPress?: () => void;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Anything that can say where it is on the screen (every native View). */
interface Measurable {
  measureInWindow: (cb: (x: number, y: number, width: number, height: number) => void) => void;
}
const Ctx = createContext<Map<string, Measurable | null> | null>(null);

export function TourProvider({ children }: { children: ReactNode }) {
  const targets = useMemo(() => new Map<string, Measurable | null>(), []);
  return <Ctx.Provider value={targets}>{children}</Ctx.Provider>;
}

/** A ref callback for the element a step points at. */
export function useTourTarget(id: string) {
  const targets = useContext(Ctx);
  return useCallback(
    (node: Measurable | null) => {
      targets?.set(id, node);
    },
    [targets, id],
  );
}

/** Wraps the element a step points at (a plain View that can be measured on Android too). */
export function TourTarget({ id, children }: { id: string; children: ReactNode }) {
  const ref = useTourTarget(id);
  return (
    <View ref={ref} collapsable={false}>
      {children}
    </View>
  );
}

const PAD = 8;

function measure(node: Measurable | null | undefined): Promise<Rect | null> {
  return new Promise((resolve) => {
    if (!node?.measureInWindow) return resolve(null);
    let done = false;
    node.measureInWindow((x, y, width, height) => {
      done = true;
      resolve(width > 0 && height > 0 ? { x, y, width, height } : null);
    });
    // Some test and old platform paths never call back: show the bubble without a cut-out then.
    setTimeout(() => !done && resolve(null), 300);
  });
}

export function Tour({
  steps,
  visible,
  onDone,
}: {
  steps: TourStep[];
  visible: boolean;
  /** Called after the last step and after „Tour überspringen“ (with skipped = true). */
  onDone: (skipped: boolean) => void;
}) {
  const c = useTheme();
  const targets = useContext(Ctx);
  const reduced = useReducedMotion();
  const { width: screenW, height: screenH } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const pulse = useRef(new Animated.Value(0)).current;
  const step = steps[index];

  useEffect(() => {
    if (!visible) setIndex(0);
  }, [visible]);

  useEffect(() => {
    if (!visible || !step) return;
    let live = true;
    setRect(null);
    const update = () =>
      void measure(targets?.get(step.target)).then((r) => {
        if (!live) return;
        // Only a real move re-renders (the header and the safe area settle after the screen opened).
        setRect((old) =>
          old && r && Math.abs(old.x - r.x) < 1 && Math.abs(old.y - r.y) < 1 ? old : r,
        );
      });
    // Measured again while the step is shown: the screen slides in and the scroll view applies its
    // insets after the first frame, so an early measurement is too high (device test 2026-12-18).
    const first = setTimeout(update, 350);
    const again = setInterval(update, 500);
    AccessibilityInfo.announceForAccessibility(step.text);
    return () => {
      live = false;
      clearTimeout(first);
      clearInterval(again);
    };
  }, [visible, step, targets]);

  useEffect(() => {
    if (!visible || reduced) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 700,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, reduced, pulse]);

  if (!visible || !step) return null;
  const last = index === steps.length - 1;
  const next = () => (last ? onDone(false) : setIndex((i) => i + 1));
  const hole = rect && {
    x: Math.max(0, rect.x - PAD),
    y: Math.max(0, rect.y - PAD),
    w: rect.width + PAD * 2,
    h: rect.height + PAD * 2,
  };
  const dim = 'rgba(4, 10, 25, 0.72)';
  // The bubble goes below the element when there is room, else above it; centred without an element.
  const below = hole ? hole.y + hole.h + 220 < screenH : true;
  const bubbleTop = hole ? (below ? hole.y + hole.h + space.md : undefined) : screenH / 3;
  const bubbleBottom = hole && !below ? screenH - hole.y + space.md : undefined;
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });

  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => onDone(true)}>
      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
        {hole ? (
          <>
            <View
              style={[s.dim, { backgroundColor: dim, top: 0, left: 0, right: 0, height: hole.y }]}
            />
            <View
              style={[
                s.dim,
                { backgroundColor: dim, top: hole.y + hole.h, left: 0, right: 0, bottom: 0 },
              ]}
            />
            <View
              style={[
                s.dim,
                { backgroundColor: dim, top: hole.y, left: 0, width: hole.x, height: hole.h },
              ]}
            />
            <View
              style={[
                s.dim,
                {
                  backgroundColor: dim,
                  top: hole.y,
                  left: hole.x + hole.w,
                  width: Math.max(0, screenW - hole.x - hole.w),
                  height: hole.h,
                },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              testID="tour-ring"
              style={[
                s.ring,
                {
                  borderColor: c.accent,
                  top: hole.y,
                  left: hole.x,
                  width: hole.w,
                  height: hole.h,
                  transform: [{ scale }],
                },
              ]}
            />
            {step.onTargetPress && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={step.text}
                testID="tour-target"
                onPress={() => {
                  step.onTargetPress?.();
                  next();
                }}
                style={{
                  position: 'absolute',
                  top: hole.y,
                  left: hole.x,
                  width: hole.w,
                  height: hole.h,
                }}
              />
            )}
          </>
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: dim }]} />
        )}
        <View
          testID="tour-bubble"
          style={[
            s.bubble,
            { backgroundColor: c.bg, borderColor: c.accent, top: bubbleTop, bottom: bubbleBottom },
          ]}
        >
          <Text style={[typeScale.label, { color: c.muted }]}>
            {t('tourStep', { step: index + 1, total: steps.length })}
          </Text>
          <Text style={[typeScale.body, { color: c.fg }]}>{step.text}</Text>
          <Button
            label={last ? t('tourDone') : t('tourNext')}
            onPress={() => {
              // The element's action also runs on „Weiter“, so the demo moves on either way.
              step.onTargetPress?.();
              next();
            }}
            testID="tour-next"
          />
          {!last && (
            <Button
              label={t('tourSkip')}
              variant="ghost"
              onPress={() => onDone(true)}
              testID="tour-skip"
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  dim: { position: 'absolute' },
  ring: { position: 'absolute', borderWidth: 3, borderRadius: radius.lg },
  bubble: {
    position: 'absolute',
    left: space.md,
    right: space.md,
    borderWidth: 2,
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.sm,
  },
});
