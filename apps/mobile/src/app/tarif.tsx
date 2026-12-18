import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable } from 'react-native';
import { Icon } from '@/components/icons';
import { StepProgress } from '@/components/list';
import { CheckoutForm } from '@/components/subscription';
import { Banner, Button, P, Screen, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { isComplimentary } from '@/lib/billing';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import type { SubscriptionSummary } from '@/lib/portal';
import { setValue } from '@/lib/prefs';
import { useOptionalProfile } from '@/lib/profile';
import { declineReminders, reminderChoice, startReminders } from '@/lib/subscribe-reminders';
import { useTheme } from '@/theme/tokens';
import { SIGNUP_STEPS } from './registrieren';
import { startDemo, useDemoEnabled } from '@/lib/demo-mode';

/**
 * The paywall (§5.4, P7), last step of the sign-up: one plan card like the website's with everything
 * it includes and both § 312j buttons („Zahlungspflichtig bestellen – 19,99 € / Jahr“, Lifetime) under
 * the immediate-start declaration (`CheckoutForm`). No plan choice, no upgrade. After the payment: the welcome moment, then
 * straight to „Auto anlegen“.
 */
export default function Plans() {
  const router = useRouter();
  const demoOn = useDemoEnabled();
  const c = useTheme();
  const newAccount = useOptionalProfile()?.newAccount ?? false;
  // The step bar belongs to the sign-up only (`/app-sperre` passes flow=signup), not to a paywall opened
  // later from Start or „Jetzt schützen“ (device test 2026-12-15).
  const signup = useLocalSearchParams<{ flow?: string }>().flow === 'signup';
  // Without a back arrow (sign-up, cold start) a ✕ in the header does what „Später“ does: the long
  // paywall needs no scrolling to leave it (device test 2026-12-15). Asked of this screen's own
  // navigator after mount and on every focus, not during render: the first render of a pushed paywall
  // can still see the old navigation state, and nothing renders the screen again afterwards, which
  // left the ✕ next to the back arrow.
  const navigation = useNavigation();
  const [canGoBack, setCanGoBack] = useState(true);
  useEffect(() => {
    const check = () => setCanGoBack(navigation.canGoBack());
    check();
    return navigation.addListener('focus', check);
  }, [navigation]);
  const closable = newAccount && !canGoBack;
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

  // Anonymous step count (2026-12-18).
  useEffect(() => track('paywall_view'), []);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // „Später“ (design 2026-12-15 §A1): the first time it asks once whether to remind; never again.
  const later = async () => {
    track('paywall_later');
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
      {/* Always rendered: options set once stay set when the element goes away, so a ✕ shown while
          the screen did not know its way back yet must be taken away again explicitly. */}
      <Stack.Screen
        options={{
          headerRight: !closable
            ? undefined
            : () => (
                <Pressable
                  testID="paywall-close"
                  accessibilityRole="button"
                  accessibilityLabel={t('paywallLater')}
                  hitSlop={12}
                  onPress={() => void later()}
                  style={{ padding: 6 }}
                >
                  <Icon name="close" size={26} color={c.fg} />
                </Pressable>
              ),
        }}
      />
      {newAccount && signup && (
        <StepProgress
          step={SIGNUP_STEPS}
          total={SIGNUP_STEPS}
          label={t('signUpStep', { step: SIGNUP_STEPS, total: SIGNUP_STEPS })}
          next={t('signUpNext5')}
        />
      )}
      <Title>{t('paywallTitle')}</Title>
      <P muted>{t('paywallIntro')}</P>
      {/* First try it: the real app, read-only, with the demo data (2026-12-18). */}
      {demoOn && (
        <Button
          label={t('demoTry')}
          variant="secondary"
          onPress={() => {
            startDemo();
            router.replace('/');
          }}
          testID="paywall-demo"
        />
      )}
      {/* After the payment: how to be alerted (push, then the optional SMS number), 2026-12-18. */}
      <CheckoutForm onPaid={() => router.replace('/benachrichtigung-einrichten')} />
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
