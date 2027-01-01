import { ADDON_PRICES_CENTS } from '@parkshield/shared/plans';
import { Image } from 'expo-image';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { WindscreenArt } from '@/components/art';
import { BeRightBack, useVehicleStatus } from '@/components/be-right-back';
import { NewCarScreen } from '@/components/car-setup';
import { Choice, GlassList, ListRow, ListSwitchRow } from '@/components/form';
import { Collapsible } from '@/components/list';
import { LockCodeSheet } from '@/components/lock-code';
import { NewCodeActions, useNewCodeOptions } from '@/components/new-code';
import { NoCodeCard } from '@/components/no-code';
import { quoted } from '@/components/open-alert-card';
import { StickerOrderCard } from '@/components/sticker-order';
import { StickerTestScreen } from '@/components/sticker-test';
import { VehicleForm } from '@/components/vehicle-forms';
import { Banner, Button, Card, Chip, Loading, P, Screen, Section } from '@/components/ui';
import { api, authHeaders } from '@/lib/api';
import { NEW_CAR_ID, stickerTestHref } from '@/lib/car-setup';
import { decalPreviewUrl, onDecalChange, stickerStatus } from '@/lib/decal';
import { useDemo } from '@/lib/demo-mode';
import { lang, t } from '@/lib/i18n';
import {
  errorText,
  type OrderSummary,
  type PortalVehicle,
  type PrintOptions,
  type VehicleMode,
  type VehicleModeKind,
  type VehicleProtection,
} from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { space, type as typeScale, useTheme } from '@/theme/tokens';

/**
 * The vehicle route: `/fahrzeug/neu` is step 1 of the car set-up (frame 3.1; `claim=1` from a
 * partner-decal claim), `?test=1` opens the sticker test directly (frame 3.5; with `setup=1` it is
 * step 3 of the set-up), everything else is the vehicle page.
 */
export default function VehicleRoute() {
  const { id, test, setup, claim } = useLocalSearchParams<{
    id: string;
    test?: string;
    setup?: string;
    claim?: string;
  }>();
  if (id === NEW_CAR_ID) return <NewCarScreen forClaim={claim === '1'} />;
  if (test === '1') return <StickerTestScreen vehicleId={id} setup={setup === '1'} />;
  return <VehicleDetail />;
}

/**
 * One vehicle (redesign 2027, frame 5.2): the sticker with its QR and NFC status, then one list of
 * actions — „Aufkleber testen“ (the test screen, frame 3.5), „Drucken & bestellen“ (frame 5.4), „Bin
 * gleich zurück“, „Foto ändern“, the Protected Mode switch and „Code sperren“ (the sheet of frame 5.3:
 * no new code is created). Below the list: a new code, the temporary mode, the vehicle's details and
 * deleting it. The free first sticker stays the first thing on the screen (owner decision
 * 2026-11-29). In the read-only demo (frame 7.2) only the sticker, a tip and the three rows of the
 * frame show; printing and locking say „In der Demo nicht möglich“.
 */
function VehicleDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const demo = useDemo().active;
  const [v, setV] = useState<PortalVehicle | null>(null);
  const [options, setOptions] = useState<PrintOptions | null>(null);
  const [lastOrder, setLastOrder] = useState<OrderSummary | null>(null);
  const [created, setCreated] = useState(false);
  const [revoked, setRevoked] = useState(false);
  const [mode, setMode] = useState<VehicleMode | null>(null);
  const [protection, setProtection] = useState<VehicleProtection | null>(null);
  const [headers, setHeaders] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  // „Code sperren?“: a new key per opening, so the sheet starts with the first reason every time.
  const [lock, setLock] = useState<{ open: boolean; key: number }>({ open: false, key: 0 });
  // „Neuer Code“ (2026-11-24): reloaded whenever the vehicle's code changes.
  const newCode = useNewCodeOptions(id, v?.decal?.tokenId ?? 'none');
  // „Bin gleich zurück“ (owner spec 2026-11-26), only while the decal works: one status for the
  // running banner above the list and the row in it.
  const brb = useVehicleStatus(v?.decal ? id : null);

  const load = useCallback(async () => {
    try {
      const [vehicle, o, m, p, list] = await Promise.all([
        api<PortalVehicle>(`/v1/vehicles/${id}`),
        api<PrintOptions>(`/v1/vehicles/${id}/print-options`).catch(() => null),
        api<{ mode: VehicleMode | null }>(`/v1/vehicles/${id}/mode`).catch(() => ({ mode: null })),
        api<VehicleProtection>(`/v1/vehicles/${id}/protection`).catch(() => null),
        api<{ orders: OrderSummary[] }>('/v1/orders').catch(() => ({ orders: [] })),
      ]);
      setV(vehicle);
      setOptions(o);
      // The newest print order of this vehicle, for its status on the sticker card.
      setLastOrder(
        list.orders
          .filter((x) => x.vehicleId === id && x.status !== 'canceled')
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null,
      );
      setMode(m.mode);
      setProtection(p ?? { active: false, source: null, activeUntil: null });
    } catch (err) {
      setError(errorText(err));
    }
  }, [id]);

  useEffect(() => {
    void authHeaders().then(setHeaders);
  }, []);
  // Again when coming back from the print or test screen, and at once on any decal change (Stage 4.3).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => onDecalChange(() => void load()), [load]);

  if (!v || !headers)
    return error ? (
      <Screen>
        <Banner tone="err">{error}</Banner>
      </Screen>
    ) : (
      <Loading />
    );

  const decal = v.decal;
  const remove = () =>
    Alert.alert(pt('vehicles.delete'), pt('vehicles.deleteConfirm'), [
      { text: pt('common.cancel'), style: 'cancel' },
      {
        text: pt('vehicles.delete'),
        style: 'destructive',
        onPress: () =>
          void api(`/v1/vehicles/${v.id}`, { method: 'DELETE' })
            .then(() => router.back())
            .catch((err) => setError(errorText(err))),
      },
    ]);
  const onCreated = async (fresh: PortalVehicle | null) => {
    if (fresh) setV(fresh);
    else await load();
    setRevoked(false);
    setCreated(true);
  };
  // The 3 € of a printed sticker on the lock sheet (after the free welcome print; else the list price).
  const shipPriceCents =
    options && !options.shipped.free ? options.shipped.priceCents : ADDON_PRICES_CENTS.printShipped;
  const brbRow = !demo && decal && brb.enabled && !brb.status;

  return (
    <Screen>
      <Stack.Screen options={{ title: v.nickname }} />
      {/* The free first sticker first (owner decision 2026-11-29): a half-done set-up finds it at once. */}
      {!demo && decal && options?.shipped.free && (
        <StickerOrderCard vehicleId={v.id} options={options} lastOrder={lastOrder} />
      )}
      {revoked && !decal && <Banner tone="ok">{t('revokeDone')}</Banner>}
      {!decal && <NoCodeCard vehicle={v} onCreated={onCreated} />}
      {created && decal && <Banner tone="ok">{t('newCodeDone')}</Banner>}
      {decal && <StickerHero key={decal.tokenId} vehicle={v} headers={headers} />}
      {demo && <DemoTip />}
      {decal && !demo && <BeRightBack vehicleId={v.id} controller={brb} mode="banner" />}

      <GlassList testID="vehicle-actions">
        {decal && (
          <ListRow
            inList
            icon="qr"
            title={pt('decalTest.button')}
            text={demo ? t('vehicleTestRowDemo') : undefined}
            onPress={() => router.push(stickerTestHref(v.id))}
            testID="vehicle-test"
          />
        )}
        <ListRow
          inList
          icon="printer"
          title={t('printOrderTitle')}
          text={demo ? t('demoNotHere') : undefined}
          disabled={demo}
          onPress={() => router.push({ pathname: '/fahrzeug/drucken/[id]', params: { id: v.id } })}
          testID="vehicle-print"
        />
        {brbRow && <BeRightBack vehicleId={v.id} controller={brb} mode="row" />}
        {!demo && (
          <ListRow
            inList
            icon="camera"
            title={t('newCarPhoto')}
            onPress={() =>
              router.push({
                pathname: '/fahrzeug/foto/[id]',
                params: { id: v.id, nickname: v.nickname },
              })
            }
            testID="vehicle-photo"
          />
        )}
        {!demo && protection && <ProtectionRow vehicleId={v.id} initial={protection} />}
        {decal && (
          <ListRow
            inList
            icon="ban"
            iconTone="red"
            title={t('revokeRow')}
            text={demo ? t('demoNotHere') : undefined}
            disabled={demo}
            onPress={() => setLock((l) => ({ open: true, key: l.key + 1 }))}
            testID="revoke"
          />
        )}
      </GlassList>

      {!demo && (
        <>
          {decal && options && !options.shipped.free && !options.shipped.trial && (
            <StickerOrderCard vehicleId={v.id} options={options} lastOrder={lastOrder} />
          )}
          {decal && (
            <Section title={t('newCodeTitle')}>
              <NewCodeActions vehicle={v} options={newCode.options} onCreated={onCreated} />
            </Section>
          )}
          {decal && (
            <Card>
              <Collapsible title={t('decalGuideTitle')} testID="decal-guide">
                <WindscreenArt width={220} />
                {(['decalGuideStep1', 'decalGuideStep2', 'decalGuideStep3'] as const).map(
                  (k, i) => (
                    <P key={k}>
                      {i + 1}. {t(k)}
                    </P>
                  ),
                )}
              </Collapsible>
            </Card>
          )}
          <ModeCard vehicleId={v.id} initial={mode} />
          <Details vehicle={v} onSaved={setV} />
          <Section title={pt('vehicles.delete')} intro={pt('portal.deleteIntro')}>
            <Button label={pt('vehicles.delete')} variant="danger" onPress={remove} />
          </Section>
        </>
      )}
      {error && <Banner tone="err">{error}</Banner>}

      {decal && !demo && (
        <LockCodeSheet
          key={lock.key}
          visible={lock.open}
          vehicleId={v.id}
          shipPriceCents={shipPriceCents}
          cooldownDays={newCode.options?.cooldownDays ?? 10}
          onClose={() => setLock((l) => ({ ...l, open: false }))}
          onRevoked={(fresh) => {
            setLock((l) => ({ ...l, open: false }));
            setCreated(false);
            setRevoked(true);
            setV(fresh);
          }}
        />
      )}
    </Screen>
  );
}

