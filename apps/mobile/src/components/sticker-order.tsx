import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { CAR_SETUP_STEP } from '@/lib/car-setup';
import { lang, t } from '@/lib/i18n';
import { euro, type OrderSummary, type PrintOptions } from '@/lib/portal';
import { pt, type MessageKey } from '@/lib/portal-i18n';
import { space, type as typeScale, useTheme } from '@/theme/tokens';
import { SetupPhoto, SetupProgress } from './car-setup';
import { Button, Card, Chip, Title } from './ui';

// The real sticker in front of its envelope (Gemini, Task 9).
// eslint-disable-next-line @typescript-eslint/no-require-imports -- bundled photo (Metro asset id)
const envelope = require('../../assets/images/sticker-envelope.jpg');

/** The price on the photo, from the print options (never a fixed amount): „Kostenlos“ or the price incl. VAT. */
function priceText(options: PrintOptions): string {
  return options.shipped.free
    ? t('orderFree')
    : t('printShipPrice', { price: euro(options.shipped.priceCents, lang()) });
}

/** A solid yellow price pill on a photo (canvas `.chip.y`, opaque so it stays readable on any photo). */
function PriceChip({ children }: { children: string }) {
  const c = useTheme();
  return (
    <View style={[s.price, { backgroundColor: c.accent }]}>
      <Text style={[typeScale.caption, { color: c.accentFg, fontWeight: '800' }]}>{children}</Text>
    </View>
  );
}

/**
 * The head of step 2 of the car set-up (frame 3.3) above the print screen: „2 von 3“, the sticker in
 * front of its envelope with its price, the headline and what the sticker is. With the free welcome
 * print the real order confirmation is open below (address, notices, the approved button label);
 * otherwise the print screen's two options (print yourself, order for the price) as always.
 */
export function StickerSetupHead({ options }: { options: PrintOptions }) {
  const free = options.shipped.free;
  return (
    <View style={s.head} testID="sticker-setup-head">
      <SetupProgress step={CAR_SETUP_STEP.sticker} />
      <SetupPhoto source={envelope} height={226} focusY={0.58}>
        <View style={s.priceSpot}>
          {!options.shipped.trial && <PriceChip>{priceText(options)}</PriceChip>}
        </View>
      </SetupPhoto>
      {/* Without the free welcome print: the print screen's own title, both options below. */}
      {free ? (
        <Title highlight={t('setupStickerTitleHl')}>{t('setupStickerTitle')}</Title>
      ) : (
        <Title>{t('printTitle')}</Title>
      )}
      <View style={s.chips}>
        {/* Only our stock sticker has the chip; an on-demand print is QR only. */}
        {options.shipped.stock && !options.shipped.trial && (
          <Chip tone="info">{t('setupChipQrNfc')}</Chip>
        )}
        <Chip tone="neutral">{t('setupChipInside')}</Chip>
      </View>
    </View>
  );
}

/**
 * The sticker step at the very top of the vehicle screen (owner decision 2026-11-29): while the free
 * first sticker is still open, one large card „Ihr erster Aufkleber ist kostenlos“ with the order
 * button, so an owner who left the app half-way finds the step at once. Once it is ordered, the same
 * place shows the order's status and a clear button to order a new (paid) sticker. Both open the
 * print screen with the order confirmation already open (`bestellen=1`). Redesign 2027: a glass card
 * with the sticker photo and its price (frame 3.3).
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

  return (
    <Card testID={free ? 'sticker-first' : 'sticker-new'} style={s.card}>
      <SetupPhoto source={envelope} height={150} focusY={0.58} style={s.flatPhoto}>
        <View style={s.priceSpot}>
          <PriceChip>{priceText(options)}</PriceChip>
        </View>
      </SetupPhoto>
      <View style={s.body}>
        <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg }]}>
          {free ? t('stickerFirstTitle') : t('stickerNewTitle')}
        </Text>
        {!free && lastOrder && (
          <Text testID="sticker-last-order" style={[typeScale.body, { color: c.fg }]}>
            {t('stickerLastOrder', {
              date: new Date(lastOrder.createdAt).toLocaleDateString(lang()),
              status: pt(`order.status_${lastOrder.status}` as MessageKey),
            })}
          </Text>
        )}
        <Text style={[typeScale.body, { color: c.muted }]}>
          {free ? t('stickerFirstText') : t('stickerNewText')}
        </Text>
        {free ? (
          <Button label={t('stickerFirstButton')} onPress={open} testID="sticker-first-go" />
        ) : (
          <Button
            label={t('stickerNewButton', { price: euro(options.shipped.priceCents, lang()) })}
            onPress={open}
            testID="sticker-new-go"
          />
        )}
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  head: { gap: space.md },
  card: { padding: 0, overflow: 'hidden', gap: 0 },
  flatPhoto: { borderRadius: 0, borderWidth: 0 },
  body: { padding: space.lg, gap: space.sm },
  // Room to wrap on the photo with large text, never past its edge.
  priceSpot: { position: 'absolute', left: 12, right: 12, top: 12, alignItems: 'flex-start' },
  price: {
    minHeight: 30,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 15,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
