import { useEffect, useId, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { MARK_GRADIENT, MARK_SHIELD, MARK_SQUARES } from '@/components/icons';
import { t } from '@/lib/i18n';
import { INTRO_MAX_MS, INTRO_MS } from '@/lib/intro';
import { HEADING_FONT, useTheme } from '@/theme/tokens';

/**
 * The animated intro on a cold start (redesign 2027, spec §4.5, frame 1.0 `Splash.dc.html`): a blue glow
 * opens behind the real logo, the shield settles, the QR squares pop one by one (the yellow one with a
 * glow), a light sweep crosses the shield, three NFC rings spread, „ParkShield“ and the tagline slide up
 * and a thin line fills; then it fades into the app, which is already running underneath.
 *
 * Its first frame is the plain navy background with the real logo (shield and QR squares) centred on
 * the screen, so the native splash (Task 18: the same navy, the same logo, centred) hands over without a
 * visible change. The frame lets the shield and the squares fade in from nothing; here they are there
 * from the first frame and only move (the shield's overshoot, the squares' pop).
 */

/** Frame 1.0 sizes: the shield 150 pt (the mark's 32-unit grid × K), the glow 600, a ring 180. */
const MARK = 150;
const K = MARK / 32;
const GLOW = 600;
const RING = 180;
const YELLOW_GLOW = 44;
/** The progress line: 120 × 4 pt, 110 pt above the bottom in the frame. */
const TRACK_W = 120;
const TRACK_H = 4;
const TRACK_BOTTOM = 110;
/** The least room kept between the tagline and the line. */
const TRACK_GAP = 16;

/**
 * Where the progress line sits (its distance to the bottom): the frame's 110 pt, moved down when a small
 * screen or large text would bring it up to the words, and left out (null) when there is no room below
 * them at all, so it never overlaps the tagline. `textBottom` is the words' bottom edge inside the logo's
 * stage, which is centred on the screen.
 */
export function introTrackBottom(screenH: number | null, textBottom: number | null): number | null {
  if (screenH === null || textBottom === null) return TRACK_BOTTOM;
  const textEnd = (screenH - MARK) / 2 + textBottom;
  const room = screenH - textEnd - TRACK_GAP - TRACK_H;
  if (room < 0) return null;
  return Math.min(TRACK_BOTTOM, room);
}

/**
 * When each step starts and how long it takes (ms), the frame's keyframes squeezed into 2.5 s: the
 * frame lets its rings run 1.8 s twice and its line 2.4 s, which would outlast the intro.
 */
export const INTRO_TIMELINE = {
  glow: { at: 0, ms: 1300 },
  shield: { at: 100, ms: 900 },
  squares: [700, 850, 1000, 1120, 1200],
  square: 500,
  rings: [900, 1150, 1400],
  ring: 1100,
  sweep: { at: 1300, ms: 800 },
  word: { at: 1200, ms: 700 },
  tagline: { at: 1450, ms: 700 },
  track: { at: 0, ms: 200 },
  bar: { at: 200, ms: 2050 },
  fadeOut: { at: 2250, ms: 250 },
} as const;

/** The sweep's x on the 32-unit grid: left of the shield → right of it (skewed −20°, as in the frame). */
const SWEEP_FROM = -10;
const SWEEP_TO = 50;
/** Frame colours that are not theme roles: the sweep's white light and the line's empty track. */
const SWEEP_LIGHT = '#ffffff';
const TRACK = 'rgba(255,255,255,0.12)';

const ease = Easing.bezier(0.2, 0.8, 0.2, 1);

interface Values {
  glow: Animated.Value;
  shield: Animated.Value;
  squares: Animated.Value[];
  yellowGlow: Animated.Value;
  rings: Animated.Value[];
  sweep: Animated.Value;
  word: Animated.Value;
  tagline: Animated.Value;
  track: Animated.Value;
  bar: Animated.Value;
  fade: Animated.Value;
}

/** The first frame: only the navy background and the logo are visible. */
function firstFrame(): Values {
  return {
    glow: new Animated.Value(0),
    shield: new Animated.Value(1),
    squares: MARK_SQUARES.map(() => new Animated.Value(1)),
    yellowGlow: new Animated.Value(0),
    rings: INTRO_TIMELINE.rings.map(() => new Animated.Value(0)),
    sweep: new Animated.Value(SWEEP_FROM),
    word: new Animated.Value(0),
    tagline: new Animated.Value(0),
    track: new Animated.Value(0),
    bar: new Animated.Value(0),
    fade: new Animated.Value(1),
  };
}

/** The last frame without motion (Reduce Motion): everything shown, the rings and the sweep gone. */
function showLastFrame(v: Values) {
  const ends = [v.glow, v.shield, v.yellowGlow, v.word, v.tagline, v.track, v.bar];
  for (const value of [...ends, ...v.squares, ...v.rings]) value.setValue(1);
  v.sweep.setValue(SWEEP_TO);
}

const timing = (
  value: Animated.Value,
  toValue: number,
  duration: number,
  delay: number,
  easing: (n: number) => number,
  useNativeDriver = true,
) => Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver });

