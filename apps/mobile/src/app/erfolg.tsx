import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { CarArt } from '@/components/art';
import { Celebration, useReducedMotion } from '@/components/celebration';
import { LogoMark } from '@/components/icons';
import { StepProgress } from '@/components/list';
import { Banner, Button, Card, P, Screen, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { t } from '@/lib/i18n';
import type { PrintOptions, SubscriptionSummary } from '@/lib/portal';
import { getFlag } from '@/lib/prefs';
import { permission } from '@/lib/push';
import { space, type as typeScale, useTheme } from '@/theme/tokens';

const NEXT_STEPS = [
  ['successStep1', 'successStep1Text'],
  ['successStep2', 'successStep2Text'],
  ['successStep3', 'successStep3Text'],
] as const;

/** The real logo with a pulse ring that runs twice (about 3.6 s) and stops; none with reduced motion. */
function PulsingLogo() {
  const reduced = useReducedMotion();
  const ring = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (reduced) return;
    Animated.loop(
      Animated.timing(ring, {
        toValue: 1,
        duration: 1800,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      { iterations: 2 },
    ).start();
  }, [reduced, ring]);
  return (
    <View testID="success-logo" style={s.logo} accessible={false}>
      {!reduced && (
        <Animated.View
          style={[
            s.pulse,
            {
              opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.85, 0] }),
              transform: [
                { scale: ring.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.6] }) },
              ],
            },
          ]}
        />
      )}
      <LogoMark size={132} />
    </View>
  );
}

/** The three next steps as a vertical timeline (canvas `.timeline`): the first one is the current one. */
function NextSteps() {
  const c = useTheme();
  return (
    <Card>
      {NEXT_STEPS.map(([title, text], i) => (
        <View key={title} style={s.tl}>
          <View style={s.dotCol}>
            <View
              style={[
                s.dot,
                i === 0
                  ? { borderColor: c.highlight, shadowColor: c.highlight, ...s.dotNow }
                  : { borderColor: 'rgba(255,255,255,0.22)' },
              ]}
            />
            {i < NEXT_STEPS.length - 1 && <View style={s.line} />}
          </View>
          <View style={[s.tx, i === NEXT_STEPS.length - 1 && { paddingBottom: 0 }]}>
            <Text style={[typeScale.label, { color: c.fg }]}>{t(title)}</Text>
            <Text style={[typeScale.caption, { color: c.muted, fontWeight: '400' }]}>
              {t(text)}
            </Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

/**
 * The two success moments (§5.5, P8): after the payment („Willkommen bei ParkShield“ → add the car)
 * and after the first QR code („Ihr Auto ist geschützt“). The notification permission (our explanation
 * first, P6) is asked right after the payment (owner decision 2026-11-29) and, if still open, again
 * after the first QR code. While the free first sticker is open, the
 * button is „Ersten Aufkleber kostenlos bestellen“ and opens its order confirmation on top of the
 * vehicle screen (owner decision 2026-11-29); otherwise „Zum QR-Code“.
 */
export default function Success() {
  const router = useRouter();
  const { kind, vehicleId, nickname } = useLocalSearchParams<{
    kind?: string;
    vehicleId?: string;
    nickname?: string;
  }>();
  const paid = kind !== 'qr';
  const [freeSticker, setFreeSticker] = useState(false);
  // A Lifetime purchase is no subscription: „Ihr Abo läuft“ would be wrong (device test 2026-12-10).
  const [lifetime, setLifetime] = useState(false);

  useEffect(() => {
    if (kind !== 'paid') return;
    let on = true;
    void api<{ subscription?: SubscriptionSummary | null }>('/v1/billing/subscription')
      .then((r) => on && setLifetime(r.subscription?.interval === 'lifetime'))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [kind]);

  useEffect(() => {
    if (paid || !vehicleId) return;
    void api<PrintOptions>(`/v1/vehicles/${vehicleId}/print-options`)
      .then((o) => setFreeSticker(o.shipped.free))
      .catch(() => undefined);
  }, [paid, vehicleId]);

  // Our explanation, then the system prompt; only once and only while iOS / Android can still ask.
  const askPush = async () => {
    const asked = await getFlag('pushAsked');
    const p = await permission().catch(() => 'granted' as const);
    if (!asked && p === 'undetermined') router.push('/push-erlauben');
  };

  const next = async () => {
    if (paid) {
      router.replace('/fahrzeuge');
      // Owner decision 2026-11-29: right after the payment, before anything else, the app asks for
      // notifications (alerts arrive by push only). Still asked after the first QR code if skipped.
      await askPush();
      return;
    }
    router.replace({ pathname: '/fahrzeug/[id]', params: { id: vehicleId ?? '' } });
    if (freeSticker)
      router.push({
        pathname: '/fahrzeug/drucken/[id]',
        params: { id: vehicleId ?? '', bestellen: '1' },
      });
    await askPush();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
      {paid ? (
        <>
          {/* Step 3 of 3 of the first-run path (frame 2.7); not for the complimentary access. */}
          {kind !== 'free' && (
            <StepProgress step={3} total={3} label={t('signUpStep', { step: 3, total: 3 })} />
          )}
          <View style={s.hero}>
            <PulsingLogo />
            <View style={s.center}>
              <Title highlight={t('paySuccessTitleHl')}>{t('paySuccessTitle')}</Title>
            </View>
            <P muted style={s.centerText}>
              {kind === 'free'
                ? t('complimentarySuccessText')
                : t(lifetime ? 'paySuccessLifetimeText' : 'paySuccessText')}
            </P>
          </View>
          <NextSteps />
        </>
      ) : (
        <View style={s.body}>
          <Celebration
            title={t('qrSuccessTitle')}
            text={t('qrSuccessText', { nickname: nickname ?? '' })}
          />
          <CarArt width={180} protectedBadge />
          <Banner testID="success-next-hint">{t('nextHint', { text: t('qrSuccessNext') })}</Banner>
        </View>
      )}
      <Button
        label={paid ? t('addCarCta') : freeSticker ? t('qrSuccessCtaFree') : t('qrSuccessCta')}
        onPress={() => void next()}
        testID="success-next"
      />
    </Screen>
  );
}

const s = StyleSheet.create({
  body: { flex: 1, justifyContent: 'center', gap: 16 },
  hero: { alignItems: 'center', gap: space.md, marginTop: space.xl },
  logo: { width: 132, height: 132, alignItems: 'center', justifyContent: 'center' },
  pulse: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 66,
    borderWidth: 2,
    borderColor: 'rgba(96,165,250,0.7)',
  },
  center: { alignSelf: 'stretch', alignItems: 'center' },
  centerText: { textAlign: 'center' },
  tl: { flexDirection: 'row', gap: 14 },
  dotCol: { width: 24, alignItems: 'center' },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    backgroundColor: '#0b1220',
  },
  dotNow: { shadowOpacity: 0.35, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
  line: { width: 2, flexGrow: 1, minHeight: 22, backgroundColor: 'rgba(255,255,255,0.14)' },
  tx: { flex: 1, paddingBottom: 18 },
});
