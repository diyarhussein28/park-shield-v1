import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/components/celebration';
import { LogoMark, Wordmark } from '@/components/icons';
import { PhotoHero } from '@/components/photo-hero';
import { HAS_ANALYTICS } from '@/lib/ad-measurement';
import { TrialTeaser, useTrialOffer } from '@/components/trial';
import { Button, Chip } from '@/components/ui';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { loadSignupMode, payFirstActive, useSignupMode } from '@/lib/pay-first';
import { setFlag } from '@/lib/prefs';
import { isStoreBillingAvailable } from '@/lib/purchases';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';
import { startDemo, useDemoEnabled } from '@/lib/demo-mode';

/* eslint-disable @typescript-eslint/no-require-imports -- bundled photos (Metro asset ids) */
const heroCar = require('../../assets/images/hero-car.jpg');
const nfcTap = require('../../assets/images/nfc-tap.jpg');
const ownerWalking = require('../../assets/images/owner-walking.jpg');
/* eslint-enable @typescript-eslint/no-require-imports */

/** The three slides (frames 1.1 to 1.3): photo, one headline, one line. */
const SLIDES = [
  { n: 1, photo: heroCar, ratio: 0.57, focusY: 0.85 },
  { n: 2, photo: nfcTap, ratio: 0.59, focusY: 0.52 },
  { n: 3, photo: ownerWalking, ratio: 0.64, focusY: 0.55 },
] as const;

const HEADER_MIN = 56;
/** How far the photo's fade reaches behind the top of the text. */
const FADE_OVERLAP = 24;
/** Below this the photo is dropped: a sliver of photo adds nothing and weakens the text contrast. */
const MIN_PHOTO = 120;

/**
 * Photo height for one slide. The text sits at the bottom of the area below the header; when it
 * needs more room than the page has, it starts right under the header. The photo ends just behind
 * the top of the text (FADE_OVERLAP, where the fade is >= 85 % of the background) and never gets
 * taller than `wanted`; under MIN_PHOTO it disappears (0), so nothing readable sits on a photo.
 * It is never taller than the page either (screen test 2026-12-20, D1): the footer below would cut
 * the photo off in the middle of its fade.
 */
export function welcomePhotoHeight(a: {
  pageH: number;
  textH?: number;
  wanted: number;
  headerH: number;
}): number {
  if (!a.pageH) return a.wanted;
  if (!a.textH) return Math.min(a.wanted, a.pageH);
  const textTop = Math.max(a.headerH, a.pageH - a.textH);
  const h = Math.min(a.wanted, textTop + FADE_OVERLAP, a.pageH);
  return h < MIN_PHOTO ? 0 : h;
}

/** Headline with its highlighted part in blue; wraps and scales with Dynamic Type. */
function Headline({ title, highlight }: { title: string; highlight: string }) {
  const c = useTheme();
  const at = title.indexOf(highlight);
  return (
    <Text accessibilityRole="header" style={[typeScale.display, { color: c.fg }]}>
      {at >= 0 ? (
        <>
          {title.slice(0, at)}
          <Text style={{ color: c.highlight }}>{highlight}</Text>
          {title.slice(at + highlight.length)}
        </>
      ) : (
        title
      )}
    </Text>
  );
}

/**
 * First launch and after „Abmelden“ (redesign 2027): three photo slides in German by default —
 * what ParkShield is, how a scan reaches you, privacy — skippable, page dots, then „Mein Auto
 * schützen“ (sign-up) or „Ich habe schon ein Konto“. The photo shrinks, never the buttons.
 * Pay first (plan 2026-12-20, spec §6.1): with the switch on and store billing in this build, „Mein
 * Auto schützen“ opens the paywall (the e-mail follows the purchase on „Konto sichern“); otherwise the
 * e-mail sign-up, as before.
 */