/** The whole intro as one animation; nothing loops, everything ends by INTRO_MS. */
function timeline(v: Values): Animated.CompositeAnimation {
  const T = INTRO_TIMELINE;
  const popUp = Math.round(T.square * 0.75);
  const shieldUp = Math.round(T.shield.ms * 0.65);
  return Animated.parallel([
    timing(v.glow, 1, T.glow.ms, T.glow.at, ease),
    Animated.sequence([
      timing(v.shield, 1.07, shieldUp, T.shield.at, Easing.out(Easing.cubic)),
      timing(v.shield, 1, T.shield.ms - shieldUp, 0, Easing.inOut(Easing.quad)),
    ]),
    ...v.squares.map((value, i) =>
      Animated.sequence([
        timing(value, 1.3, popUp, T.squares[i]!, Easing.out(Easing.quad)),
        timing(value, 1, T.square - popUp, 0, Easing.inOut(Easing.quad)),
      ]),
    ),
    // the yellow square (the second one, as in the frame) gets its glow with its pop
    timing(v.yellowGlow, 1, popUp, T.squares[1]!, Easing.out(Easing.quad)),
    ...v.rings.map((value, i) =>
      timing(value, 1, T.ring, T.rings[i]!, Easing.bezier(0, 0, 0.58, 1)),
    ),
    // an SVG attribute: the native driver cannot move it, so this one step runs on the JS thread
    timing(v.sweep, SWEEP_TO, T.sweep.ms, T.sweep.at, Easing.bezier(0.42, 0, 0.58, 1), false),
    timing(v.word, 1, T.word.ms, T.word.at, ease),
    timing(v.tagline, 1, T.tagline.ms, T.tagline.at, ease),
    timing(v.track, 1, T.track.ms, T.track.at, Easing.out(Easing.quad)),
    timing(v.bar, 1, T.bar.ms, T.bar.at, Easing.bezier(0.4, 0, 0.2, 1)),
    timing(v.fade, 0, T.fadeOut.ms, T.fadeOut.at, Easing.in(Easing.quad)),
  ]);
}

const AnimatedRect = Animated.createAnimatedComponent(Rect);

