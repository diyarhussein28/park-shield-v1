import { PLAN_LIMIT_DEFAULTS } from '@parkshield/shared/plans';
import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from '@/components/celebration';
import { LogoMark } from '@/components/icons';
import { Button, Card, P, Screen, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { newCarHref } from '@/lib/car-setup';
import { t } from '@/lib/i18n';
import type { PortalVehicle, SubscriptionSummary } from '@/lib/portal';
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
    if (reduced) {
      ring.stopAnimation();
      ring.setValue(0);
      return;
    }
    const anim = Animated.loop(
      Animated.timing(ring, {
        toValue: 1,
        duration: 1800,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      { iterations: 2 },
    );
    anim.start();
    return () => anim.stop();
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
                { backgroundColor: c.bg },
                i === 0
                  ? { borderColor: c.highlight, shadowColor: c.highlight, ...s.dotNow }
                  : { borderColor: c.timelineIdle },
              ]}
            />
            {i < NEXT_STEPS.length - 1 && (
              <View style={[s.line, { backgroundColor: c.timelineLine }]} />
            )}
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
 * The success moment after the payment (§5.5, P8; redesign 2027, frame 2.7): „Willkommen bei
 * ParkShield“ with the three next steps, then „Auto anlegen“ starts the car set-up. `kind=paid` after a
 * purchase, `kind=free` for complimentary access. The notification permission (our explanation first,
 * P6) is asked right after the payment (owner decision 2026-11-29); the car set-up asks again after the
 * car is created if it is still open. (The former second moment after the first QR code is gone: every
 * new car goes through the set-up's sticker step and test, Task 14.) The target is decided before
 * navigating (an owner who already has a car, e.g. a renewed plan, goes to Fahrzeuge, the set-up's own
 * rule), so no later replace fights the notification screen pushed above it.
 *
 * An owner who already has a car (a renewed plan, a second purchase; owner's recording 2026-12-20) is not
 * offered the first-car set-up: „Ihr Schutz ist aktiv“ and one button to Start. Until the vehicles are
 * read only the logo shows, so neither version flashes; offline counts as no car (the set-up, as before).
 */
export default function Success() {
  const router = useRouter();
  const { kind } = useLocalSearchParams<{ kind?: string }>();
  // A Lifetime purchase is no subscription: „Ihr Abo läuft“ would be wrong (device test 2026-12-10).
  const [lifetime, setLifetime] = useState(false);
  const [busy, setBusy] = useState(false);
  // The account has a car already: null while read.
  const [hasCar, setHasCar] = useState<boolean | null>(null);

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
    let on = true;
    void api<{ vehicles: PortalVehicle[] }>('/v1/vehicles')
      .then((r) => on && setHasCar(r.vehicles.length > 0))
      .catch(() => on && setHasCar(false));
    return () => {
      on = false;
    };
  }, []);

  // Our explanation, then the system prompt; only once and only while iOS / Android can still ask.
  const askPush = async () => {
    const asked = await getFlag('pushAsked');
    const p = await permission().catch(() => 'granted' as const);
    if (!asked && p === 'undetermined') router.push('/push-erlauben');
  };

  const next = async () => {
    setBusy(true);
    // „Auto anlegen“ starts the car set-up (redesign 2027, frame 2.7 → 3.1); at the plan's vehicle
    // limit there is nothing to create, so Fahrzeuge (read once here; offline: the set-up, which says
    // what is wrong when creating).
    const full = await api<{ vehicles: PortalVehicle[] }>('/v1/vehicles')
      .then((r) => r.vehicles.length >= PLAN_LIMIT_DEFAULTS.vehicles)
      .catch(() => false);
    const target: Href = full ? '/fahrzeuge' : newCarHref;
    router.replace(target);
    setBusy(false);
    // Owner decision 2026-11-29: right after the payment, before anything else, the app asks for
    // notifications (alerts arrive by push only). The set-up asks again after the car if skipped.
    await askPush();
  };

  // The car exists already: Start, then the same notification question as above.
  const toStart = async () => {
    router.replace('/');
    await askPush();
  };

  const header = (
    <Stack.Screen options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
  );
  if (hasCar === null)
    return (
      <Screen>
        {header}
        <View style={s.hero}>
          <PulsingLogo />
        </View>
      </Screen>
    );
  if (hasCar)
    return (
      <Screen>
        {header}
        <View style={s.hero} testID="success-active">
          <PulsingLogo />
          <View style={s.center}>
            <Title highlight={t('successActiveTitleHl')}>{t('successActiveTitle')}</Title>
          </View>
          <P muted style={s.centerText}>
            {kind === 'free'
              ? t('complimentarySuccessText')
              : t(lifetime ? 'successActiveLifetimeText' : 'successActiveText')}
          </P>
        </View>
        <Button label={t('successToStart')} onPress={() => void toStart()} testID="success-start" />
      </Screen>
    );
  return (
    <Screen>
      {header}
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
      <Button
        label={t('addCarCta')}
        busy={busy}
        onPress={() => void next()}
        testID="success-next"
      />
    </Screen>
  );
}

const s = StyleSheet.create({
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
  },
  dotNow: { shadowOpacity: 0.35, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
  line: { width: 2, flexGrow: 1, minHeight: 22 },
  tx: { flex: 1, paddingBottom: 18 },
});
