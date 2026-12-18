import { useRouter } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useAuth } from '@/lib/auth';
import { leaveDemo } from '@/lib/demo-mode';
import { t } from '@/lib/i18n';
import { type as typeScale, useTheme } from '@/theme/tokens';

/**
 * „Demo beenden“ in the header of every screen while the read-only demo runs (2026-12-18): back to the
 * sign-up, or to the paywall for an account without a plan. A plain text button, no frame.
 */
export function DemoEndButton() {
  const c = useTheme();
  const router = useRouter();
  const { account } = useAuth();
  return (
    <Pressable
      accessibilityRole="button"
      testID="demo-end"
      hitSlop={12}
      onPress={() => leaveDemo(router, Boolean(account))}
      style={{ paddingHorizontal: 8, minHeight: 44, justifyContent: 'center' }}
    >
      <Text style={[typeScale.label, { color: c.primary }]}>{t('demoExit')}</Text>
    </Pressable>
  );
}
