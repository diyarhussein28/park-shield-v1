import { PLAN_LIMIT_DEFAULTS } from '@parkshield/shared/plans';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { HowItWorks } from '@/components/how-it-works';
import { Icon } from '@/components/icons';
import { NoCodeCard } from '@/components/no-code';
import { PlansButton, useTrialOffer } from '@/components/trial';
import { WelcomePrintCta } from '@/components/welcome-print-cta';
import {
  Banner,
  Button,
  Card,
  Chip,
  EmptyState,
  P,
  scrollEndPadding,
  Section,
  useTheme,
} from '@/components/ui';
import { api, authHeaders } from '@/lib/api';
import { isLifetimePlan, showWelcomePrintCta } from '@/lib/billing';
import { newCarHref } from '@/lib/car-setup';
import { decalPreviewUrl, onDecalChange, stickerStatus } from '@/lib/decal';
import { t } from '@/lib/i18n';
import { errorText, type PortalVehicle, type SubscriptionSummary } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { useOptionalProfile } from '@/lib/profile';
import { vehiclePhoto } from '@/lib/vehicle-photo';
import { HEADING_FONT, space, type as typeScale } from '@/theme/tokens';

// The unbranded car, when the owner has no photo of their own on this phone.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- bundled photo (Metro asset id)
const heroCar = require('../../../assets/images/hero-car.jpg');

/** The card's status chip: only what is true (no code › blocked › tested › not tested yet). */
function cardStatus(v: PortalVehicle): { tone: 'ok' | 'warn' | 'urgent'; text: string } {
  const d = v.decal;
  if (!d) return { tone: 'urgent', text: t('noCodeChip') };
  if (d.status === 'revoked')
    return {
      tone: 'urgent',
      text: pt('vehicles.decalStatus', { status: pt('vehicles.status_revoked') }),
    };
  const { tested, nfc } = stickerStatus(d);
  if (!tested) return { tone: 'warn', text: t('vehicleCardUntested') };
  return { tone: 'ok', text: nfc ? t('startStickerActive') : t('startQrActive') };
}

/**
 * Fahrzeuge (redesign 2027, frame 5.1; web: /konto/fahrzeuge): the large title, one photo card per
 * vehicle (the owner's own photo from this phone, else the bundled car) with its status chip, its
 * sticker, name, plate and last test, opening the vehicle; „Kein aktiver Code“ with „Neuen Code
 * erstellen“; „Auto anlegen“ (the car set-up, frame 3.1) while the plan's vehicle limit allows (one
 * vehicle; no upgrade prompt); „Was passiert beim Scannen?“. Without a plan the notice leads to it.
 */
