import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { lang, t } from '@/lib/i18n';
import { euro, type OrderSummary, type PrintOptions } from '@/lib/portal';
import { pt, type MessageKey } from '@/lib/portal-i18n';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';
import { Button } from './ui';

/**
 * The sticker step at the very top of the vehicle screen (owner decision 2026-11-29): while the free
 * first sticker is still open, one large card „Ihr erster Aufkleber ist kostenlos“ with the order
 * button, so an owner who left the app half-way finds the step at once. Once it is ordered, the same
 * place shows the order's status and a clear button to order a new (paid) sticker. Both open the
 * print screen with the order confirmation already open (`bestellen=1`).
 */
export function StickerOrderCard({
  vehicleId,
  options,
  lastOrder,
}: {
  vehicleId: string;
  options: PrintOptions;
  lastOrder: OrderSummary | null;
}) {
  const c = useTheme();
  const router = useRouter();
  const free = options.shipped.free;
  const open = () =>
    router.push({ pathname: '/fahrzeug/drucken/[id]', params: { id: vehicleId, bestellen: '1' } });

  if (free)
    return (
      <View
        testID="sticker-first"
        style={[s.box, { backgroundColor: c.infoBg, borderColor: c.primary }]}
      >
        <Text accessibilityRole="header" style={[typeScale.heading, { color: c.infoFg }]}>
          {t('stickerFirstTitle')}
        </Text>
        <Text style={[typeScale.body, { color: c.infoFg }]}>{t('stickerFirstText')}</Text>
        <Button label={t('stickerFirstButton')} onPress={open} testID="sticker-first-go" />
      </View>
    );

  return (
    <View
      testID="sticker-new"
      style={[s.box, { backgroundColor: c.surface, borderColor: c.border }]}
    >
      <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg }]}>
        {t('stickerNewTitle')}
      </Text>
      {lastOrder && (
        <Text testID="sticker-last-order" style={[typeScale.body, { color: c.fg }]}>
          {t('stickerLastOrder', {
            date: new Date(lastOrder.createdAt).toLocaleDateString(lang()),
            status: pt(`order.status_${lastOrder.status}` as MessageKey),
          })}
        </Text>
      )}
      <Text style={[typeScale.body, { color: c.muted }]}>{t('stickerNewText')}</Text>
      <Button
        label={t('stickerNewButton', { price: euro(options.shipped.priceCents, lang()) })}
        onPress={open}
        testID="sticker-new-go"
      />
    </View>
  );
}

const s = StyleSheet.create({
  box: { borderRadius: radius.lg, borderWidth: 2, padding: space.lg, gap: space.sm },
});
