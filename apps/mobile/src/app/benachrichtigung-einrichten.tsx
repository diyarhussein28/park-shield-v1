import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ShieldArt } from '@/components/art';
import { StepProgress } from '@/components/list';
import { PhoneVerify } from '@/components/phone-setup';
import { Banner, Button, P, Screen, Title } from '@/components/ui';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { setFlag } from '@/lib/prefs';
import { useOptionalProfile } from '@/lib/profile';
import { permission, requestPermission } from '@/lib/push';

type Step = 'push' | 'sms';

/**
 * Right after the payment (owner decision 2026-12-18): how we reach the owner. First the notification
 * permission (alerts arrive by push only), then the optional SMS number for the one escalation SMS
 * after 30 minutes, with its own consent and „Ohne SMS weiter“. Then the success screen.
 */
export default function AlertsSetup() {
  const router = useRouter();
  const profile = useOptionalProfile();
  const [step, setStep] = useState<Step>('push');
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);

  const finish = () => router.replace({ pathname: '/erfolg', params: { kind: 'paid' } });
  const toSms = () => (profile?.data?.phoneVerified ? finish() : setStep('sms'));

  useEffect(() => {
    track('alerts_setup_view');
    void setFlag('pushAsked', true);
    // Already allowed (e.g. a second purchase on the same phone): straight to the SMS step.
    void permission()
      .then((p) => {
        if (p === 'granted') toSms();
      })
      .catch(() => undefined);
    // Only on the first render: the profile may load later and must not skip a step by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allow = async () => {
    setBusy(true);
    const p = await requestPermission().catch(() => 'undetermined' as const);
    setBusy(false);
    if (p === 'granted') {
      track('push_allowed');
      toSms();
    } else if (p === 'denied') {
      track('push_denied');
      setDenied(true);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
      <StepProgress
        step={step === 'push' ? 1 : 2}
        total={2}
        label={t('alertsSetupStep', { step: step === 'push' ? 1 : 2 })}
      />
      {step === 'push' ? (
        <>
          <ShieldArt size={96} />
          <Title>{t('alertsSetupTitle')}</Title>
          <P>{t('alertsSetupPushText')}</P>
          <P muted>{t('pushWhat')}</P>
          {denied ? (
            <>
              <Banner tone="warn">{t('pushDeniedBanner')}</Banner>
              <Button label={t('alertsSetupContinue')} onPress={toSms} testID="setup-continue" />
            </>
          ) : (
            <>
              <Button
                label={t('pushAllow')}
                onPress={() => void allow()}
                busy={busy}
                testID="setup-allow-push"
              />
              <Button label={t('pushLater')} variant="secondary" onPress={toSms} />
            </>
          )}
        </>
      ) : (
        <>
          <Title>{t('alertsSetupSmsTitle')}</Title>
          <P>{t('alertsSetupSmsText')}</P>
          {/* Visible without scrolling: the number is optional (device test 2026-12-18). */}
          <Button
            label={t('alertsSetupSkip')}
            variant="secondary"
            onPress={() => {
              track('sms_skipped');
              finish();
            }}
            testID="setup-skip-sms"
          />
          <PhoneVerify
            consentLabel={t('phoneConsent')}
            onVerified={async () => {
              track('sms_linked');
              await profile?.reload();
              finish();
            }}
          />
        </>
      )}
    </Screen>
  );
}