/** Everything drawn, from the animated values; hidden from screen readers (the root carries the name). */
function Scene({ v, words }: { v: Values; words: boolean }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  // Measured, because the words grow with the text size: the line stays below them.
  const [screenH, setScreenH] = useState<number | null>(null);
  const [textBottom, setTextBottom] = useState<number | null>(null);
  const trackBottom = introTrackBottom(screenH, words ? textBottom : null);
  const id = useId().replace(/[^a-zA-Z0-9-]/g, '');
  const tagline = t('introTagline');
  const hl = t('introTaglineHl');
  const at = tagline.indexOf(hl);
  const slideUp = (value: Animated.Value) => ({
    opacity: value,
    transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
  });

  return (
    <View testID="intro-bg" style={[StyleSheet.absoluteFill, { backgroundColor: c.introBg }]}>
      <View
        testID="intro-art"
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={(e) => setScreenH(e.nativeEvent.layout.height)}
        style={[StyleSheet.absoluteFill, s.center]}
      >
        <View style={s.stage}>
          <Animated.View
            testID="intro-glow"
            style={[
              s.glow,
              {
                opacity: v.glow,
                transform: [
                  { scale: v.glow.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }) },
                ],
              },
            ]}
          >
            <Svg width={GLOW} height={GLOW}>
              <Defs>
                <RadialGradient id={`${id}-glow`} cx="50%" cy="50%" r="50%">
                  <Stop offset="0" stopColor={c.action} stopOpacity={0.55} />
                  <Stop offset="0.45" stopColor={c.action} stopOpacity={0.18} />
                  <Stop offset="1" stopColor={c.action} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Circle cx={GLOW / 2} cy={GLOW / 2} r={GLOW / 2} fill={`url(#${id}-glow)`} />
            </Svg>
          </Animated.View>
          {v.rings.map((value, i) => (
            <Animated.View
              key={i}
              testID={`intro-ring-${i}`}
              style={[
                s.ring,
                {
                  borderColor: c.highlight,
                  // the frame's ring: border at 70 % and the element from 75 % to nothing
                  opacity: value.interpolate({
                    inputRange: [0, 0.001, 1],
                    outputRange: [0, 0.525, 0],
                  }),
                  transform: [
                    { scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.75, 2] }) },
                  ],
                },
              ]}
            />
          ))}
          <Animated.View style={[s.mark, { transform: [{ scale: v.shield }] }]}>
            <Svg width={MARK} height={MARK} viewBox="0 0 32 32">
              <Defs>
                <LinearGradient id={`${id}-shield`} x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor={MARK_GRADIENT[0]} />
                  <Stop offset="1" stopColor={MARK_GRADIENT[1]} />
                </LinearGradient>
              </Defs>
              <Path testID="intro-shield-path" d={MARK_SHIELD} fill={`url(#${id}-shield)`} />
            </Svg>
            <Animated.View style={[s.yellowGlow, { opacity: v.yellowGlow }]}>
              <Svg width={YELLOW_GLOW} height={YELLOW_GLOW}>
                <Defs>
                  <RadialGradient id={`${id}-yellow`} cx="50%" cy="50%" r="50%">
                    <Stop offset="0" stopColor={c.highlightYellow} stopOpacity={0.6} />
                    <Stop offset="0.55" stopColor={c.highlightYellow} stopOpacity={0.35} />
                    <Stop offset="1" stopColor={c.highlightYellow} stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Circle
                  cx={YELLOW_GLOW / 2}
                  cy={YELLOW_GLOW / 2}
                  r={YELLOW_GLOW / 2}
                  fill={`url(#${id}-yellow)`}
                />
              </Svg>
            </Animated.View>
            {MARK_SQUARES.map(([x, y, size, r, fill], i) => (
              <Animated.View
                key={i}
                testID={`intro-square-${i}`}
                style={{
                  position: 'absolute',
                  left: x * K,
                  top: y * K,
                  width: size * K,
                  height: size * K,
                  borderRadius: r * K,
                  backgroundColor: fill,
                  transform: [{ scale: v.squares[i]! }],
                }}
              />
            ))}
            <Svg style={StyleSheet.absoluteFill} width={MARK} height={MARK} viewBox="0 0 32 32">
              <Defs>
                <ClipPath id={`${id}-clip`}>
                  <Path d={MARK_SHIELD} />
                </ClipPath>
              </Defs>
              <G clipPath={`url(#${id}-clip)`}>
                <AnimatedRect
                  x={v.sweep}
                  y={-2}
                  width={6}
                  height={36}
                  fill={SWEEP_LIGHT}
                  opacity={0.35}
                  transform="skewX(-20)"
                />
              </G>
            </Svg>
          </Animated.View>
          {words ? (
            <View
              testID="intro-text"
              onLayout={(e) => setTextBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
              style={[s.words, { left: (MARK - width) / 2, width }]}
            >
              <Animated.View testID="intro-words" style={slideUp(v.word)}>
                <Text maxFontSizeMultiplier={1.3} style={[s.word, { color: c.fg }]}>
                  Park<Text style={{ color: c.highlight }}>Shield</Text>
                </Text>
              </Animated.View>
              <Animated.View testID="intro-tagline" style={[s.taglineBox, slideUp(v.tagline)]}>
                <Text maxFontSizeMultiplier={1.3} style={[s.tagline, { color: c.introMuted }]}>
                  {at >= 0 ? tagline.slice(0, at) : tagline}
                  {at >= 0 ? <Text style={{ color: c.highlightYellow }}>{hl}</Text> : null}
                  {at >= 0 ? tagline.slice(at + hl.length) : null}
                </Text>
              </Animated.View>
            </View>
          ) : null}
        </View>
        {trackBottom !== null ? (
          <View testID="intro-track" style={[s.trackRow, { bottom: trackBottom }]}>
            <Animated.View style={[s.track, { opacity: v.track }]}>
              <Animated.View
                style={[s.fill, { transformOrigin: 'left', transform: [{ scaleX: v.bar }] }]}
              >
                <Svg width={TRACK_W} height={TRACK_H}>
                  <Defs>
                    <LinearGradient id={`${id}-bar`} x1="0" y1="0" x2="1" y2="0">
                      <Stop offset="0" stopColor={MARK_GRADIENT[0]} />
                      <Stop offset="1" stopColor={c.highlightYellow} />
                    </LinearGradient>
                  </Defs>
                  <Rect width={TRACK_W} height={TRACK_H} rx={2} fill={`url(#${id}-bar)`} />
                </Svg>
              </Animated.View>
            </Animated.View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * What covers the app while the start facts are read (a few ms): the intro's first frame, so nothing
 * flashes white and the intro (or the app) follows without a jump. `mark={false}`: the plain navy
 * background, while the app loads its fonts and language on a start without the intro.
 */
export function IntroCover({ mark }: { mark: boolean }) {
  const c = useTheme();
  const [v] = useState(firstFrame);
  return (
    <View
      testID="intro-cover"
      accessible={mark}
      accessibilityLabel={mark ? 'ParkShield' : undefined}
      style={[StyleSheet.absoluteFill, { backgroundColor: c.introBg }]}
    >
      {mark ? <Scene v={v} words={false} /> : null}
    </View>
  );
}

/**
 * The intro itself, over the running app: `onDone` after INTRO_MS (never later than INTRO_MAX_MS), at
 * once on a tap, and at once with Reduce Motion (on at the start or switched on while it plays). Every
 * animation and timer stops when it unmounts. One accessible element, „ParkShield“; it ends by itself.
 */
export function Intro({ onDone }: { onDone: () => void }) {
  const [v] = useState(firstFrame);
  const done = useRef(onDone);
  const skip = useRef<() => void>(() => undefined);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    let live = true;
    let finished = false;
    const anims: Animated.CompositeAnimation[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stopAll = () => {
      anims.forEach((a) => a.stop());
      timers.forEach(clearTimeout);
    };
    const finish = () => {
      if (!live || finished) return;
      finished = true;
      stopAll();
      done.current();
    };
    const still = () => {
      stopAll();
      showLastFrame(v);
      finish();
    };
    skip.current = finish;
    timers.push(setTimeout(finish, INTRO_MAX_MS));
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => true)
      .then((reduced) => {
        if (!live || finished) return;
        if (reduced) return still();
        const all = timeline(v);
        anims.push(all);
        all.start();
        timers.push(setTimeout(finish, INTRO_MS));
      });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => {
      if (on) still();
    });
    return () => {
      live = false;
      stopAll();
      sub.remove();
    };
  }, [v]);

  return (
    <Animated.View
      testID="intro-root"
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, { opacity: v.fade }]}
    >
      <Pressable
        testID="intro"
        accessible
        accessibilityLabel="ParkShield"
        onPress={() => skip.current()}
        style={StyleSheet.absoluteFill}
      >
        <Scene v={v} words />
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  stage: { width: MARK, height: MARK, overflow: 'visible' },
  glow: {
    position: 'absolute',
    left: (MARK - GLOW) / 2,
    top: (MARK - GLOW) / 2,
    width: GLOW,
    height: GLOW,
  },
  ring: {
    position: 'absolute',
    left: (MARK - RING) / 2,
    top: (MARK - RING) / 2,
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 2,
  },
  mark: { position: 'absolute', left: 0, top: 0, width: MARK, height: MARK, overflow: 'visible' },
  yellowGlow: {
    position: 'absolute',
    // centred on the yellow square (17, 10, size 5 on the 32-unit grid)
    left: 19.5 * K - YELLOW_GLOW / 2,
    top: 12.5 * K - YELLOW_GLOW / 2,
    width: YELLOW_GLOW,
    height: YELLOW_GLOW,
  },
  // the frame: the wordmark's top 118 pt below the shield's centre, the tagline 52 pt below that
  words: {
    position: 'absolute',
    top: MARK / 2 + 118 - 4,
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  word: {
    fontFamily: HEADING_FONT,
    fontSize: 38,
    lineHeight: 46,
    letterSpacing: -0.76,
    textAlign: 'center',
  },
  taglineBox: { marginTop: 10 },
  tagline: { fontSize: 17, lineHeight: 24, textAlign: 'center' },
  trackRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: TRACK,
  },
  fill: { width: TRACK_W, height: TRACK_H },
});