/**
 * The sticker first (frame 5.2): the vehicle's own decal (its real QR code, loaded with the session),
 * the QR and NFC status chips and the serial number of our chip sticker, the plate line and the last
 * test. A change-over says the old code still works until the new sticker is tested.
 */
function StickerHero({
  vehicle,
  headers,
}: {
  vehicle: PortalVehicle;
  headers: Record<string, string>;
}) {
  const c = useTheme();
  const decal = vehicle.decal!;
  const { tested, nfc } = stickerStatus(decal);
  const line = [vehicle.plate, vehicle.color, vehicle.makeModel].filter(Boolean).join(' · ');
  return (
    <View style={s.hero} testID="vehicle-sticker">
      {decal.status !== 'revoked' && (
        <View style={[s.sticker, { backgroundColor: c.paper, borderColor: c.glassBorder }]}>
          <Image
            source={{ uri: decalPreviewUrl(vehicle)!, headers }}
            contentFit="contain"
            style={s.stickerImage}
            accessibilityLabel={pt('portal.qrAlt', { nickname: vehicle.nickname })}
          />
        </View>
      )}
      <View style={s.chips}>
        {decal.status === 'revoked' ? (
          <Chip tone="urgent">
            {pt('vehicles.decalStatus', { status: pt('vehicles.status_revoked') })}
          </Chip>
        ) : (
          <>
            <Chip testID="chip-qr" tone={tested ? 'ok' : 'warn'} dot={tested}>
              {tested ? t('vehicleQrActive') : t('vehicleQrUntested')}
            </Chip>
            {nfc && (
              <Chip testID="chip-nfc" tone={tested ? 'ok' : 'warn'} icon="nfc">
                {tested ? t('vehicleNfcActive') : t('vehicleNfcUntested')}
              </Chip>
            )}
          </>
        )}
        {decal.serial && (
          <View
            testID="sticker-card"
            accessible
            accessibilityLabel={t('stickerSerial', { serial: decal.serial })}
          >
            <Chip tone="neutral">{decal.serial}</Chip>
          </View>
        )}
      </View>
      {line ? (
        <Text style={[typeScale.label, s.center, { color: c.muted, fontWeight: '400' }]}>
          {line}
        </Text>
      ) : null}
      <Text style={[typeScale.caption, s.center, { color: c.muted }]}>
        {decal.lastTestAt
          ? pt('decalTest.lastTest', { date: new Date(decal.lastTestAt) })
          : pt('decalTest.never')}
      </Text>
      {decal.changeOver && (
        <View testID="change-over" style={s.stretch}>
          <Banner tone="info">
            {[
              `${t('changeOverTitle')}.`,
              t('changeOverText'),
              decal.changeOver.oldCodeUntil
                ? t('changeOverUntil', {
                    date: new Date(decal.changeOver.oldCodeUntil).toLocaleDateString(lang()),
                  })
                : t('changeOverPending'),
            ].join(' ')}
          </Banner>
        </View>
      )}
    </View>
  );
}

/** The demo's tip (frame 7.2): a light coach bubble that points at „Aufkleber testen“. */
function DemoTip() {
  const c = useTheme();
  const button = quoted(pt('decalTest.button'));
  // The row's own label, drawn in the coach blue inside the sentence.
  const [before, after] = t('demoVehicleTip', { button: '\u0000' }).split('\u0000');
  return (
    <View
      testID="demo-vehicle-tip"
      accessibilityRole="text"
      style={[s.tip, { backgroundColor: c.coachBg }]}
    >
      <Text style={[typeScale.body, { color: c.coachFg }]}>
        {before}
        <Text style={{ color: c.coachAccent, fontWeight: '700' }}>{button}</Text>
        {after}
      </Text>
    </View>
  );
}

/**
 * Abuse protection §4: Protected Mode per vehicle, as a switch in the list: what it does (the intro,
 * visible), then what is on now (and until when, or why: switched on automatically after blocks).
 */
