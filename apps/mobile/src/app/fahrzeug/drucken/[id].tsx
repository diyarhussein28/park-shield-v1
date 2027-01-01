import { Image } from 'expo-image';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SetupPhoto } from '@/components/car-setup';
import { IconTile } from '@/components/form';
import { NoCodeCard } from '@/components/no-code';
import { StickerSetupHead } from '@/components/sticker-order';
import { AddressForm } from '@/components/vehicle-forms';
import { Banner, Button, Card, Chip, Loading, P, Screen, Section, useTheme } from '@/components/ui';
import { api, authHeaders } from '@/lib/api';
import { isComplimentary } from '@/lib/billing';
import { stickerTestHref } from '@/lib/car-setup';
import { decalPreviewUrl, printDecalPdf, shareDecalFile, type DecalFile } from '@/lib/decal';
import { track } from '@/lib/funnel';
import { lang, t } from '@/lib/i18n';
import {
  appReturnUrl,
  errorText,
  euro,
  payInApp,
  shortEuro,
  type OrderSummary,
  type PortalVehicle,
  type PrintOptions,
  type SubscriptionSummary,
} from '@/lib/portal';
import { pt, type MessageKey } from '@/lib/portal-i18n';
import { space, type as typeScale } from '@/theme/tokens';

// The real sticker in front of its envelope (Gemini, Task 9), the canvas photo of frame 5.4.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- bundled photo (Metro asset id)
const envelope = require('../../../../assets/images/sticker-envelope.jpg');

type OrderResult = { id?: string; url: string; free: boolean };

/** The price of „Drucken und zusenden lassen“ as the owner sees it before confirming. */
function shipPriceText(o: PrintOptions): string {
  if (o.shipped.free) return o.shipped.welcomePrint ? t('printShipWelcome') : t('printShipFree');
  return t('printShipPrice', { price: euro(o.shipped.priceCents, lang()) });
}

/**
 * „Drucken & bestellen“ (redesign 2027, frame 5.4; the print options of 2026-11-21): one screen with
 * the price on each option before anything is confirmed. First „Drucken und zusenden lassen“ with the
 * sticker photo and „Empfohlen“ (free once as the welcome print, then 3 € incl. VAT, paid on Stripe's
 * page inside the app; owner decision 2026-11-29: the order comes first), then „Selbst drucken –
 * kostenlos“ (print, or the PDF 80 × 80 mm with cut marks, PNG, SVG to share or save; always free; this
 * is also where the vehicle page's „Drucken“ and „Teilen oder sichern“ moved). Opened with
 * `bestellen=1` (sticker card, success screen) the order confirmation is open at once. Below: this
 * vehicle's print orders and their status.
 */
