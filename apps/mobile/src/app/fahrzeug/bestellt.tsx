import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SetupProgress } from '@/components/car-setup';
import { Icon } from '@/components/icons';
import { OrderConfirmation } from '@/components/order-confirmation';
import { Banner, Button, Card, Screen } from '@/components/ui';
import { CAR_SETUP_STEP, stickerTestHref } from '@/lib/car-setup';
import { printDecalPdf } from '@/lib/decal';
import { t } from '@/lib/i18n';
import { errorText } from '@/lib/portal';
import { type as typeScale, useTheme } from '@/theme/tokens';

/**
 * The confirmation after a sticker order (owner request 2026-11-29): the free welcome print and the
 * paid 3 € print. Opened by the print screen with the order id and the address it was sent with;
 * „Fertig“ goes back to the print screen, which lists the order with its status. In the car set-up
 * (`setup`, frame 3.4) it is still step 2: until the sticker arrives the owner can print the QR code
 * at once, and „Weiter“ opens the test (step 3).
 */
export default function OrderPlaced() {
  const c = useTheme();
  const router = useRouter();
  const p = useLocalSearchParams<{
    orderId: string;
    name: string;
    line1: string;
    line2?: string;
    postalCode: string;
    city: string;
    paidCents?: string;
    vehicleId?: string;
    setup?: string;
  }>();
  const paid = Number(p.paidCents ?? 0);
  const setup = p.setup === '1' && Boolean(p.vehicleId);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const print = async () => {
    setPrinting(true);
    setError(null);
    try {
      await printDecalPdf(p.vehicleId!);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setPrinting(false);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
      {setup && <SetupProgress step={CAR_SETUP_STEP.sticker} />}
      <OrderConfirmation
        order={{
          id: p.orderId ?? '',
          address: {
            name: p.name ?? '',
            line1: p.line1 ?? '',
            line2: p.line2 || undefined,
            postalCode: p.postalCode ?? '',
            city: p.city ?? '',
            country: 'DE',
          },
          paidCents: paid > 0 ? paid : null,
        }}
      />
      {setup ? (
        <>
          <Card style={s.hint} testID="order-self-print">
            <View style={s.hintIcon} accessible={false}>
              <Icon name="printer" size={20} color={c.highlightYellow} />
            </View>
            <Text style={[typeScale.label, s.flex, { color: c.fg, fontWeight: '400' }]}>
              {t('orderSelfPrintHint')}
            </Text>
          </Card>
          {error && <Banner tone="err">{error}</Banner>}
          <Button
            variant="secondary"
            label={t('orderPrintPdf')}
            busy={printing}
            onPress={() => void print()}
            testID="order-print"
          />
          <Button
            label={t('continue')}
            onPress={() => router.replace(stickerTestHref(p.vehicleId!, true))}
            testID="order-next"
          />
        </>
      ) : (
        <Button label={t('orderDoneButton')} onPress={() => router.back()} testID="order-done" />
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  hintIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    // Canvas `.ic.y`: the yellow tile.
    backgroundColor: 'rgba(250,204,21,0.14)',
  },
});
