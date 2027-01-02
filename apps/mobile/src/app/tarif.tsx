import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/icons';
import { StepProgress } from '@/components/list';
import { CheckoutForm } from '@/components/subscription';
import { Banner, Button, Screen, Title, YELLOW_CHIP } from '@/components/ui';
import { api } from '@/lib/api';
import { useOptionalAuth } from '@/lib/auth';
import { isComplimentary } from '@/lib/billing';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { payFirstActive, useSignupMode } from '@/lib/pay-first';
import { CHRISTMAS_PROMO, christmasPromoActive, setDefaultCoupon } from '@/lib/coupons';
import type { SubscriptionSummary } from '@/lib/portal';
import { setValue } from '@/lib/prefs';
import { useOptionalProfile } from '@/lib/profile';
import { isStoreBillingAvailable } from '@/lib/purchases';
import { declineReminders, reminderChoice, startReminders } from '@/lib/subscribe-reminders';
import { space, type as typeScale, useTheme } from '@/theme/tokens';
import { PAY_FIRST_STEP, SIGNUP_STEP, SIGNUP_STEPS } from '@/lib/signup-steps';
import { startDemo, useDemoEnabled } from '@/lib/demo-mode';

/**
 * The paywall (§5.4, P7), last step of the sign-up, as approved by the owner and the lawyer (2026-12-20):
 * the title with the sticker and the benefits, then `CheckoutForm` (yearly or Lifetime as two plan cards,
 * the term line, the contract texts in a sheet, the immediate-start declaration and one § 312j button
 * „Zahlungspflichtig bestellen“ with the chosen plan's price), then „Erst ausprobieren: Demo ansehen“ as
 * a text link. No upgrade. After the payment: the welcome moment, then straight to „Auto anlegen“.
 *
 * Pay first (plan 2026-12-20, spec §6.1): without a full session and with pay first on (the switch and
 * store billing, or a provisional account already made) the paywall is the first sign-up step, right
 * after the welcome slides: step 1 of 3, a visible „Schon Kunde oder Gratiszugang? Anmelden“, and
 * „Später“ (and the ✕) open the e-mail sign-up (owner decision, §12 Q1). A purchase continues on
 * „Konto sichern“. Nothing that needs a session is asked without one.
 */
// Task 9 re-renders this same file as the real 80 × 80 sticker, so the paywall shows it automatically.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- bundled image (Metro asset id)
const STICKER = require('../../assets/sample-decal.png');
const BENEFITS = [
  'paywallBenefit1',
  'paywallBenefit2',
  'paywallBenefit3',
  'paywallBenefit4',
] as const;

