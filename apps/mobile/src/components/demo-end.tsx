import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/lib/auth';
import { leaveDemo } from '@/lib/demo-mode';
import { t } from '@/lib/i18n';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';
import { Icon } from './icons';

/**
 * The demo bar (owner request 2026-12-19): one fixed strip at the very top of every screen while the
 * read-only demo runs, above the navigation, so it looks the same everywhere (in the native headers the
 * button was squeezed differently on every iOS screen). Left „Demo“, right a filled „Demo beenden“: back
 * to the sign-up, or to the paywall for an account without a plan.
 */
/** Height of the bar below the status bar. */
export const DEMO_BAR_HEIGHT = 52;

export function DemoBar({ topInset = 0 }: { topInset?: number }) {
  const c = useTheme();
  const router = useRouter();
  const { account } = useAuth();
  return (
    <View
      testID="demo-bar"
      style={[
        s.bar,
        { paddingTop: topInset, height: topInset + DEMO_BAR_HEIGHT, backgroundColor: c.infoBg },
      ]}
    >
      <Text style={[typeScale.label, s.label, { color: c.infoFg }]} numberOfLines={1}>
        {t('demoBarLabel')}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('demoExit')}
        testID="demo-end"
        hitSlop={6}
        onPress={() => leaveDemo(router, Boolean(account))}
        style={({ pressed }) => [s.pill, { backgroundColor: pressed ? c.primaryHover : c.primary }]}
      >
        <Icon name="close" size={16} color={c.primaryFg} />
        <Text style={[typeScale.label, s.pillText, { color: c.primaryFg }]} numberOfLines={1}>
          {t('demoExit')}
        </Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingHorizontal: space.md,
  },
  label: { flexShrink: 1, fontWeight: '700' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
  },
  pillText: { fontWeight: '700' },
});
