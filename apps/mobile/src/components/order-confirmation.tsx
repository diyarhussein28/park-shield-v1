import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/icons';
import { Card, P, Title } from '@/components/ui';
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

/** Canvas `.ic.g` (the green tile of frame 3.4) and the timeline's dots. */
const GREEN = { tile: 'rgba(74,222,128,0.14)', icon: '#86efac', done: '#22c55e' };
const DOT_IDLE = 'rgba(255,255,255,0.22)';
const LINE = 'rgba(255,255,255,0.14)';

/**
 * The order confirmation (owner request 2026-11-29): after „Jetzt bestellen“ (the free sticker) and
 * after a paid sticker or new code, a calm success moment instead of a one-line banner: the order
 * reference, the amount, the delivery address and the four steps with the current one marked.
 * Redesign 2027 (frame 3.4): the green truck tile, the headline, the address in one line and the steps
 * as a timeline. The headline stays „Bestellung eingegangen“: the sticker is not on its way yet.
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
  const address = [a.name, a.line1, a.line2, `${a.postalCode} ${a.city}`]
    .filter(Boolean)
    .join(', ');
  return (
    <View style={s.wrap} testID="order-confirmation">
      <View style={s.head} accessibilityLiveRegion="polite">
        <View style={[s.bigIcon, { backgroundColor: GREEN.tile }]} accessible={false}>
          <Icon name="truck" size={30} color={GREEN.icon} />
        </View>
        <Title highlight={t('orderDoneTitleHl')}>{t('orderDoneTitle')}</Title>
        <P muted>{order.newCode ? t('orderDoneTextNewCode') : t('orderDoneText')}</P>
        <Text
          style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}
          testID="order-address"
        >
          {t('orderTo', { address })}
        </Text>
      </View>
      <Card>
        <Row label={t('orderRef')} value={`#${orderRef(order.id)}`} testID="order-ref" />
        <Row
          label={t('orderPaid')}
          value={order.paidCents ? euro(order.paidCents, lang()) : t('orderFree')}
          testID="order-paid"
        />
      </Card>
      <Card>
        <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg }]}>
          {t('orderNextTitle')}
        </Text>
        <View style={s.timeline}>
          {steps.map((step, i) => {
            const last = i === steps.length - 1;
            return (
              <View key={step.key} style={s.step} testID={`order-step-${step.key}`}>
                <View style={s.dotCol}>
                  <View
                    style={[
                      s.dot,
                      { backgroundColor: c.bg },
                      step.state === 'done' && {
                        backgroundColor: GREEN.done,
                        borderColor: GREEN.done,
                      },
                      step.state === 'current' && {
                        borderColor: c.highlight,
                        shadowColor: c.highlight,
                        ...s.dotNow,
                      },
                      step.state === 'next' && { borderColor: DOT_IDLE },
                    ]}
                  >
                    {step.state === 'done' && <Icon name="check" size={14} color={c.bg} />}
                  </View>
                  {!last && <View style={[s.line, { backgroundColor: LINE }]} />}
                </View>
                <View style={[s.stepText, last && { paddingBottom: 0 }]}>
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
                    <Text style={[typeScale.caption, { color: c.highlight }]}>
                      {t('orderInProgress')}
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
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
  wrap: { gap: space.md },
  head: { gap: space.sm, marginTop: space.sm },
  bigIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  timeline: { marginTop: space.xs },
  step: { flexDirection: 'row', gap: 14 },
  dotCol: { width: 24, alignItems: 'center' },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotNow: { shadowOpacity: 0.45, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } },
  line: { width: 2, flexGrow: 1, minHeight: 22 },
  stepText: { flex: 1, gap: 2, paddingBottom: 18 },
});