export default function Plans() {
  const router = useRouter();
  const demoOn = useDemoEnabled();
  const c = useTheme();
  const newAccount = useOptionalProfile()?.newAccount ?? false;
  // Who the paywall sells to: a full session, or not (none, or a provisional one); undefined while the
  // Keychain is read. Without an AuthProvider (a screen rendered on its own) as before: a full session.
  const auth = useOptionalAuth();
  const full = !auth
    ? true
    : auth.account === undefined
      ? undefined
      : auth.account && auth.provisional === false;
  const store = isStoreBillingAvailable();
  const signupMode = useSignupMode({ enabled: store && full === false });
  /** Pay first without a full session: this paywall is the first sign-up step. */
  const payFirst =
    full === false && (auth?.provisional === true || payFirstActive(signupMode, store));
  // The step bar belongs to the sign-up only (`/app-sperre` passes flow=signup), not to a paywall opened
  // later from Start or „Jetzt schützen“ (device test 2026-12-15).
  const params = useLocalSearchParams<{ flow?: string; trial?: string }>();
  const signup = params.flow === 'signup';
  // Without a back arrow (sign-up, cold start) a ✕ in the header does what „Später“ does: the long
  // paywall needs no scrolling to leave it (device test 2026-12-15). Asked of this screen's own
  // navigator after mount and on every focus, not during render: the first render of a pushed paywall
  // can still see the old navigation state, and nothing renders the screen again afterwards, which
  // left the ✕ next to the back arrow.
  const navigation = useNavigation();
  const [canGoBack, setCanGoBack] = useState(true);
  useEffect(() => {
    const check = () => setCanGoBack(navigation.canGoBack());
    check();
    return navigation.addListener('focus', check);
  }, [navigation]);
  // „Zahlung erhalten“: the payment is being confirmed or is confirmed. Only the confirmation shows until
  // the next screen has landed; nothing to choose or skip (owner's recording 2026-12-20).
  const [confirming, setConfirming] = useState(false);
  const closable = (newAccount || payFirst) && !canGoBack && !confirming;
  // Complimentary access (docs/complimentary-access.md): nothing to buy, straight on to the car. Only a
  // full session can hold it; without one the request would only answer 401.
  // An account with a live plan has nothing to buy either: „Demo beenden“ and a sign-in through the
  // sign-up open this screen for every account, which then only said „Sie haben bereits ein aktives
  // ParkShield-Abo“ (owner test 2026-12-20) — it goes straight to Start. Read once when the screen opens,
  // so a purchase made here still continues with its own next step.
  const [free, setFree] = useState(false);
  useEffect(() => {
    if (full !== true) return;
    void api<{ subscription: SubscriptionSummary | null }>('/v1/billing/subscription')
      .then((r) => {
        if (isComplimentary(r.subscription)) setFree(true);
        else if (r.subscription) router.replace('/');
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);
  // The paywall on app start waits 24 hours from here (design 2026-12-15 §A3), also after the sign-up.
  useEffect(() => {
    if (newAccount) void setValue('paywallShownAt', new Date().toISOString());
  }, [newAccount]);

  // Anonymous step count (2026-12-18).
  useEffect(() => track('paywall_view'), []);

  // Christmas campaign (owner decision 2026-12-22): 25 % off, applied automatically, no code to type.
  // A partner link's coupon (set before this screen mounted) always wins.
  useEffect(() => {
    if (store && christmasPromoActive()) setDefaultCoupon(CHRISTMAS_PROMO.code);
  }, [store]);
  const christmas = store && christmasPromoActive();

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // „Später“ (design 2026-12-15 §A1): the first time it asks once whether to remind; never again.
  const later = async () => {
    track('paywall_later');
    // Without an account: today's e-mail sign-up (owner decision 2026-12-20), no reminder question.
    if (payFirst) return router.replace('/registrieren');
    if ((await reminderChoice()) !== null) return leave();
    Alert.alert(t('remindAskTitle'), t('remindAskText'), [
      {
        text: t('remindAskNo'),
        style: 'cancel',
        onPress: async () => {
          await declineReminders();
          router.replace('/');
        },
      },
      {
        text: t('remindAskYes'),
        onPress: async () => {
          await startReminders();
          router.replace('/');
        },
      },
    ]);
  };
  if (free)
    return (
      <Screen>
        <Title>{t('complimentaryBadge')}</Title>
        <Banner tone="ok" testID="complimentary-no-payment">
          {t('complimentaryNoPayment')}
        </Banner>
        <Button
          label={t('complimentaryContinue')}
          onPress={() => router.replace({ pathname: '/erfolg', params: { kind: 'free' } })}
          testID="complimentary-continue"
        />
      </Screen>
    );
  return (
    <Screen>
      {/* Always rendered: options set once stay set when the element goes away, so a ✕ shown while
          the screen did not know its way back yet must be taken away again explicitly. */}
      <Stack.Screen
        options={{
          headerRight: !closable
            ? undefined
            : () => (
                <Pressable
                  testID="paywall-close"
                  accessibilityRole="button"
                  accessibilityLabel={t('paywallLater')}
                  hitSlop={12}
                  onPress={() => void later()}
                  style={{ padding: 6 }}
                >
                  <Icon name="close" size={26} color={c.fg} />
                </Pressable>
              ),
        }}
      />
      {payFirst ? (
        <StepProgress
          step={PAY_FIRST_STEP.plan}
          total={SIGNUP_STEPS}
          label={t('signUpStep', { step: PAY_FIRST_STEP.plan, total: SIGNUP_STEPS })}
          next={t('signUpNextSecure')}
        />
      ) : (
        newAccount &&
        signup && (
          <StepProgress
            step={SIGNUP_STEP.plan}
            total={SIGNUP_STEPS}
            label={t('signUpStep', { step: SIGNUP_STEP.plan, total: SIGNUP_STEPS })}
            next={t('signUpNext5')}
          />
        )
      )}
      {/* Christmas campaign (owner decision 2026-12-22/23): the discount is already applied below, so
          this only announces it; no code input is shown here. The snowflakes are decorative only. */}
      {christmas && (
        <View
          testID="paywall-christmas"
          style={[s.christmas, { backgroundColor: c.infoBg, borderColor: c.highlight }]}
        >
          <View style={[s.christmasSnowTl, { opacity: 0.6 }]}>
            <Icon name="snowflake" size={14} color={c.highlight} />
          </View>
          <View style={[s.christmasSnowBr, { opacity: 0.5 }]}>
            <Icon name="snowflake" size={11} color={c.highlight} />
          </View>
          <View style={s.christmasHead}>
            <View style={[s.christmasIcon, { backgroundColor: YELLOW_CHIP.bg }]}>
              <Icon name="gift" size={18} color={YELLOW_CHIP.fg} />
            </View>
            <View style={s.flex}>
              <Text style={[typeScale.caption, { color: c.muted }]}>
                {t('paywallChristmasTitle')}
              </Text>
              <Text style={[typeScale.body, { color: c.fg, fontWeight: '700' }]}>
                {t('paywallChristmasSub', { pct: CHRISTMAS_PROMO.pct })}
              </Text>
            </View>
          </View>
          <View style={[s.christmasUntil, { backgroundColor: c.tileBlue }]}>
            <Icon name="calendarEvent" size={13} color={c.tileBlueFg} />
            <Text style={[typeScale.caption, { color: c.tileBlueFg, fontWeight: '700' }]}>
              {t('paywallChristmasUntil')}
            </Text>
          </View>
        </View>
      )}
      {/* Header of frame 2.1: the title with the real sticker tilted beside it (it wraps, never
          overlaps, at large text and 320 pt), then the four benefits. */}
      <View style={s.head}>
        <View style={s.headTitle}>
          <Title highlight={t('paywallTitleHighlight')}>{t('paywallTitle')}</Title>
        </View>
        <View testID="paywall-sticker" style={s.sticker}>
          <Image
            source={STICKER}
            style={s.stickerImage}
            resizeMode="contain"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        </View>
      </View>
      <View style={s.benefits} testID="paywall-benefits">
        {BENEFITS.map((k) => (
          <View key={k} style={s.benefit}>
            <Icon name="check" size={18} color={c.highlight} />
            <Text style={[typeScale.body, s.benefitText, { color: c.fg }]}>{t(k)}</Text>
          </View>
        ))}
      </View>
      {/* Pay first: existing customers and complimentary access sign in instead of buying (spec §6.1). */}
      {payFirst && !confirming && (
        <Button
          label={t('paywallSignIn')}
          variant="ghost"
          onPress={() => {
            track('paywall_signin_tap');
            router.push('/anmelden');
          }}
          testID="paywall-signin"
        />
      )}
      {/* After the payment: how to be alerted (push, then the optional SMS number), 2026-12-18. Pay
          first: a purchase without an account goes on to „Konto sichern“; where pay first is not
          possible, the tap leads to the e-mail sign-up. A full session buys as before. */}
      <CheckoutForm
        showFeatures={false}
        preferTrial={params.trial === '1'}
        onPaid={() => router.replace('/benachrichtigung-einrichten')}
        onSecure={() => router.replace('/konto-sichern')}
        onNeedAccount={() => router.push('/registrieren')}
        onConfirming={setConfirming}
      />
      {/* First try it: the real app, read-only, with the demo data (2026-12-18); a text link under the
          form since 2026-12-20. */}
      {demoOn && !confirming && (
        <Button
          label={t('demoTry')}
          variant="ghost"
          onPress={() => {
            startDemo();
            router.replace('/');
          }}
          testID="paywall-demo"
        />
      )}
      {(newAccount || payFirst) && !confirming && (
        <Button
          label={t('paywallLater')}
          variant="ghost"
          onPress={() => void later()}
          testID="paywall-later"
        />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headTitle: { flex: 1, flexShrink: 1 },
  sticker: { width: 96, height: 96, transform: [{ rotate: '7deg' }] },
  stickerImage: { width: '100%', height: '100%' },
  benefits: { gap: space.sm },
  benefit: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  benefitText: { flex: 1, flexShrink: 1 },
  flex: { flex: 1, flexShrink: 1 },
  christmas: {
    borderWidth: 1.5,
    borderRadius: 16,
    padding: space.md,
    gap: space.sm,
    overflow: 'hidden',
  },
  christmasSnowTl: { position: 'absolute', top: 8, left: 10 },
  christmasSnowBr: { position: 'absolute', bottom: 8, right: 10 },
  christmasHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  christmasIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  christmasUntil: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
