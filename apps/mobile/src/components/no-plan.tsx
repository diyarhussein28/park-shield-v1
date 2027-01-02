import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/components/icons';
import { appPlanPrice } from '@/components/subscription';
import { PlansButton, TrialTeaser, useTrialOffer } from '@/components/trial';
import { Card, Chip, Title } from '@/components/ui';
import { startDemo, useDemoEnabled } from '@/lib/demo-mode';
import { t } from '@/lib/i18n';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';

/* eslint-disable @typescript-eslint/no-require-imports -- bundled picture (Metro asset id) */
// The real 80 × 80 sticker (square), the same artwork the owner gets.
const STICKER = require('../../assets/images/sticker-80x80.png');
/* eslint-enable @typescript-eslint/no-require-imports */

/**
 * Start without a plan (redesign 2027, frame 4.7): „Nicht geschützt“, the headline, the real sticker
 * with a „MUSTER“ over it (a bundled picture of code BEISPIEL, which belongs to no vehicle: nothing
 * here can be printed and used), the price line and the ONE button „Jetzt schützen“ to the plans.
 * New accounts (never had a plan) also get the explainer below (`HowItWorks`), and while the stores' free
 * trial is offered its card, both prices after it and „Kostenlos testen“ (2027-01-02).
 */
export function NoPlanStart({ newAccount }: { newAccount: boolean }) {
  const c = useTheme();
  const router = useRouter();
  const demoOn = useDemoEnabled();
  const trial = useTrialOffer(newAccount);
  return (
    <>
      <View testID="home-no-plan" style={s.hero}>
        <Chip tone="warn" dot>
          {t('homeNoPlanChip')}
        </Chip>
        <Title highlight={t('homeNoPlanHighlight')} tone="yellow">
          {t('homeNoPlanTitle')}
        </Title>
        <Text style={[typeScale.body, { color: c.muted }]}>{t('homeNoPlanText')}</Text>
      </View>

      {trial && <TrialTeaser sub={t('trialTeaserHome')} />}
      <Card style={s.priceCard}>
        <View
          testID="sample-decal"
          accessible
          accessibilityLabel={`${t('sampleBadge')}: ${t('sampleDecalOverlay')}`}
          style={[s.decal, { borderColor: c.glassBorder }]}
        >
          <Image
            testID="sample-decal-image"
            source={STICKER}
            style={s.decalImage}
            resizeMode="contain"
          />
          <View style={s.overlay} pointerEvents="none">
            {/* One line, never „MUSTE / R“ (owner's recording 2026-12-20): a stamp on the fixed 80 pt
                picture does not grow with the text size (the box's label carries the word) and
                shrinks to fit where a font is wider. */}
            <Text
              testID="sample-decal-stamp"
              numberOfLines={1}
              maxFontSizeMultiplier={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              style={[s.overlayText, { color: c.urgent, borderColor: c.urgent }]}
            >
              {t('sampleDecalOverlay')}
            </Text>
          </View>
        </View>
        <View style={s.flex}>
          {/* The paywall's price (shared plan constant), the same line with „inkl. 19 % MwSt.“. */}
          <Text testID="home-price" style={[typeScale.label, { color: c.fg, fontWeight: '700' }]}>
            {!trial
              ? t('planPriceLine', { price: appPlanPrice() })
              : trial.month
                ? t('trialHomePriceMonthly', { year: trial.year, month: trial.month })
                : t('trialHomePrice', { year: trial.year })}
          </Text>
          <Text style={[typeScale.caption, { color: c.muted }]}>
            {t(trial ? 'trialHomeSticker' : 'homeNoPlanPriceSub')}
          </Text>
        </View>
      </Card>

      <PlansButton offer={trial} label={t('lockedCta')} testID="home-plans" />
      {demoOn && (
        <Pressable
          testID="home-demo"
          accessibilityRole="button"
          onPress={() => {
            startDemo();
            router.replace('/');
          }}
          style={s.demo}
        >
          <Text style={[typeScale.label, { color: c.highlight }]}>{t('demoOpen')}</Text>
        </Pressable>
      )}

      {newAccount && <HowItWorks />}
    </>
  );
}

/**
 * „So funktioniert ParkShield“ (design 2026-12-15 §A2) for accounts that never had a plan: a sample
 * alert and the three steps.
 */
export function HowItWorks() {
  const c = useTheme();
  const steps: [IconName, string][] = [
    ['bell', t('howStep1')],
    ['clock', t('howStep2')],
    ['phone', t('howStep3')],
  ];
  return (
    <Card testID="how-it-works">
      <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg }]}>
        {t('howItWorksTitle')}
      </Text>

      <View
        accessible
        accessibilityLabel={`${t('sampleBadge')}: ${t('sampleAlertTitle')}, ${t('sampleAlertAgo')}`}
        style={[s.alert, { backgroundColor: c.bg, borderColor: c.border }]}
      >
        <View style={[s.alertIcon, { backgroundColor: c.infoBg }]}>
          <Icon name="car" size={22} color={c.primary} />
        </View>
        <View style={s.flex}>
          <Text style={[typeScale.label, { color: c.fg }]}>{t('sampleAlertTitle')}</Text>
          <Text style={[typeScale.caption, { color: c.muted }]}>{t('sampleAlertAgo')}</Text>
        </View>
        <Chip tone="neutral">{t('sampleBadge')}</Chip>
      </View>

      {steps.map(([icon, text]) => (
        <View key={icon} style={s.step}>
          <Icon name={icon} size={20} color={c.primary} />
          <Text style={[typeScale.body, s.flex, { color: c.fg }]}>{text}</Text>
        </View>
      ))}
    </Card>
  );
}

/** Warnungen (and the like) for accounts that never had a plan: what the tab will hold, and the way there. */
export function LockedTab({ text, testID }: { text: string; testID?: string }) {
  const c = useTheme();
  const trial = useTrialOffer();
  return (
    <View
      testID={testID}
      style={[s.card, s.center, { backgroundColor: c.surface, borderColor: c.border }]}
    >
      <View style={[s.lock, { backgroundColor: c.infoBg }]}>
        <Icon name="lock" size={32} color={c.primary} />
      </View>
      <Text style={[typeScale.body, s.centerText, { color: c.fg }]}>{text}</Text>
      <PlansButton offer={trial} label={t('lockedCta')} note testID="locked-cta" />
    </View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  center: { alignItems: 'stretch' },
  centerText: { textAlign: 'center' },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space.md,
  },
  alertIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demo: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  hero: { gap: space.sm, alignItems: 'flex-start' },
  priceCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  decal: {
    width: 80,
    height: 80,
    borderWidth: 1,
    borderRadius: 10,
    overflow: 'hidden',
  },
  decalImage: { width: '100%', height: '100%', opacity: 0.7 },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  overlayText: {
    maxWidth: '100%',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    borderWidth: 2,
    borderRadius: 5,
    paddingHorizontal: 4,
    transform: [{ rotate: '-18deg' }],
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  step: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  lock: {
    alignSelf: 'center',
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