export default function Welcome() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const demoOn = useDemoEnabled();
  const store = isStoreBillingAvailable();
  // Asked only where it can matter: a build without store billing always starts with the e-mail.
  const signupMode = useSignupMode({ enabled: store });
  const trial = useTrialOffer();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const pager = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const [pageH, setPageH] = useState(0);
  const [textH, setTextH] = useState<Record<number, number>>({});
  const last = page === SLIDES.length - 1;
  const headerH = insets.top + HEADER_MIN;
  // The sample notification card needs room: not on small screens or with very large text.
  const showNotif = height >= 700 && PixelRatio.getFontScale() <= 1.3;

  // Anonymous step count (2026-12-18): which slide people reach before they leave.
  useEffect(() => {
    track(`welcome_${page + 1}` as 'welcome_1');
  }, [page]);

  const go = (i: number) => {
    pager.current?.scrollTo({ x: i * width, animated: !reduced });
    setPage(i);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) =>
    setPage(Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width)));
  // Every way out counts as a choice: a mode answer that arrives after another choice, or after the
  // screen is gone, is dropped.
  const choice = useRef(0);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const leave = async (to: '/registrieren' | '/anmelden') => {
    choice.current += 1;
    await setFlag('onboarded', true);
    router.replace(to);
  };
  // „Mein Auto schützen“: a mode still on its way is waited for (it gives up after a few seconds and
  // then means e-mail first). Meanwhile the button shows that it works, and the other choices on this
  // slide wait; a second tap starts nothing.
  const [starting, setStarting] = useState(false);
  const startingNow = useRef(false);
  const start = async () => {
    if (startingNow.current) return;
    startingNow.current = true;
    setStarting(true);
    const mine = ++choice.current;
    try {
      const payFirst = store && payFirstActive(signupMode ?? (await loadSignupMode()), store);
      if (!mounted.current || choice.current !== mine) return;
      await setFlag('onboarded', true);
      router.replace(payFirst ? '/tarif' : '/registrieren');
    } finally {
      startingNow.current = false;
      if (mounted.current) setStarting(false);
    }
  };
  const demo = () => {
    choice.current += 1;
    startDemo();
    router.replace('/');
  };

  return (
    <View style={[s.flex, { backgroundColor: c.bg }]}>
      <View style={s.flex} onLayout={(e) => setPageH(e.nativeEvent.layout.height)}>
        <ScrollView
          ref={pager}
          testID="ob-pager"
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onScroll}
          style={s.flex}
        >
          {SLIDES.map(({ n, photo, ratio, focusY }, i) => {
            // The photo gives way when the text needs the room (large text, small phone).
            const wanted = Math.round(height * ratio);
            const photoH = welcomePhotoHeight({ pageH, textH: textH[i], wanted, headerH });
            return (
              <View
                key={n}
                style={{ width }}
                accessibilityElementsHidden={page !== i}
                importantForAccessibility={page === i ? 'auto' : 'no-hide-descendants'}
              >
                {/* A dark scrim behind the logo row, so it stays readable over any photo on any
                    screen size (D9: on small phones the photo moves up under the header). */}
                <PhotoHero
                  source={photo}
                  height={photoH}
                  focusY={focusY}
                  topScrim={headerH + FADE_OVERLAP}
                />
                <ScrollView
                  style={[s.flex, { marginTop: headerH }]}
                  contentContainerStyle={s.content}
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                >
                  {showNotif && n <= 2 && (
                    <View style={s.notifWrap} testID={`ob-notif-${n}`}>
                      <View style={[s.notif, { borderColor: c.glassBorder }]}>
                        <LogoMark size={26} />
                        <View style={s.flex}>
                          <Text style={[typeScale.caption, { color: c.muted }]}>
                            {`ParkShield · ${t('notifPreview1Time')}`}
                          </Text>
                          <Text style={[typeScale.label, { color: c.fg }]}>
                            {t('notifPreview1Title')}
                          </Text>
                          {n === 1 && (
                            <Text style={[typeScale.caption, { color: c.muted }]}>
                              {t('notifPreview1Body')}
                            </Text>
                          )}
                        </View>
                      </View>
                      {n === 2 && (
                        <View style={s.chips}>
                          <Chip>{t('coming')}</Chip>
                          <Chip tone="neutral">{t('in30')}</Chip>
                        </View>
                      )}
                    </View>
                  )}
                  <View style={s.grow} />
                  <View
                    style={s.text}
                    onLayout={(e) => {
                      const h = e.nativeEvent.layout.height;
                      setTextH((m) => (m[i] === h ? m : { ...m, [i]: h }));
                    }}
                  >
                    <Text style={[typeScale.caption, s.eyebrow, { color: c.highlight }]}>
                      {t(`ob${n}Eyebrow`)}
                    </Text>
                    <Headline title={t(`ob${n}Title`)} highlight={t(`ob${n}Hl`)} />
                    <Text style={[typeScale.body, { color: c.muted }]}>{t(`ob${n}Text`)}</Text>
                  </View>
                </ScrollView>
              </View>
            );
          })}
        </ScrollView>
        <View
          style={[s.top, { paddingTop: insets.top + 8, height: headerH }]}
          pointerEvents="box-none"
        >
          <View style={s.brand} accessible accessibilityLabel="ParkShield">
            <LogoMark size={28} />
            <Wordmark size={20} maxScale={1.3} />
          </View>
          {page === 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('obHaveAccount')}
              onPress={() => void leave('/anmelden')}
              style={s.skip}
              hitSlop={8}
              testID="ob-top-signin"
            >
              <Text style={[typeScale.label, { color: c.highlight }]}>{t('obHaveAccount')}</Text>
            </Pressable>
          ) : !last ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('obSkip')}
              onPress={() => go(SLIDES.length - 1)}
              style={s.skip}
              hitSlop={8}
              testID="ob-skip"
            >
              <Text style={[typeScale.label, { color: c.highlight }]}>{t('obSkip')}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <ScrollView
        style={[s.footer, { maxHeight: Math.round(height * 0.55) }]}
        contentContainerStyle={[s.bottom, { paddingBottom: insets.bottom + space.lg }]}
        bounces={false}
        showsVerticalScrollIndicator={false}
        testID="ob-footer"
      >
        {last && trial && <TrialTeaser sub={t('trialTeaserWelcome', { price: trial.after })} />}
        <View
          style={s.dots}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t('obPage', { n: page + 1, total: SLIDES.length })}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'increment') go(Math.min(page + 1, SLIDES.length - 1));
            if (e.nativeEvent.actionName === 'decrement') go(Math.max(page - 1, 0));
          }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        >
          {SLIDES.map(({ n }, i) => (
            <View
              key={n}
              style={[
                s.dot,
                {
                  backgroundColor: i === page ? c.highlight : c.glassBorder,
                  width: i === page ? 26 : 8,
                },
              ]}
            />
          ))}
        </View>
        {last ? (
          <>
            <Button
              label={t('obStart')}
              size="lg"
              onPress={() => void start()}
              busy={starting}
              testID="ob-start"
            />
            <Button
              label={t('obHaveAccountWelcome')}
              variant="ghost"
              onPress={() => void leave('/anmelden')}
              disabled={starting}
              testID="ob-signin"
            />
          </>
        ) : (
          <Button label={t('obNext')} size="lg" onPress={() => go(page + 1)} testID="ob-next" />
        )}
        {demoOn && (
          <Button
            label={t('demoTry')}
            variant="ghost"
            onPress={demo}
            disabled={starting}
            testID="ob-demo"
          />
        )}
        {/* Ad measurement can be changed without an account (iOS, 2026-12-19). */}
        {last && HAS_ANALYTICS && (
          <Button
            label={t('measureLink')}
            variant="ghost"
            onPress={() => router.push({ pathname: '/messung', params: { from: 'link' } })}
            disabled={starting}
            testID="measure-link"
          />
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  grow: { flex: 1, minHeight: space.lg },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.xl,
    minHeight: 56,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  content: { flexGrow: 1, paddingHorizontal: space.xl, paddingBottom: space.sm },
  notifWrap: { gap: space.md, marginTop: space.lg },
  notif: {
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'flex-start',
    padding: space.md,
    borderRadius: 22,
    borderWidth: 1,
    backgroundColor: 'rgba(30,41,59,0.82)',
  },
  chips: { flexDirection: 'row', gap: space.sm, paddingLeft: space.xs },
  text: { gap: 14 },
  eyebrow: { textTransform: 'uppercase', letterSpacing: 1.5, fontWeight: '700' },
  footer: { flexGrow: 0, flexShrink: 0 },
  bottom: { paddingHorizontal: space.xl, paddingTop: space.md, gap: space.xs },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    minHeight: 24,
    alignItems: 'center',
    borderRadius: radius.pill,
    marginBottom: space.sm,
  },
  dot: { height: 8, borderRadius: radius.pill },
});