export default function PrintScreen() {
  const router = useRouter();
  const { id, bestellen, setup } = useLocalSearchParams<{
    id: string;
    bestellen?: string;
    /** Step 2 of the car set-up (frame 3.3): its head above the same order, then on to the test. */
    setup?: string;
  }>();
  const inSetup = setup === '1';
  const [v, setV] = useState<PortalVehicle | null>(null);
  const [options, setOptions] = useState<PrintOptions | null>(null);
  // Complimentary access has no contract to withdraw from: no notice about the sticker's value.
  const [complimentary, setComplimentary] = useState(false);
  useEffect(() => {
    void api<{ subscription: SubscriptionSummary | null }>('/v1/billing/subscription')
      .then((r) => setComplimentary(isComplimentary(r.subscription)))
      .catch(() => undefined);
  }, []);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [vehicle, o, list] = await Promise.all([
        api<PortalVehicle>(`/v1/vehicles/${id}`),
        api<PrintOptions>(`/v1/vehicles/${id}/print-options`),
        api<{ orders: OrderSummary[] }>('/v1/orders').catch(() => ({ orders: [] })),
      ]);
      setV(vehicle);
      setOptions(o);
      setOrders(list.orders.filter((x) => x.vehicleId === id));
    } catch (err) {
      setError(errorText(err));
    }
  }, [id]);

  // Again on return from Stripe's page, so a paid order shows its new status.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!v || !options)
    return error ? (
      <Screen>
        <Banner tone="err">{error}</Banner>
      </Screen>
    ) : (
      <Loading />
    );

  return (
    <Screen>
      {inSetup ? (
        <>
          <Stack.Screen options={{ title: '' }} />
          <StickerSetupHead options={options} />
        </>
      ) : (
        <>
          <Stack.Screen options={{ title: t('printOrderTitle') }} />
          <P muted>{t('printIntro')}</P>
        </>
      )}
      {!v.decal ? (
        <>
          <NoCodeCard vehicle={v} onCreated={() => load()} />
          <P muted>{t('printNoCode')}</P>
        </>
      ) : (
        <>
          {options.shipped.trial ? (
            <Card>
              <View testID="print-trial">
                <PriceHead title={t('trialStickerTitle')} tone="info" />
              </View>
              <P>{t('trialStickerText')}</P>
            </Card>
          ) : (
            <Shipped
              vehicle={v}
              options={options}
              onOrdered={load}
              // The set-up opens the confirmation only for the free welcome print (owner decision
              // 2026-11-29); a paid sticker is the owner's own choice on this screen.
              startOpen={bestellen === '1' && (!inSetup || options.shipped.free)}
              complimentary={complimentary}
              setup={inSetup}
            />
          )}
          <SelfPrint vehicleId={v.id} />
        </>
      )}
      {/* Self-printed or ordered later: the set-up still goes on to the test (step 3). */}
      {inSetup && (
        <Button
          variant="ghost"
          label={t('setupSkipOrder')}
          onPress={() => router.replace(stickerTestHref(v.id, true))}
          testID="setup-skip-order"
        />
      )}
      {orders.length > 0 && (
        <Section title={t('printOrders')}>
          {orders.map((o) => (
            <View key={o.id}>
              <P>
                {pt('order.orderLine', {
                  nickname: o.nickname ?? v.nickname,
                  date: new Date(o.createdAt),
                  status: pt(`order.status_${o.status}` as MessageKey),
                })}
              </P>
              {o.trackingNumber && (
                <P muted>{pt('order.tracking', { number: o.trackingNumber })}</P>
              )}
            </View>
          ))}
        </Section>
      )}
    </Screen>
  );
}

function PriceHead({ title, price, tone }: { title: string; price?: string; tone: 'ok' | 'info' }) {
  const c = useTheme();
  return (
    <View style={s.head}>
      <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg, flexShrink: 1 }]}>
        {title}
      </Text>
      {price && <Chip tone={tone}>{price}</Chip>}
    </View>
  );
}

