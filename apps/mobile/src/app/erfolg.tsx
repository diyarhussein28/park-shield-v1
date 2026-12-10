import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CarArt } from '@/components/art';
import { Celebration } from '@/components/celebration';
import { Banner, Button, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { t } from '@/lib/i18n';
import type { PrintOptions, SubscriptionSummary } from '@/lib/portal';
import { getFlag } from '@/lib/prefs';
import { permission } from '@/lib/push';

/**
 * The two success moments (§5.5, P8): after the payment („Willkommen bei ParkShield“ → add the car)
 * and after the first QR code („Ihr Auto ist geschützt“). The notification permission (our explanation
 * first, P6) is asked right after the payment (owner decision 2026-11-29) and, if still open, again
 * after the first QR code. While the free first sticker is open, the
 * button is „Ersten Aufkleber kostenlos bestellen“ and opens its order confirmation on top of the
 * vehicle screen (owner decision 2026-11-29); otherwise „Zum QR-Code“.
 */
export default function Success() {
  const router = useRouter();
  const { kind, vehicleId, nickname } = useLocalSearchParams<{
    kind?: string;
    vehicleId?: string;
    nickname?: string;
  }>();
  const paid = kind !== 'qr';
  const [freeSticker, setFreeSticker] = useState(false);
  // A Lifetime purchase is no subscription: „Ihr Abo läuft“ would be wrong (device test 2026-12-10).
  const [lifetime, setLifetime] = useState(false);

  useEffect(() => {
    if (kind !== 'paid') return;
    let on = true;
    void api<{ subscription?: SubscriptionSummary | null }>('/v1/billing/subscription')
      .then((r) => on && setLifetime(r.subscription?.interval === 'lifetime'))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, [kind]);

  useEffect(() => {
    if (paid || !vehicleId) return;
    void api<PrintOptions>(`/v1/vehicles/${vehicleId}/print-options`)
      .then((o) => setFreeSticker(o.shipped.free))
      .catch(() => undefined);
  }, [paid, vehicleId]);

  // Our explanation, then the system prompt; only once and only while iOS / Android can still ask.
  const askPush = async () => {
    const asked = await getFlag('pushAsked');
    const p = await permission().catch(() => 'granted' as const);
    if (!asked && p === 'undetermined') router.push('/push-erlauben');
  };

  const next = async () => {
    if (paid) {
      router.replace('/fahrzeuge');
      // Owner decision 2026-11-29: right after the payment, before anything else, the app asks for
      // notifications (alerts arrive by push only). Still asked after the first QR code if skipped.
      await askPush();
      return;
    }
    router.replace({ pathname: '/fahrzeug/[id]', params: { id: vehicleId ?? '' } });
    if (freeSticker)
      router.push({
        pathname: '/fahrzeug/drucken/[id]',
        params: { id: vehicleId ?? '', bestellen: '1' },
      });
    await askPush();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
      <View style={s.body}>
        <Celebration
          title={paid ? t('paySuccessTitle') : t('qrSuccessTitle')}
          text={
            kind === 'free'
              ? t('complimentarySuccessText')
              : paid
                ? t(lifetime ? 'paySuccessLifetimeText' : 'paySuccessText')
                : t('qrSuccessText', { nickname: nickname ?? '' })
          }
        />
        {/* Smaller than before (2026-11-29): with the next-step note the button must fit without scrolling. */}
        {!paid && <CarArt width={180} protectedBadge />}
        {/* What comes next (2026-11-29): the car after the payment, the sticker after the QR code. */}
        <Banner testID="success-next-hint">
          {t('nextHint', { text: paid ? t('signUpNext5') : t('qrSuccessNext') })}
        </Banner>
      </View>
      <Button
        label={paid ? t('addCarCta') : freeSticker ? t('qrSuccessCtaFree') : t('qrSuccessCta')}
        onPress={() => void next()}
        testID="success-next"
      />
    </Screen>
  );
}

const s = StyleSheet.create({ body: { flex: 1, justifyContent: 'center', gap: 16 } });
