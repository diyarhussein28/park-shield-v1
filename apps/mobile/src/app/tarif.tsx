import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { StepProgress } from '@/components/list';
import { CheckoutForm } from '@/components/subscription';
import { Banner, Button, P, Screen, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { isComplimentary } from '@/lib/billing';
import { t } from '@/lib/i18n';
import type { SubscriptionSummary } from '@/lib/portal';
import { setValue } from '@/lib/prefs';
import { useOptionalProfile } from '@/lib/profile';
import { declineReminders, reminderChoice, startReminders } from '@/lib/subscribe-reminders';
import { SIGNUP_STEPS } from './registrieren';

/**
 * The paywall (§5.4, P7), last step of the sign-up: one plan card like the website's with everything
 * it includes and both § 312j buttons („Zahlungspflichtig bestellen – 19,99 € / Jahr“, Lifetime) under
 * the immediate-start declaration (`CheckoutForm`). No plan choice, no upgrade. After the payment: the welcome moment, then
 * straight to „Auto anlegen“.
 */
export default function Plans() {
  const router = useRouter();
  const newAccount = useOptionalProfile()?.newAccount ?? false;
  // Complimentary access (docs/complimentary-access.md): nothing to buy, straight on to the car.
  const [free, setFree] = useState(false);
  useEffect(() => {
    void api<{ subscription: SubscriptionSummary | null }>('/v1/billing/subscription')
      .then((r) => setFree(isComplimentary(r.subscription)))
      .catch(() => undefined);
  }, []);
  // The paywall on app start waits 24 hours from here (design 2026-12-15 §A3), also after the sign-up.
  useEffect(() => {
    if (newAccount) void setValue('paywallShownAt', new Date().toISOString());
  }, [newAccount]);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // „Später“ (design 2026-12-15 §A1): the first time it asks once whether to remind; never again.
  const later = async () => {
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
      {newAccount && (
        <StepProgress
          step={SIGNUP_STEPS}
          total={SIGNUP_STEPS}
          label={t('signUpStep', { step: SIGNUP_STEPS, total: SIGNUP_STEPS })}
          next={t('signUpNext5')}
        />
      )}
      <Title>{t('paywallTitle')}</Title>
      <P muted>{t('paywallIntro')}</P>
      <CheckoutForm
        onPaid={() => router.replace({ pathname: '/erfolg', params: { kind: 'paid' } })}
      />
      {newAccount && (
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