/** „Selbst drucken – kostenlos“: the files, free at any time, with the paper notice. */
function SelfPrint({ vehicleId }: { vehicleId: string }) {
  const [busy, setBusy] = useState<'print' | DecalFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (what: 'print' | DecalFile) => {
    setBusy(what);
    setError(null);
    try {
      await (what === 'print' ? printDecalPdf(vehicleId) : shareDecalFile(vehicleId, what));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  };
  // The PDF, then PNG and SVG side by side (canvas PDF · PNG · SVG): each opens the share sheet.
  const files: [DecalFile, string][] = [
    ['png', t('printPng')],
    ['svg', t('printSvg')],
  ];
  return (
    <Card>
      <View testID="print-self" style={s.selfHead}>
        <IconTile icon="printer" />
        <View style={s.flex}>
          <PriceHead title={t('printSelfTitle')} tone="ok" />
        </View>
      </View>
      <P muted>{t('printSelfText')}</P>
      <Banner tone="warn">{t('printPaper')}</Banner>
      <Button
        label={t('decalPrint')}
        onPress={() => void run('print')}
        busy={busy === 'print'}
        testID="self-print"
      />
      <Button
        label={t('printPdf')}
        variant="secondary"
        onPress={() => void run('pdf')}
        busy={busy === 'pdf'}
        testID="self-pdf"
      />
      <View style={s.files}>
        {files.map(([kind, label]) => (
          <View key={kind} style={s.file}>
            <Button
              label={label}
              variant="secondary"
              onPress={() => void run(kind)}
              busy={busy === kind}
              testID={`self-${kind}`}
            />
          </View>
        ))}
      </View>
      {error && <Banner tone="err">{error}</Banner>}
    </Card>
  );
}

// „3 €“ for whole euros: moved to lib/portal.ts (also used by the new-code screen).
export { shortEuro } from '@/lib/portal';

/**
 * „Drucken und zusenden lassen“ (B1): the price is on the card before anything is confirmed. One
 * confirmation step follows on the same screen: the preview with the vehicle label (printed on the
 * decal, the plate never; the design is the same for everyone since 2026-11-29), the postal address
 * (required, prefilled), the withdrawal notice, and „Jetzt drucken und zusenden“ (welcome print) or
 * „3 € bezahlen und zusenden“ (Stripe's page inside the app, never an in-app purchase). Only that
 * confirmation places the order.
 */
function Shipped({
  vehicle,
  options,
  onOrdered,
  startOpen,
  complimentary,
  setup,
}: {
  vehicle: PortalVehicle;
  options: PrintOptions;
  onOrdered: () => Promise<void>;
  startOpen: boolean;
  /** Complimentary access: no contract to withdraw from, so no notice about the sticker's value. */
  complimentary: boolean;
  /** Step 2 of the car set-up: the confirmation screen goes on to the test. */
  setup: boolean;
}) {
  const c = useTheme();
  const router = useRouter();
  const [step, setStep] = useState<'choose' | 'confirm'>(startOpen ? 'confirm' : 'choose');
  const [result, setResult] = useState<'done' | 'canceled' | null>(null);
  const [headers, setHeaders] = useState<Record<string, string> | null>(null);
  const free = options.shipped.free;
  const price = shortEuro(options.shipped.priceCents, lang());
  const p = options.personalization;
  const label = p?.label ?? vehicle.nickname;
  const labelValid = p?.labelValid ?? true;
  // The generic QR + NFC sticker from our stock: no name, no design, a new code (2026-11-27).
  const stock = options.shipped.stock === true;
  const preview = decalPreviewUrl(vehicle);

  useEffect(() => {
    void authHeaders().then(setHeaders);
  }, []);

  return (
    <Card style={!setup && s.photoCard}>
      {/* The sticker photo (frame 5.4); the set-up's head above already shows it. */}
      {!setup && (
        <SetupPhoto source={envelope} height={170} focusY={0.6} style={s.flatPhoto}>
          <View style={s.chipSpot}>
            <View style={[s.recommended, { backgroundColor: c.accent }]}>
              <Text style={[typeScale.caption, { color: c.accentFg, fontWeight: '800' }]}>
                {t('printRecommended')}
              </Text>
            </View>
          </View>
        </SetupPhoto>
      )}
      <View style={[s.shipBody, setup && s.shipBodyFlat]}>
        <View testID="print-ship">
          <PriceHead
            title={t('printShipTitle')}
            price={shipPriceText(options)}
            tone={free ? 'ok' : 'info'}
          />
        </View>
        {result === 'done' && <Banner tone="ok">{t('printShipDone')}</Banner>}
        {result === 'canceled' && <Banner tone="info">{t('payCanceled')}</Banner>}
        {step === 'choose' ? (
          <>
            <P>{t(stock ? 'printShipText' : 'printShipTextOwn')}</P>
            <Button
              label={t('printShipStart')}
              onPress={() => {
                setResult(null);
                setStep('confirm');
              }}
              testID="ship-start"
            />
          </>
        ) : (
          <View style={s.confirm} testID="ship-confirm">
            <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg }]}>
              {t('printConfirmTitle')}
            </Text>
            <P muted>{stock ? t('printConfirmIntro') : t('printConfirmIntroOwn')}</P>
            {stock &&
              (options.shipped.sameCode ? (
                <View testID="ship-same-code">
                  <Banner tone="info">{t('printConfirmSameCode')}</Banner>
                </View>
              ) : (
                <View testID="ship-new-code">
                  <Banner tone="info">{t('printConfirmNewCode')}</Banner>
                </View>
              ))}
            {!stock && preview && headers && (
              <View style={[s.preview, { borderColor: c.border }]}>
                <Image
                  testID="ship-preview"
                  source={{ uri: preview, headers }}
                  contentFit="contain"
                  style={s.previewImage}
                  accessible={false}
                />
              </View>
            )}
            {!stock && <P>{t('printConfirmLabel', { label })}</P>}
            {!labelValid && (
              <>
                <Banner tone="err">{t('printLabelInvalid', { label })}</Banner>
                <Button
                  variant="secondary"
                  label={t('printEditName')}
                  onPress={() =>
                    router.push({ pathname: '/fahrzeug/[id]', params: { id: vehicle.id } })
                  }
                  testID="ship-edit-name"
                />
              </>
            )}
            <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg }]}>
              {t('printAddressTitle')}
            </Text>
            {/* TODO [LEGAL REVIEW] LEGAL_REVIEW.md §16: the sticker's value on a withdrawal. */}
            {!complimentary && (
              <View testID="ship-notice">
                <Banner tone="info">{t('printPersonalNotice')}</Banner>
              </View>
            )}
            <AddressForm
              intro={t(stock ? 'printShipText' : 'printShipTextOwn')}
              initial={options.addressPrefill ?? null}
              disabled={!labelValid}
              submitLabel={free ? t('printConfirmFree') : t('printConfirmPaid', { price })}
              onSubmit={async (address) => {
                setResult(null);
                const order = await api<OrderResult>(`/v1/vehicles/${vehicle.id}/order-print`, {
                  body: { address, personalizationConfirmed: true, appReturn: appReturnUrl() },
                });
                let done = order.free;
                if (!order.free) {
                  // The order exists unpaid; Stripe's page with the price opens inside the app.
                  const pay = await payInApp(async () => order);
                  done = pay.result === 'success';
                  if (!done) setResult('canceled');
                }
                setStep('choose');
                await onOrdered();
                // Owner request 2026-11-29: a real confirmation screen, not only a banner.
                if (done) {
                  track('sticker_order_done');
                  setResult('done');
                  router.push({
                    pathname: '/fahrzeug/bestellt',
                    params: {
                      orderId: order.id ?? '',
                      name: address.name,
                      line1: address.line1,
                      line2: address.line2 ?? '',
                      postalCode: address.postalCode,
                      city: address.city,
                      paidCents: String(order.free ? 0 : options.shipped.priceCents),
                      vehicleId: vehicle.id,
                      ...(setup ? { setup: '1' } : {}),
                    },
                  });
                }
              }}
            />
            <Button variant="ghost" label={t('back')} onPress={() => setStep('choose')} />
          </View>
        )}
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  confirm: { gap: 12 },
  preview: {
    alignSelf: 'center',
    width: 180,
    height: 180,
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
  },
  previewImage: { width: '100%', height: '100%' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  selfHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  // Side by side on a phone; below each other at 320 pt or with large text.
  files: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  file: { flexGrow: 1, flexBasis: 96 },
  photoCard: { padding: 0, gap: 0, overflow: 'hidden' },
  flatPhoto: { borderRadius: 0, borderWidth: 0 },
  shipBody: { padding: space.lg, gap: space.sm },
  shipBodyFlat: { padding: 0 },
  // Room to wrap on the photo with large text, never past its edge.
  chipSpot: { position: 'absolute', left: 12, right: 12, top: 12, alignItems: 'flex-start' },
  recommended: {
    minHeight: 30,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 15,
  },
});
