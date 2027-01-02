import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BeRightBack, useVehicleStatus } from '@/components/be-right-back';
import { Icon, LogoMark, Wordmark } from '@/components/icons';
import { MovePurchaseBanner } from '@/components/move-purchase-banner';
import { NoCodeCard } from '@/components/no-code';
import { NoPlanStart } from '@/components/no-plan';
import { useTrialOffer } from '@/components/trial';
import { PhotoHero } from '@/components/photo-hero';
import { PushOffBanner } from '@/components/push-warning';
import { PastDue } from '@/components/subscription';
import { Banner, Button, Card, Chip, scrollEndPadding } from '@/components/ui';
import { api } from '@/lib/api';
import { WelcomePrintCta } from '@/components/welcome-print-cta';
import { showWelcomePrintCta } from '@/lib/billing';
import { stickerTestHref } from '@/lib/car-setup';
import { useAlerts } from '@/lib/alerts-store';
import { HAS_FIREBASE } from '@/lib/config';
import { onDecalChange, stickerStatus } from '@/lib/decal';
import { t } from '@/lib/i18n';
import {
  longDate,
  type PortalVehicle,
  type Protection,
  type SubscriptionSummary,
} from '@/lib/portal';
import { isOpen } from '@/lib/open-alerts';
import { getFlag, getValue, setFlag, setValue } from '@/lib/prefs';
import { useOptionalProfile } from '@/lib/profile';
import { setupSteps, setupSummary, type SetupOrder } from '@/lib/setup';
import { startStatus, type SetupNext } from '@/lib/start-status';
import { shouldShowPaywall, syncReminders } from '@/lib/subscribe-reminders';
import { vehiclePhoto } from '@/lib/vehicle-photo';
import { space, type as typeScale, useTheme } from '@/theme/tokens';

// The unbranded car: shown when the owner has no photo of their own (and while nothing is loaded yet).
// eslint-disable-next-line @typescript-eslint/no-require-imports -- bundled photo (Metro asset id)
const heroCar = require('../../../assets/images/hero-car.jpg');

const HERO_HEIGHT = 440;
/** The photo part under the greeting: a tap on it opens the photo picker of the car. */
const PHOTO_SPACE = 190;
/** The shortest photo (iPhone SE and smaller) and the least photo space under the greeting. */
const MIN_HERO = 300;
const MIN_PHOTO_SPACE = 48;
/** Share of the window height: 440 pt from a window of 846 pt up, so large phones keep today's look. */
const HERO_SHARE = 0.52;

/**
 * Photo height and photo space for the window height (simulator screen test 2026-12-20, D7): on a
 * 360 × 640 dp phone the 440 pt photo took ~70 % of the screen and pushed the status card under the
 * tab bar. The photo shrinks with the window (never under MIN_HERO) and everything under it moves up
 * by as much, so the car's name keeps its place on the photo's fade.
 */
export function startHero(windowHeight: number): { hero: number; photoSpace: number } {
  const hero = Math.min(HERO_HEIGHT, Math.max(MIN_HERO, Math.round(windowHeight * HERO_SHARE)));
  return { hero, photoSpace: Math.max(MIN_PHOTO_SPACE, PHOTO_SPACE - (HERO_HEIGHT - hero)) };
}

/**
 * Start (redesign 2027, frame 4.1): a photo hero (the owner's own car photo from this phone, else the
 * bundled unbranded car), the car's name with its protection chip, ONE status card (an open alert ›
 * „Bin gleich zurück“ › the next set-up step › „Alles ruhig“, see `startStatus`) and two tiles
 * („Bin gleich zurück“, „Aufkleber testen“). Alerts are not listed here: they live in the Warnungen tab.
 */
