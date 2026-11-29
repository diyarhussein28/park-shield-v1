import { StyleSheet, Text, View } from 'react-native';
import { Celebration } from '@/components/celebration';
import { Icon } from '@/components/icons';
import { Card, P } from '@/components/ui';
import type { Address } from '@/components/vehicle-forms';
import { lang, t } from '@/lib/i18n';
import { euro } from '@/lib/portal';
import { space, type as typeScale, useTheme } from '@/theme/tokens';

/** What the confirmation shows: the order id from the API, the address it goes to, the amount paid. */
export interface PlacedOrder {
  id: string;
  address: Address;
  /** Paid orders (3 € print, 3 € new code); null or missing for the free welcome print. */
  paidCents?: number | null;
  /** The paid new code: the code is new as well, not only the sticker. */
  newCode?: boolean;
}

/** The short reference staff and customer can quote (the first 8 characters of the order id). */
export const orderRef = (id: string) => id.replace(/-/g, '').slice(0, 8).toUpperCase();

/**
 * The order confirmation (owner request 2026-11-29): after „Jetzt bestellen“ (the free sticker) and
 * after a paid sticker or new code, a calm success moment instead of a one-line banner: the order
 * reference, the amount, the delivery address and the four steps with the current one marked.
 */
export function OrderConfirmation({ order }: { order: PlacedOrder }) {
  const c = useTheme();
  const a = order.address;
  const steps = [
    { key: 'received', label: t('orderStepReceived'), state: 'done' as const },
    { key: 'print', label: t('orderStepPrint'), state: 'current' as const },
    { key: 'ship', label: t('orderStepShip'), state: 'next' as const },
    { key: 'stick', label: t('orderStepStick'), state: 'next' as const },
  ];
  return (
    <View style={s.wrap} testID="order-confirmation">
      <Celebration
        title={t('orderDoneTitle')}
        text={order.newCode ? t('orderDoneTextNewCode') : t('orderDoneText')}
      />
      <Card>
        <Row label={t('orderRef')} value={`#${orderRef(order.id)}`} testID="order-ref" />
        {order.paidCents ? (
          <Row label={t('orderPaid')} value={euro(order.paidCents, lang())} testID="order-paid" />
        ) : (
          <Row label={t('orderPaid')} value={t('orderFree')} testID="order-paid" />
        )}
        <View style={s.block}>
          <Text style={[typeScale.caption, { color: c.muted }]}>{t('orderAddress')}</Text>
          <Text style={[typeScale.body, { color: c.fg }]} testID="order-address">
            {[a.name, a.line1, a.line2, `${a.postalCode} ${a.city}`].filter(Boolean).join('\n')}
          </Text>
        </View>
      </Card>
      <Card>
        <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg }]}>
          {t('orderNextTitle')}
        </Text>
        {steps.map((step) => (
          <View key={step.key} style={s.step} testID={`order-step-${step.key}`}>
            <View
              style={[
                s.dot,
                step.state === 'done' && { backgroundColor: c.successBg, borderColor: c.successBg },
                step.state === 'current' && { borderColor: c.primary },
                step.state === 'next' && { borderColor: c.border },
              ]}
            >
              {step.state === 'done' ? (
                <Icon name="check" size={14} color={c.successFg} />
              ) : step.state === 'current' ? (
                <View style={[s.inner, { backgroundColor: c.primary }]} />
              ) : null}
            </View>
            <View style={s.stepText}>
              <Text
                style={[
                  typeScale.body,
                  { color: step.state === 'next' ? c.muted : c.fg },
                  step.state === 'current' && { fontWeight: '700' },
                ]}
              >
                {step.label}
              </Text>
              {step.state === 'current' && (
                <Text style={[typeScale.caption, { color: c.primary }]}>
                  {t('orderInProgress')}
                </Text>
              )}
            </View>
          </View>
        ))}
        <P muted>{t('orderWhereStatus')}</P>
      </Card>
    </View>
  );
}

function Row({ label, value, testID }: { label: string; value: string; testID: string }) {
  const c = useTheme();
  return (
    <View style={s.row}>
      <Text style={[typeScale.caption, { color: c.muted }]}>{label}</Text>
      <Text style={[typeScale.body, { color: c.fg, fontWeight: '700' }]} testID={testID}>
        {value}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: space.lg },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  block: { gap: space.xs },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  inner: { width: 10, height: 10, borderRadius: 5 },
  stepText: { flex: 1, gap: 2 },
});
