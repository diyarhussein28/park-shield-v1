import { Tabs } from 'expo-router';
import { BrandTabBar } from '@/components/tab-bar';
import { useAlerts } from '@/lib/alerts-store';
import { t } from '@/lib/i18n';
import { pt } from '@/lib/portal-i18n';
import { stackOptions } from '@/theme/navigation';
import { useTheme } from '@/theme/tokens';

/**
 * The four tabs (owner decision 2026-11-20): Start · Warnungen · Fahrzeuge · Konto, with the branded
 * tab bar; the badge on Warnungen counts alerts not opened yet. Everything else is pushed above the tabs.
 */
export default function TabsLayout() {
  const c = useTheme();
  // The badge counts alerts not opened yet (server-side), not „open“ ones (2026-11-22).
  const { unseen } = useAlerts();
  return (
    <Tabs
      tabBar={(props) => <BrandTabBar {...props} badges={{ alerts: unseen }} />}
      screenOptions={{
        ...stackOptions(c),
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('homeTitle'),
          // Own header over the photo in the screen (redesign 2027, Start 4.1); the title stays the
          // tab's label for VoiceOver.
          headerShown: false,
        }}
      />
      {/* Own header in the screen: logo, wordmark and the large title (design 2026-11-22). */}
      <Tabs.Screen name="alerts" options={{ title: t('alertsTitle'), headerShown: false }} />
      {/* Own large title in the screen (redesign 2027, frame 5.1). */}
      <Tabs.Screen
        name="fahrzeuge"
        options={{ title: pt('portal.vehiclesTitle'), headerShown: false }}
      />
      {/* Own large title in the screen (redesign 2027, frame 6.1). */}
      <Tabs.Screen name="konto" options={{ title: t('tabAccount'), headerShown: false }} />
    </Tabs>
  );
}
