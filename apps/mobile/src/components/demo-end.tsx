import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useAuth } from '@/lib/auth';
import { leaveDemo } from '@/lib/demo-mode';
import { t } from '@/lib/i18n';
import { radius, type as typeScale, useTheme } from '@/theme/tokens';
import { Icon } from './icons';

/**
 * „Demo beenden“ in the header of every screen while the read-only demo runs (2026-12-18): back to the
 * sign-up, or to the paywall for an account without a plan. A filled button with a close mark, so it is
 * found at a glance (owner request 2026-12-19: the plain text link was overlooked).
 */
export function DemoEndButton() {
  const c = useTheme();
  const router = useRouter();
  const { account } = useAuth();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('demoExit')}
      testID="demo-end"
      hitSlop={8}
      onPress={() => leaveDemo(router, Boolean(account))}
      style={({ pressed }) => [s.pill, { backgroundColor: pressed ? c.primaryHover : c.primary }]}
    >
      <Icon name="close" size={16} color={c.primaryFg} />
      <Text style={[typeScale.label, s.label, { color: c.primaryFg }]}>{t('demoExit')}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    marginRight: 12,
  },
  label: { fontWeight: '700' },
});
