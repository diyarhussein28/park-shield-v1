import { STORE_MONTH_PRICE_CENTS, STORE_PLAN_PRICE_CENTS } from '@parkshield/shared/plans';
import { useRouter, type Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/icons';
import { Button, Card } from '@/components/ui';
import { lang, t } from '@/lib/i18n';
import { useSignupMode } from '@/lib/pay-first';
import { euro } from '@/lib/portal';
import { isStoreBillingAvailable } from '@/lib/purchases';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';

/** The stores' free trial as the screens before the paywall name it. */
export interface TrialOffer {
  /** „ab 1,99 € / Monat“, or the yearly price while no monthly plan is sold. */
  after: string;
  year: string;
  month: string | null;
}

/**
 * The trial for the welcome slides, Start without a plan and the locked tabs (owner-approved mockups
 * 2027-01-02): the server's switch decides, the store is not asked here (before the sign-in it must not
 * be). So these texts say „für Neukunden“; the paywall shows a trial only once the store confirmed it.
 */
export function useTrialOffer(enabled = true): TrialOffer | null {
  const store = isStoreBillingAvailable();
  const mode = useSignupMode({ enabled: store && enabled });
  if (!enabled || !store || !mode?.trialEnabled) return null;
  const year = euro(STORE_PLAN_PRICE_CENTS, lang());
  const month = mode.monthlyEnabled ? euro(STORE_MONTH_PRICE_CENTS, lang()) : null;
  return {
    year,
    month,
    after: month
      ? t('trialFromPrice', { price: t('pricePerMonth', { price: month }) })
      : t('payButtonYearSub', { price: year }),
  };
}

/** The yellow gift card „7 Tage kostenlos testen“. */
export function TrialTeaser({ sub }: { sub: string }) {
  const c = useTheme();
  return (
    <View
      testID="trial-teaser"
      accessible
      style={[s.teaser, { backgroundColor: c.tileYellow, borderColor: `${c.accent}66` }]}
    >
      <View style={[s.gift, { backgroundColor: c.accent }]}>
        <Icon name="gift" size={22} color={c.accentFg} />
      </View>
      <View style={s.flex}>
        <Text style={[typeScale.label, { color: c.fg, fontWeight: '700' }]}>
          {t('trialTeaser')}
        </Text>
        <Text testID="trial-teaser-sub" style={[typeScale.caption, { color: c.muted }]}>
          {sub}
        </Text>
      </View>
    </View>
  );
}

/**
 * The way to the plans from a screen without one: „Kostenlos testen“ while a trial is offered (the paywall
 * then opens with a plan that has it), else `label`.
 */
export function PlansButton({
  offer,
  label,
  note = false,
  testID,
}: {
  offer: TrialOffer | null;
  label: string;
  /** The price after the trial in a line under the button. */
  note?: boolean;
  testID?: string;
}) {
  const c = useTheme();
  const router = useRouter();
  const to: Href = offer ? { pathname: '/tarif', params: { trial: '1' } } : '/tarif';
  return (
    <>
      <Button
        label={offer ? t('trialCta') : label}
        onPress={() => router.push(to)}
        testID={testID}
      />
      {offer && note && (
        <Text testID="trial-note" style={[typeScale.caption, s.center, { color: c.muted }]}>
          {t('trialNote', { price: offer.after })}
        </Text>
      )}
    </>
  );
}

/** „7. Januar“: the day `days` from now (the store's own day count). */
const dayIn = (days: number) =>
  new Intl.DateTimeFormat(lang() === 'en' ? 'en-GB' : 'de-DE', {
    day: 'numeric',
    month: 'long',
  }).format(new Date(Date.now() + days * 86_400_000));

/**
 * „So läuft Ihre Testphase“ on the paywall (§ 312j BGB): what happens today, when we remind, what is
 * charged when, and how to pay nothing. Our reminder is only named when it really goes out
 * (trials.service.ts sends none for a trial shorter than its notice).
 */
export function TrialTimeline({
  days,
  reminderDays,
  price,
}: {
  days: number;
  reminderDays: number;
  price: string;
}) {
  const c = useTheme();
  const steps = [
    { color: c.timelineDone, title: t('trialToday'), text: t('trialTodayText') },
    ...(days > reminderDays
      ? [
          {
            color: c.highlight,
            title: t('trialRemind', { date: dayIn(days - reminderDays) }),
            text: t('trialRemindText', { days: reminderDays }),
          },
        ]
      : []),
    {
      color: c.accent,
      title: t('trialFirstPayment', { date: dayIn(days), price }),
      text: t('trialFirstPaymentText'),
    },
  ];
  return (
    <Card testID="pay-facts-trial">
      <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg }]}>
        {t('trialPlanTitle')}
      </Text>
      <View>
        {steps.map((step, i) => {
          const last = i === steps.length - 1;
          return (
            <View key={step.title} style={s.step}>
              <View style={s.dotCol}>
                <View style={[s.dot, { backgroundColor: step.color }]} />
                {!last && <View style={[s.line, { backgroundColor: c.timelineLine }]} />}
              </View>
              <View style={[s.flex, !last && s.stepGap]}>
                <Text style={[typeScale.label, { color: c.fg, fontWeight: '700' }]}>
                  {step.title}
                </Text>
                <Text style={[typeScale.caption, { color: c.muted }]}>{step.text}</Text>
              </View>
            </View>
          );
        })}
      </View>
      <View style={s.cancel}>
        <Icon name="check" size={18} color={c.successFg} />
        <Text style={[typeScale.caption, s.flex, { color: c.successFg, fontWeight: '600' }]}>
          {t('trialCancel')}
        </Text>
      </View>
    </Card>
  );
}

/** Lifetime is a one-time purchase, for which the stores have no trial: said before the payment. */
export function LifetimeNoTrial({ year, month }: { year: boolean; month: boolean }) {
  const c = useTheme();
  const plans = t(
    year && month ? 'lifetimeTryBoth' : year ? 'lifetimeTryYear' : 'lifetimeTryMonth',
  );
  return (
    <Card testID="lifetime-no-trial" style={s.notice}>
      <Text style={[typeScale.label, { color: c.fg, fontWeight: '700' }]}>
        {t('lifetimeNoTrialTitle')}
      </Text>
      <Text style={[typeScale.caption, { color: c.muted }]}>
        {t('lifetimeNoTrialText', { plans })}
      </Text>
    </Card>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  teaser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: space.md,
  },
  gift: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  step: { flexDirection: 'row', gap: space.md },
  dotCol: { width: 14, alignItems: 'center', paddingTop: 4 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  line: { width: 2, flex: 1, marginTop: 4 },
  stepGap: { paddingBottom: space.md },
  cancel: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  notice: { gap: space.xs },
});
