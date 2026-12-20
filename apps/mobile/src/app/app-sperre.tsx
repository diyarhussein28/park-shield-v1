import { Stack, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon } from '@/components/icons';
import { Banner, Button, P, Screen, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { isComplimentary } from '@/lib/billing';
import { biometricInfo, biometricName, type BiometricInfo } from '@/lib/biometrics';
import { t } from '@/lib/i18n';
import { useLock } from '@/lib/lock';
import type { SubscriptionSummary } from '@/lib/portal';

/**
 * After sign-up or the first sign-in (§6): offer Face ID (iPhone; Touch ID on older ones) or what the
 * Android phone has (fingerprint, face, device code). „Nicht jetzt“ is always possible; it can be
 * switched on later under Konto.
 */
export default function LockOffer() {
  const router = useRouter();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { setEnabled } = useLock();
  const [info, setInfo] = useState<BiometricInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // Complimentary access (docs/complimentary-access.md): claimed at sign-in, so no paywall follows.
  const [free, setFree] = useState(false);

  useEffect(() => {
    void biometricInfo().then(setInfo);
    if (next === 'tarif')
      void api<{ subscription: SubscriptionSummary | null }>('/v1/billing/subscription')
        .then((r) => setFree(isComplimentary(r.subscription)))
        .catch(() => undefined);
  }, [next]);

  const go = () =>
    router.replace(
      (next === 'alerts'
        ? // Pay first (2026-12-20): after „Konto sichern“ the notification set-up follows (step 3).
          '/benachrichtigung-einrichten'
        : next !== 'tarif'
          ? '/'
          : free
            ? { pathname: '/erfolg', params: { kind: 'free' } }
            : // The paywall as the last sign-up step (its „Schritt 5 von 5“ bar, device test 2026-12-15).
              { pathname: '/tarif', params: { flow: 'signup' } }) as Href,
    );
  const method = biometricName(info?.kind ?? 'deviceCode');

  const enable = async () => {
    setBusy(true);
    setFailed(false);
    const ok = await setEnabled(true);
    setBusy(false);
    if (ok) go();
    else setFailed(true);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
      <View
        style={[
          s.icon,
          { backgroundColor: 'rgba(37,99,235,0.18)', borderColor: 'rgba(96,165,250,0.35)' },
        ]}
      >
        <Icon
          name={
            info?.kind === 'fingerprint' || info?.kind === 'touchId'
              ? 'fingerprint'
              : info?.kind === 'deviceCode'
                ? 'lock'
                : 'faceId'
          }
          size={74}
          color="#bfdbfe"
        />
      </View>
      <Title highlight={method}>{t('lockOfferHeadline', { method })}</Title>
      <P muted>{t('lockOfferBody')}</P>
      <P muted>{t('lockOfferFine')}</P>
      {/* In the sign-up the plan comes next (2026-11-29). */}
      {next === 'tarif' && !free && (
        <Banner testID="lock-next-hint">{t('nextHint', { text: t('signUpNext4') })}</Banner>
      )}
      {info && !info.available ? (
        <>
          <Banner tone="info">{t('lockUnavailable')}</Banner>
          <Button label={t('continue')} onPress={go} testID="lock-continue" />
        </>
      ) : (
        <>
          <Button
            label={t('lockOfferYes', { method })}
            onPress={() => void enable()}
            busy={busy}
            disabled={!info}
            testID="lock-yes"
          />
          {failed && <Banner tone="warn">{t('lockFailed')}</Banner>}
          <Button label={t('lockOfferNo')} variant="ghost" onPress={go} testID="lock-no" />
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  icon: {
    alignSelf: 'center',
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 20,
  },
});
