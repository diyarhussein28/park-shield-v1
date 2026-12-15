import { useRouter } from 'expo-router';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Icon, type IconName } from '@/components/icons';
import { Button, Chip } from '@/components/ui';
import { t } from '@/lib/i18n';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';

const SAMPLE_DECAL = require('../../assets/sample-decal.png');

/**
 * „So funktioniert ParkShield“ (design 2026-12-15 §A2) on Start for accounts that never had a plan: a
 * sample alert, the sample decal with a large „MUSTER“ over it (a bundled picture of code BEISPIEL,
 * which belongs to no vehicle: nothing here can be printed and used), and the three steps.
 */
export function HowItWorks() {
  const c = useTheme();
  const steps: [IconName, string][] = [
    ['bell', t('howStep1')],
    ['clock', t('howStep2')],
    ['phone', t('howStep3')],
  ];
  return (
    <View
      testID="how-it-works"
      style={[s.card, { backgroundColor: c.surface, borderColor: c.border }]}
    >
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

      <View
        testID="sample-decal"
        accessible
        accessibilityLabel={`${t('sampleBadge')}: ${t('sampleDecalOverlay')}`}
        style={[s.decal, { borderColor: c.border }]}
      >
        <Image source={SAMPLE_DECAL} style={s.decalImage} resizeMode="contain" />
        <View style={s.overlay} pointerEvents="none">
          <Text style={[s.overlayText, { color: c.urgent, borderColor: c.urgent }]}>
            {t('sampleDecalOverlay')}
          </Text>
        </View>
      </View>

      {steps.map(([icon, text]) => (
        <View key={icon} style={s.step}>
          <Icon name={icon} size={20} color={c.primary} />
          <Text style={[typeScale.body, s.flex, { color: c.fg }]}>{text}</Text>
        </View>
      ))}
    </View>
  );
}

/** Warnungen (and the like) for accounts that never had a plan: what the tab will hold, and the way there. */
export function LockedTab({ text, testID }: { text: string; testID?: string }) {
  const c = useTheme();
  const router = useRouter();
  return (
    <View
      testID={testID}
      style={[s.card, s.center, { backgroundColor: c.surface, borderColor: c.border }]}
    >
      <View style={[s.lock, { backgroundColor: c.infoBg }]}>
        <Icon name="lock" size={32} color={c.primary} />
      </View>
      <Text style={[typeScale.body, s.centerText, { color: c.fg }]}>{text}</Text>
      <Button label={t('lockedCta')} onPress={() => router.push('/tarif')} testID="locked-cta" />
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
  decal: {
    alignSelf: 'center',
    width: 200,
    height: 200,
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  decalImage: { width: '100%', height: '100%', opacity: 0.55 },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  overlayText: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: 4,
    borderWidth: 3,
    borderRadius: 8,
    paddingHorizontal: 10,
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