function ProtectionRow({ vehicleId, initial }: { vehicleId: string; initial: VehicleProtection }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (active: boolean) => {
    setBusy(true);
    setError(null);
    try {
      setState(
        await api<VehicleProtection>(`/v1/vehicles/${vehicleId}/protection`, {
          method: 'PUT',
          body: { active },
        }),
      );
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const detail = state.active
    ? state.activeUntil
      ? pt(state.source === 'auto' ? 'protectedMode.activeAuto' : 'protectedMode.activeUntil', {
          until: new Date(state.activeUntil),
        })
      : pt('protectedMode.activeManual')
    : pt('protectedMode.off');
  return (
    <View>
      {/* What it does (visible, as on the old card), then what is on now. */}
      <ListSwitchRow
        icon="eyeOff"
        title={pt('protectedMode.title')}
        text={pt('protectedMode.intro')}
        detail={detail}
        value={state.active}
        onChange={(active) => void toggle(active)}
        disabled={busy}
        testID="protection-switch"
      />
      {error && (
        <View style={s.rowError}>
          <Banner tone="err">{error}</Banner>
        </View>
      )}
    </View>
  );
}

const MODES: VehicleModeKind[] = ['sensitive_spot', 'short_stop'];
const DURATIONS = [30, 60, 120, 240, 480, 720];

/** OW-17 / US-26: „Sensibler Ort“ (urgent only) or „Kurzer Halt“ (return time shown), up to 12 h. */
function ModeCard({ vehicleId, initial }: { vehicleId: string; initial: VehicleMode | null }) {
  const [active, setActive] = useState(initial);
  const [mode, setMode] = useState<VehicleModeKind>('short_stop');
  const [minutes, setMinutes] = useState(60);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const start = async () => {
    setBusy(true);
    setMessage(null);
    try {
      setActive(
        (
          await api<{ mode: VehicleMode | null }>(`/v1/vehicles/${vehicleId}/mode`, {
            body: { mode, minutes },
          })
        ).mode,
      );
    } catch (err) {
      setMessage({ tone: 'err', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };
  const end = async () => {
    setBusy(true);
    try {
      await api(`/v1/vehicles/${vehicleId}/mode`, { method: 'DELETE' });
      setActive(null);
      setMessage({ tone: 'ok', text: pt('modes.ended') });
    } catch (err) {
      setMessage({ tone: 'err', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={pt('modes.title')} intro={pt('modes.intro')}>
      {active ? (
        <>
          <Banner tone="info">
            {pt('modes.active', {
              mode: pt(`modes.${active.mode}`),
              until: new Date(active.endsAt),
            })}
          </Banner>
          <Button
            label={pt('modes.end')}
            variant="secondary"
            busy={busy}
            onPress={() => void end()}
          />
        </>
      ) : (
        <>
          <Choice
            options={MODES}
            value={mode}
            onChange={setMode}
            label={(m) => pt(`modes.${m}`)}
            hint={(m) => pt(`modes.${m}Hint`)}
          />
          <Choice
            legend={pt('modes.duration')}
            options={DURATIONS}
            value={minutes}
            onChange={setMinutes}
            label={(d) => pt('modes.minutes', { minutes: d, hours: d / 60 })}
          />
          <Button label={pt('modes.start')} busy={busy} onPress={() => void start()} />
        </>
      )}
      {message && <Banner tone={message.tone}>{message.text}</Banner>}
    </Section>
  );
}

function Details({
  vehicle,
  onSaved,
}: {
  vehicle: PortalVehicle;
  onSaved: (v: PortalVehicle) => void;
}) {
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Section title={pt('vehicles.details')}>
      {saved && <Banner tone="ok">{pt('vehicles.saved')}</Banner>}
      <VehicleForm
        initial={vehicle}
        submitLabel={pt('vehicles.save')}
        onSubmit={async (input) => {
          setError(null);
          try {
            onSaved(
              await api<PortalVehicle>(`/v1/vehicles/${vehicle.id}`, {
                method: 'PATCH',
                body: input,
              }),
            );
            setSaved(true);
          } catch (err) {
            setError(errorText(err));
          }
        }}
      />
      {error && <Banner tone="err">{error}</Banner>}
    </Section>
  );
}

const s = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.sm, paddingTop: space.sm },
  // Canvas `.decal` (196 pt, radius 20, a faint ring); the decal itself is the real sticker design.
  sticker: {
    width: 196,
    height: 196,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    padding: 6,
  },
  stickerImage: { width: '100%', height: '100%' },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.sm,
    marginTop: space.xs,
  },
  center: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
  tip: { borderRadius: 18, paddingVertical: space.md, paddingHorizontal: 14 },
  rowError: { paddingHorizontal: space.lg, paddingBottom: space.md },
});
