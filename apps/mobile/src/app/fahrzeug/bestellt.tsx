import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { OrderConfirmation } from '@/components/order-confirmation';
import { Button, Screen } from '@/components/ui';
import { t } from '@/lib/i18n';

/**
 * The confirmation after a sticker order (owner request 2026-11-29): the free welcome print and the
 * paid 3 € print. Opened by the print screen with the order id and the address it was sent with;
 * „Fertig“ goes back to the print screen, which lists the order with its status.
 */
export default function OrderPlaced() {
  const router = useRouter();
  const p = useLocalSearchParams<{
    orderId: string;
    name: string;
    line1: string;
    line2?: string;
    postalCode: string;
    city: string;
    paidCents?: string;
  }>();
  const paid = Number(p.paidCents ?? 0);
  return (
    <Screen>
      <Stack.Screen options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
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
      <Button label={t('orderDoneButton')} onPress={() => router.back()} testID="order-done" />
    </Screen>
  );
}