export default function Home() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { hero, photoSpace: fullPhotoSpace } = startHero(useWindowDimensions().height);
  const { data, error, reload, open } = useAlerts();
  const profile = useOptionalProfile();
  const firstName = profile?.data?.profile?.firstName?.trim();
  // Never had a contract (design 2026-12-15 §A0): only then the paywall on start and the reminders.
  const newAccount = profile?.newAccount ?? false;
  const paywallAsked = useRef(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sub, setSub] = useState<SubscriptionSummary | null | undefined>(undefined);
  // The trial card needs the room: „Kostenlos testen“ stays above the tab bar on a 360 dp phone.
  const trial = useTrialOffer(newAccount && sub === null);
  const photoSpace = trial ? MIN_PHOTO_SPACE : fullPhotoSpace;
  const [protection, setProtection] = useState<Protection | null>(null);
  const [vehicles, setVehicles] = useState<PortalVehicle[] | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [hidden, setHidden] = useState(true);
  const [welcomeFree, setWelcomeFree] = useState(false);
  const [orders, setOrders] = useState<SetupOrder[]>([]);

  const load = useCallback(async () => {
    void reload();
    const s = await api<{ subscription: SubscriptionSummary | null }>('/v1/billing/subscription')
      .then((r) => r.subscription)
      .catch(() => undefined);
    setSub(s);
    if (s !== undefined) void syncReminders(Boolean(s));
    if (s) {
      const [p, v, o] = await Promise.all([
        api<Protection>('/v1/me/protection').catch(() => null),
        api<{ vehicles: PortalVehicle[] }>('/v1/vehicles').catch(() => ({ vehicles: [] })),
        api<{ includedAvailable?: boolean; orders?: SetupOrder[] }>('/v1/orders').catch(() => ({
          includedAvailable: false,
          orders: [],
        })),
      ]);
      setWelcomeFree(Boolean(o.includedAvailable));
      setOrders(o.orders ?? []);
      setProtection(p);
      setVehicles(v.vehicles);
      const car = v.vehicles[0];
      setPhoto(car ? vehiclePhoto(car.id) : null);
    }
    setHidden(await getFlag('setupDismissed'));
  }, [reload]);

  // On focus (back from the photo or print screen) and at once when a decal changes (Stage 4.3).
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => onDecalChange(() => void load()), [load]);

  // A new account without a plan sees the paywall again on an app start, at most once per 24 hours
  // (design 2026-12-15 §A3); it can always be closed with „Später“.
  useEffect(() => {
    if (sub !== null || !newAccount || paywallAsked.current) return;
    paywallAsked.current = true;
    void (async () => {
      const last = await getValue('paywallShownAt');
      if (!shouldShowPaywall(last ? new Date(last) : null, new Date())) return;
      await setValue('paywallShownAt', new Date().toISOString());
      router.push('/tarif');
    })();
  }, [sub, newAccount, router]);

  const steps =
    protection && vehicles
      ? setupSteps(protection, vehicles, orders, Boolean(sub?.trialEndsAt))
      : null;
  const summary = steps ? setupSummary(steps) : null;
  const first = vehicles?.[0] ?? null;
  const decal = first?.decal ?? null;
  const ending = sub?.cancelAtPeriodEnd && sub.currentPeriodEnd ? sub.currentPeriodEnd : null;
  const welcomeCta = showWelcomePrintCta({
    includedAvailable: welcomeFree,
    hasDecal: Boolean(decal),
  });
  // The card shows the step that matters most (design 2026-12-20): no car yet → „create the car“;
  // the free sticker still to order → that sticker step (it is the old free-sticker card); then the
  // next step. „Ausblenden“ only hides the channel step; the car and the sticker never hide.
  const stickerOpen = steps?.find((x) => x.key === 'decal' && !x.done) ?? null;
  const nextStep: SetupNext | null = !sub
    ? null
    : vehicles?.length === 0
      ? (summary?.next ?? null)
      : first && decal
        ? welcomeCta && stickerOpen
          ? stickerOpen
          : summary?.next && (summary.next.key !== 'channel' || !hidden)
            ? summary.next
            : null
        : null;
  // „Bin gleich zurück“ of the first car, loaded once here for the status card and the tile.
  const brb = useVehicleStatus(first && decal ? first.id : null);
  // Only a running status of a car with an active code counts; at zero the banner reloads it.
  // eslint-disable-next-line react-hooks/purity -- the end time is compared with the clock on purpose
  const now = Date.now();
  const brbUntil =
    decal && brb.enabled && brb.status && Date.parse(brb.status.expiresAt) > now
      ? brb.status.expiresAt
      : null;

  // The newest alert the owner has not answered yet (the card opens it; several: the Warnungen tab).
  const openAlerts = (data?.alerts ?? [])
    .filter(isOpen)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const card = startStatus({
    openAlertId: sub ? (openAlerts[0]?.id ?? null) : null,
    beRightBackUntil: sub ? brbUntil : null,
    next: nextStep,
  });
  // „Alles ruhig“ only when it is known to be true: the alerts, the vehicles and the set-up (from
  // `/v1/me/protection`) are loaded, the set-up is complete and the car has an active code (without
  // one the code card says what to do). While any of it is unknown, or the protection read failed,
  // no status card at all.
  const quietKnown =
    Boolean(data) &&
    vehicles !== null &&
    summary !== null &&
    summary.complete &&
    Boolean(first && decal);
  const showCard = Boolean(sub) && (card.kind !== 'quiet' || quietKnown);

  // The status chip: no active code beats everything, then a plan that ends, then the set-up steps.
  const status: { tone: 'ok' | 'warn' | 'urgent'; text: string } | null =
    first && summary
      ? !decal
        ? { tone: 'urgent', text: t('noCodeChip') }
        : ending
          ? { tone: 'warn', text: t('homeEnding', { date: longDate(ending) }) }
          : summary.complete
            ? { tone: 'ok', text: t('homeProtected') }
            : { tone: 'warn', text: t('homeStepsLeft', { count: summary.left }) }
      : null;

  // Only what is true (`stickerStatus`, the vehicle screens' rule too): a sticker is „active“ once it
  // has been tested; NFC only for our own chip stickers (serial). A change-over or an untested code
  // makes no claim.
  const sticker = decal ? stickerStatus(decal) : null;
  const stickerLine = sticker?.tested
    ? sticker.nfc
      ? t('startStickerActive')
      : t('startQrActive')
    : null;
  const carLine = first ? [first.plate, stickerLine].filter(Boolean).join(' · ') : '';
  const photoSource = photo ? { uri: photo } : heroCar;

  return (
    // The scroll view runs to the bottom edge; the inset is in its content (screen test D2). No
    // automatic insets on this scroll view (its photo starts under the status bar), so iOS needs it too.
    <SafeAreaView style={[s.flex, { backgroundColor: c.bg }]} edges={['left', 'right']}>
      <ScrollView
        contentContainerStyle={[
          s.body,
          {
            paddingTop: insets.top + space.sm,
            paddingBottom: scrollEndPadding(insets.bottom, { tabBar: true, autoInset: false }),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            progressViewOffset={insets.top}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        {/* Never an empty box: the owner's photo, else the bundled car (also with no car yet). */}
        <PhotoHero
          source={photoSource}
          height={hero + insets.top}
          focusY={0.75}
          imageTestID={photo ? 'car-photo' : 'hero-car'}
          // The owner's photo stays out of the image disk cache (it is deleted with „Abmelden“).
          cachePolicy={photo ? 'memory' : undefined}
          recyclingKey={photo ?? undefined}
          topScrim={insets.top + 140}
          dim={sub === null ? 0.45 : undefined}
          fit={photo ? 'contain' : 'cover'}
        />

        <View style={s.top}>
          <View
            style={s.brand}
            accessible
            accessibilityRole="header"
            accessibilityLabel={`ParkShield, ${t('homeTitle')}`}
          >
            <LogoMark size={30} />
            <Wordmark size={19} maxScale={1.3} />
          </View>
          <Pressable
            testID="home-bell"
            accessibilityRole="button"
            accessibilityLabel={
              open > 0 ? t('homeOpenAlertsLink', { count: open }) : t('tabAlerts')
            }
            onPress={() => router.navigate('/alerts')}
            style={({ pressed }) => [
              s.bell,
              { backgroundColor: c.glass, borderColor: c.glassBorder, opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <Icon name="bell" size={20} color={c.fg} />
            {/* The open alerts on the bell, live with the alerts store (owner request 2026-12-20). */}
            {open > 0 && (
              <View
                testID="home-bell-badge"
                style={[s.bellBadge, { backgroundColor: c.highlightYellow, borderColor: c.bg }]}
              >
                <Text maxFontSizeMultiplier={1.3} style={[s.bellBadgeText, { color: '#422006' }]}>
                  {open > 99 ? '99+' : String(open)}
                </Text>
              </View>
            )}
          </Pressable>
        </View>

        <Text
          accessibilityRole="header"
          style={[typeScale.label, { color: c.fg, marginTop: space.sm }]}
          testID="hello"
        >
          {firstName ? t('homeHello', { name: firstName }) : t('homeHelloNoName')}
        </Text>

        {/* The photo area: a tap opens the picker for the car's own photo. */}
        {first && sub ? (
          <Pressable
            testID="car"
            accessibilityRole="button"
            accessibilityLabel={t('carPhotoTitle')}
            accessibilityHint={t('carPhotoHint')}
            onPress={() =>
              router.push({
                pathname: '/fahrzeug/foto/[id]',
                params: { id: first.id, nickname: first.nickname },
              })
            }
            style={[s.photoSpace, { height: photoSpace }]}
          />
        ) : (
          <View style={[s.photoSpace, { height: photoSpace }]} />
        )}

        {sub && first && status && (
          <View testID="home-status" style={s.carBlock}>
            <Chip tone={status.tone} dot>
              {status.text}
            </Chip>
            <Text accessibilityRole="header" style={[typeScale.display, { color: c.fg }]}>
              {first.nickname}
            </Text>
            {carLine ? (
              <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
                {carLine}
              </Text>
            ) : null}
            {vehicles && vehicles.length > 1 && (
              <Text style={[typeScale.caption, { color: c.muted }]}>
                {t('homeMoreCars', { count: vehicles.length - 1 })}
              </Text>
            )}
          </View>
        )}

        {/* Pay first (E3): the purchase still waits to move to this account. */}
        <MovePurchaseBanner />

        {error && <Banner tone="err">{t('offline')}</Banner>}

        {sub?.status === 'past_due' && <PastDue sub={sub} />}
        {/* Alerts are push only: without it the first sign is the SMS after 30 minutes. No
            automatic permission prompt here (P6): the banner only asks on its button. */}
        {sub && <PushOffBanner pushReady={data?.pushReady} onChanged={reload} />}

        {sub === null && <NoPlanStart newAccount={newAccount} />}

        {sub && first && !decal && <NoCodeCard vehicle={first} onCreated={() => load()} />}

        {/* The one status card. */}
        {showCard && card.kind === 'alert' && (
          <Pressable
            testID="home-alerts-link"
            accessibilityRole="button"
            accessibilityLabel={t('homeOpenAlertsLink', { count: open })}
            onPress={() =>
              open > 1 || !card.target ? router.navigate('/alerts') : router.push(card.target)
            }
            style={({ pressed }) => [
              s.cardRow,
              s.alertCard,
              { backgroundColor: c.accent, opacity: pressed ? 0.9 : 1 },
            ]}
          >
            <View style={[s.cardIcon, { backgroundColor: 'rgba(66,32,6,0.12)' }]}>
              <Icon name="bell" size={22} color={c.accentFg} />
            </View>
            <Text style={[typeScale.body, s.flex, { color: c.accentFg, fontWeight: '700' }]}>
              {t('homeOpenAlertsLink', { count: open })}
            </Text>
            <Icon name="chevronRight" size={20} color={c.accentFg} />
          </Pressable>
        )}

        {showCard && card.kind === 'brb' && first && (
          <BeRightBack vehicleId={first.id} controller={brb} mode="banner" />
        )}

        {showCard && card.kind === 'setup' && nextStep && summary && (
          <Card testID="setup-strip" style={s.setup}>
            <View style={s.stripHead}>
              <Text style={[typeScale.caption, { color: c.highlight, flex: 1 }]}>
                {t('setupNext').toUpperCase()} ·{' '}
                {t('setupProgress', { done: summary.done, total: summary.total })}
              </Text>
              {nextStep.key === 'channel' && (
                <Pressable
                  accessibilityRole="button"
                  hitSlop={12}
                  style={s.hide}
                  onPress={() => {
                    setHidden(true);
                    void setFlag('setupDismissed', true);
                  }}
                >
                  <Text
                    style={[typeScale.caption, { color: c.muted, textDecorationLine: 'underline' }]}
                  >
                    {t('setupHide')}
                  </Text>
                </Pressable>
              )}
            </View>
            <Text style={[typeScale.body, { color: c.fg, fontWeight: '700' }]}>
              {nextStep.title}
            </Text>
            {nextStep.info && (
              <Text testID="setup-info" style={[typeScale.caption, { color: c.muted }]}>
                {nextStep.info}
              </Text>
            )}
            <Button
              label={nextStep.go}
              onPress={() => router.push(nextStep.href)}
              testID="setup-go"
            />
          </Card>
        )}

        {showCard && card.kind === 'quiet' && (
          <Card testID="home-quiet" style={[s.cardRow, s.quietCard]}>
            <View style={[s.cardIcon, { backgroundColor: 'rgba(96,165,250,0.14)' }]}>
              <LogoMark size={26} />
            </View>
            <View style={s.flex}>
              <Text style={[typeScale.body, { color: c.fg, fontWeight: '700' }]}>
                {t('startQuietTitle')}
              </Text>
              <Text style={[typeScale.caption, { color: c.muted }]}>{t('startQuietSub')}</Text>
            </View>
          </Card>
        )}

        {/* The trial's code is tested already, so no set-up step is left to offer the sticker that opened
            with the first payment. It stays until the sticker is ordered. */}
        {sub?.afterTrial && first && welcomeCta && !stickerOpen && (
          <WelcomePrintCta vehicleId={first.id} />
        )}

        {/* The two tiles. */}
        {sub && first && decal && (
          <View testID="home-tiles" style={s.tiles}>
            <BeRightBack vehicleId={first.id} controller={brb} mode="tile" />
            <Pressable
              testID="home-view"
              accessibilityRole="button"
              accessibilityLabel={t('startTileTest')}
              // Straight to the test (frame 3.5), not the vehicle page.
              onPress={() => router.push(stickerTestHref(first.id))}
              style={({ pressed }) => [
                s.tile,
                {
                  backgroundColor: c.glass,
                  borderColor: c.glassBorder,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={[s.cardIcon, { backgroundColor: 'rgba(96,165,250,0.14)' }]}>
                <Icon name="qr" size={20} color={c.highlight} />
              </View>
              <Text style={[typeScale.label, { color: c.fg, fontSize: 15 }]}>
                {t('startTileTest')}
              </Text>
            </Pressable>
          </View>
        )}

        {!HAS_FIREBASE && (
          <Text testID="dev-note" style={[typeScale.caption, s.center, { color: c.muted }]}>
            {t('footerDevNote', { text: t('pushNoFirebase') })}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  // Content sits over the photo, which is drawn absolutely at the top of the scrolling content.
  body: { paddingHorizontal: 22, gap: space.md },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    minHeight: 20,
    borderRadius: 10,
    borderWidth: 2,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeText: { fontSize: 11, fontWeight: '800' },
  photoSpace: { marginTop: -space.sm },
  carBlock: { gap: 6, alignItems: 'flex-start' },
  center: { textAlign: 'center' },
  centerCard: { gap: space.md, alignItems: 'center', padding: space.xl },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  alertCard: { borderRadius: 22, padding: 14, paddingHorizontal: 16, minHeight: 64 },
  quietCard: { paddingVertical: 14 },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setup: { gap: space.sm },
  hide: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  stripHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  tiles: { flexDirection: 'row', gap: space.md },
  tile: { flex: 1, minHeight: 96, gap: 10, padding: 14, borderRadius: 22, borderWidth: 1 },
});
