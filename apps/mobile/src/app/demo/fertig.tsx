import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Celebration } from '@/components/celebration';
import { Button, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { demoExit } from '@/lib/demo';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { setFlag } from '@/lib/prefs';

/** Demo, the end: back to the paywall (signed in) or on to the sign-up (owner request 2026-12-18). */
export default function DemoDone() {
  const router = useRouter();
  const { signedIn } = useAuth();

  useEffect(() => track('demo_done'), []);

  const protect = async () => {
    // From the welcome slides: the next app start goes to sign-in, not the slides again.
    if (!signedIn) await setFlag('onboarded', true);
    router.replace(demoExit(signedIn));
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: t('demoOpen'), headerBackVisible: false }} />
      <Celebration title={t('demoDoneTitle')} text={t('demoDoneText')} />
      <Button label={t('demoProtectNow')} onPress={() => void protect()} testID="demo-protect" />
      <Button
        label={t('demoAgain')}
        variant="ghost"
        onPress={() => router.replace('/demo')}
        testID="demo-again"
      />
    </Screen>
  );
}
