import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { OnboardingArt } from '@/components/art';
import { useReducedMotion } from '@/components/celebration';
import { LogoMark, Wordmark } from '@/components/icons';
import { appPlanPrice } from '@/components/subscription';
import { HAS_ANALYTICS } from '@/lib/ad-measurement';
import { Button } from '@/components/ui';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { setFlag } from '@/lib/prefs';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';
import { startDemo, useDemoEnabled } from '@/lib/demo-mode';

/** The slides: three pictures, the four steps to protection (2026-11-29), then the price. */
const SCENES = [1, 2, 3, 'steps', 4] as const;
const STEPS = ['obStep1', 'obStep2', 'obStep3', 'obStep4'] as const;

/**
 * First launch and after „Abmelden“ (§5.2, 2026-11-22): five short slides in German by default —
 * what ParkShield is, how alerts work, privacy, the four steps to protection (2026-11-29), the price
 * (19,99 € / year in the stores) — skippable, page dots, then „Registrieren“ or „Anmelden“.
 */
export default function Welcome() {
  const c = useTheme();
  const router = useRouter();
  const demoOn = useDemoEnabled();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const pager = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const last = page === SCENES.length - 1;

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
  const leave = async (to: '/registrieren' | '/anmelden') => {
    await setFlag('onboarded', true);
    router.replace(to);
  };

  return (
    <SafeAreaView style={[s.flex, { backgroundColor: c.bg }]} edges={['top', 'bottom']}>
      <View style={s.top}>
        <View style={s.brand} accessible accessibilityLabel="ParkShield">
          <LogoMark size={28} />
          <Wordmark size={20} maxScale={1.3} />
        </View>
        {!last && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('obSkip')}
            onPress={() => go(SCENES.length - 1)}
            style={s.skip}
            hitSlop={8}
          >
            <Text style={[typeScale.label, { color: c.primary }]}>{t('obSkip')}</Text>
          </Pressable>
        )}
      </View>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        style={s.flex}
      >
        {SCENES.map((n, i) => (
          <View
            key={n}
            style={[s.page, { width }]}
            accessibilityElementsHidden={page !== i}
            importantForAccessibility={page === i ? 'auto' : 'no-hide-descendants'}
          >
            {n === 'steps' ? (
              <>
                <Text
                  accessibilityRole="header"
                  style={[typeScale.display, s.center, { color: c.fg }]}
                >
                  {t('obStepsTitle')}
                </Text>
                <View style={s.steps} testID="ob-steps">
                  {STEPS.map((k, j) => (
                    <View key={k} style={s.step}>
                      <View style={[s.num, { backgroundColor: c.primary }]}>
                        <Text style={[typeScale.label, { color: c.primaryFg }]}>{j + 1}</Text>
                      </View>
                      <Text style={[typeScale.body, s.stepText, { color: c.fg }]}>{t(k)}</Text>
                    </View>
                  ))}
                </View>
                <Text style={[typeScale.body, s.center, { color: c.muted }]}>
                  {t('obStepsText')}
                </Text>
              </>
            ) : (
              <>
                <OnboardingArt scene={n} width={Math.min(300, width - 48)} />
                <Text
                  accessibilityRole="header"
                  style={[typeScale.display, s.center, { color: c.fg }]}
                >
                  {t(`ob${n}Title`, { price: appPlanPrice() })}
                </Text>
                <Text style={[typeScale.body, s.center, { color: c.muted }]}>
                  {t(`ob${n}Text`)}
                </Text>
              </>
            )}
          </View>
        ))}
      </ScrollView>
      <View style={s.bottom}>
        <View
          style={s.dots}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={t('obPage', { n: page + 1, total: SCENES.length })}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'increment') go(Math.min(page + 1, SCENES.length - 1));
            if (e.nativeEvent.actionName === 'decrement') go(Math.max(page - 1, 0));
          }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        >
          {SCENES.map((n, i) => (
            <View
              key={n}
              style={[
                s.dot,
                { backgroundColor: i === page ? c.primary : c.border, width: i === page ? 22 : 8 },
              ]}
            />
          ))}
        </View>
        {last ? (
          <>
            <Button
              label={t('obStart')}
              onPress={() => void leave('/registrieren')}
              testID="ob-start"
            />
            {demoOn && (
              <Button
                label={t('demoOpen')}
                variant="secondary"
                onPress={() => {
                  startDemo();
                  router.replace('/');
                }}
                testID="ob-demo"
              />
            )}
            <Button
              label={t('obHaveAccount')}
              variant="ghost"
              onPress={() => void leave('/anmelden')}
              testID="ob-signin"
            />
          </>
        ) : (
          <>
            <Button label={t('obNext')} onPress={() => go(page + 1)} testID="ob-next" />
            {page === 0 && demoOn && (
              <Button
                label={t('demoOpen')}
                variant="ghost"
                onPress={() => {
                  startDemo();
                  router.replace('/');
                }}
                testID="ob-demo-first"
              />
            )}
          </>
        )}
        {/* Ad measurement can be changed without an account (iOS, 2026-12-19). */}
        {HAS_ANALYTICS && (
          <Button
            label={t('measureLink')}
            variant="ghost"
            onPress={() => router.push({ pathname: '/messung', params: { from: 'link' } })}
            testID="measure-link"
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    minHeight: 48,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  page: {
    paddingHorizontal: space.xxl,
    justifyContent: 'center',
    alignItems: 'center',
    gap: space.lg,
  },
  center: { textAlign: 'center' },
  steps: { alignSelf: 'stretch', gap: space.md },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  num: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { flex: 1 },
  bottom: { paddingHorizontal: space.lg, paddingBottom: space.md, gap: space.sm },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    minHeight: 24,
    alignItems: 'center',
    borderRadius: radius.pill,
  },
  dot: { height: 8, borderRadius: radius.pill },
});