export default function Vehicles() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [vehicles, setVehicles] = useState<PortalVehicle[] | null>(null);
  const [photos, setPhotos] = useState<Record<string, string | null>>({});
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [lifetime, setLifetime] = useState(false);
  const [welcomeFree, setWelcomeFree] = useState(false);
  const [headers, setHeaders] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The plan's vehicle limit (the set-up says when the API's `limits.vehicles` is reached).
  const limit = PLAN_LIMIT_DEFAULTS.vehicles;
  const trial = useTrialOffer(useOptionalProfile()?.newAccount ?? false);

  const load = useCallback(async () => {
    try {
      const [v, s] = await Promise.all([
        api<{ vehicles: PortalVehicle[] }>('/v1/vehicles'),
        api<{ subscription: SubscriptionSummary | null }>('/v1/billing/subscription'),
      ]);
      setVehicles(v.vehicles);
      // The owner's photos stay on this phone (never uploaded); read once per load, not per render.
      setPhotos(Object.fromEntries(v.vehicles.map((x) => [x.id, vehiclePhoto(x.id)])));
      setSubscribed(Boolean(s.subscription));
      setLifetime(isLifetimePlan(s.subscription));
      if (s.subscription) {
        const o = await api<{ includedAvailable?: boolean }>('/v1/orders').catch(() => ({
          includedAvailable: false,
        }));
        setWelcomeFree(Boolean(o.includedAvailable));
      }
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    void authHeaders().then(setHeaders);
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  // A blocked, a new or a tested code shows at once (Stage 4.3).
  useEffect(() => onDecalChange(() => void load()), [load]);

  const printable = vehicles?.find((v) => v.decal && v.decal.status !== 'revoked') ?? null;
  return (
    // The scroll view runs to the bottom edge; the inset is in its content (screen test D2).
    <SafeAreaView style={[s.flex, { backgroundColor: c.bg }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          s.body,
          { paddingBottom: scrollEndPadding(insets.bottom, { tabBar: true }) },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Text accessibilityRole="header" style={[s.title, { color: c.fg }]}>
          {pt('vehicles.title')}
        </Text>
        {printable && showWelcomePrintCta({ includedAvailable: welcomeFree, hasDecal: true }) && (
          <WelcomePrintCta vehicleId={printable.id} lifetime={lifetime} />
        )}
        {vehicles?.map((v) => (
          <VehicleCard
            key={v.id}
            vehicle={v}
            photo={photos[v.id] ?? null}
            headers={headers}
            onPress={() => router.push({ pathname: '/fahrzeug/[id]', params: { id: v.id } })}
          />
        ))}
        {vehicles
          ?.filter((v) => !v.decal)
          .map((v) => (
            <NoCodeCard key={`no-code-${v.id}`} vehicle={v} onCreated={() => load()} />
          ))}

        {subscribed === false ? (
          <Section title={pt('vehicles.add')}>
            <Banner tone="info">{pt('vehicles.noSubscription')}</Banner>
            <PlansButton offer={trial} label={t('homeNoPlanCta')} note />
          </Section>
        ) : (
          subscribed && (
            <>
              {vehicles?.length === 0 && (
                <EmptyState
                  illustration="empty-vehicles"
                  title={t('emptyVehiclesTitle')}
                  text={t('emptyVehiclesText')}
                />
              )}
              {vehicles && vehicles.length >= limit ? (
                <Card>
                  <P muted>{t('vehicleLimitNote', { limit })}</P>
                </Card>
              ) : (
                <Section
                  title={pt('vehicles.add')}
                  intro={pt('portal.addIntro')}
                  style={
                    vehicles?.length === 0
                      ? { borderColor: c.highlight, borderWidth: 2 }
                      : undefined
                  }
                >
                  {/* The car set-up creates the car (frames 3.1–3.5), with the same request as before. */}
                  <Button
                    label={t('addCarCta')}
                    onPress={() => router.push(newCarHref)}
                    testID="vehicle-add"
                  />
                </Section>
              )}
            </>
          )
        )}
        {error && <Banner tone="warn">{error}</Banner>}
        <HowItWorks />
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * One vehicle (frame 5.1): the photo with the status chip, then its sticker (the real decal, loaded
 * with the session), the name, the plate line and the last test, and a chevron. One button.
 */
function VehicleCard({
  vehicle: v,
  photo,
  headers,
  onPress,
}: {
  vehicle: PortalVehicle;
  photo: string | null;
  headers: Record<string, string> | null;
  onPress: () => void;
}) {
  const c = useTheme();
  const status = cardStatus(v);
  const decal = v.decal && v.decal.status !== 'revoked' ? v.decal : null;
  return (
    <Pressable
      accessibilityRole="button"
      // The status is part of the label (VoiceOver reads it first, not only as a hint).
      accessibilityLabel={`${v.nickname}, ${status.text}, ${pt('vehicles.open')}`}
      onPress={onPress}
      style={({ pressed }) => [
        s.card,
        { backgroundColor: c.glass, borderColor: c.glassBorder, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <View style={s.photo}>
        {/* The owner's photo whole, never cut, over a blurred copy (owner test 2026-12-20). */}
        {photo && (
          <Image
            source={{ uri: photo }}
            cachePolicy="memory"
            recyclingKey={photo}
            contentFit="cover"
            blurRadius={30}
            style={StyleSheet.absoluteFill}
            accessible={false}
          />
        )}
        <Image
          testID={photo ? 'car-photo' : 'hero-car'}
          source={photo ? { uri: photo } : heroCar}
          // The owner's photo stays out of the image disk cache (it is deleted with „Abmelden“).
          cachePolicy={photo ? 'memory' : undefined}
          recyclingKey={photo ?? undefined}
          contentFit={photo ? 'contain' : 'cover'}
          contentPosition={photo ? 'center' : { left: '50%', top: '72%' }}
          style={StyleSheet.absoluteFill}
          accessible={false}
        />
        <View style={s.chipSpot}>
          <Chip tone={status.tone} dot>
            {status.text}
          </Chip>
        </View>
      </View>
      <View style={s.cardBody}>
        <View style={[s.thumb, { backgroundColor: c.paper, borderColor: c.glassBorder }]}>
          {decal && headers ? (
            <Image
              source={{ uri: decalPreviewUrl(v)!, headers }}
              contentFit="contain"
              style={s.thumbImage}
              accessible={false}
            />
          ) : (
            <Icon name="qr" size={26} color={c.borderStrong} />
          )}
        </View>
        <View style={s.text}>
          <Text style={[typeScale.heading, { color: c.fg, fontSize: 18 }]}>{v.nickname}</Text>
          <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
            {[v.plate, v.color, v.makeModel].filter(Boolean).join(' · ')}
          </Text>
          {decal && (
            <Text style={[typeScale.caption, { color: c.muted }]}>
              {decal.lastTestAt
                ? pt('decalTest.lastTest', { date: new Date(decal.lastTestAt) })
                : pt('decalTest.never')}
            </Text>
          )}
        </View>
        <Icon name="chevronRight" size={20} color={c.muted} />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: space.lg, gap: space.md },
  title: { fontFamily: HEADING_FONT, fontSize: 34, lineHeight: 41, paddingTop: space.sm },
  card: { borderWidth: 1, borderRadius: 22, overflow: 'hidden' },
  photo: { height: 200 },
  // Room to wrap at large text sizes, never past the photo's edge.
  chipSpot: { position: 'absolute', left: 12, right: 12, top: 12, alignItems: 'flex-start' },
  cardBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 14,
    paddingHorizontal: space.lg,
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: { width: 50, height: 50 },
  text: { flex: 1, gap: 2 },
});
