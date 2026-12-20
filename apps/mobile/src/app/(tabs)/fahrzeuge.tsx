import { PLAN_LIMIT_DEFAULTS } from '@parkshield/shared/plans';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HowItWorks } from '@/components/how-it-works';
import { Icon } from '@/components/icons';
import { NoCodeCard } from '@/components/no-code';
import { WelcomePrintCta } from '@/components/welcome-print-cta';
import { Banner, Button, Chip, EmptyState, P, Screen, Section, useTheme } from '@/components/ui';
import { api, authHeaders } from '@/lib/api';
import { showWelcomePrintCta } from '@/lib/billing';
import { newCarHref } from '@/lib/car-setup';
import { decalPreviewUrl, onDecalChange } from '@/lib/decal';
import { t } from '@/lib/i18n';
import { errorText, type PortalVehicle, type SubscriptionSummary } from '@/lib/portal';
import { pt, type MessageKey } from '@/lib/portal-i18n';
import { radius, space, type as typeScale } from '@/theme/tokens';

/**
 * Fahrzeuge (web: /konto/fahrzeuge): one card per vehicle with its QR code (or „Kein aktiver Code“
 * with „Neuen Code erstellen“), „Fahrzeug hinzufügen“ while the plan's vehicle limit allows (one
 * vehicle for now; no upgrade prompt), and „Was passiert beim Scannen?“. Without a plan the notice
 * leads to the plan. Adding a car opens the car set-up (redesign 2027, frame 3.1).
 */
export default function Vehicles() {
  const c = useTheme();
  const router = useRouter();
  const [vehicles, setVehicles] = useState<PortalVehicle[] | null>(null);
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [welcomeFree, setWelcomeFree] = useState(false);
  const [headers, setHeaders] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The plan's vehicle limit (the set-up says when the API's `limits.vehicles` is reached).
  const limit = PLAN_LIMIT_DEFAULTS.vehicles;

  const load = useCallback(async () => {
    try {
      const [v, s] = await Promise.all([
        api<{ vehicles: PortalVehicle[] }>('/v1/vehicles'),
        api<{ subscription: SubscriptionSummary | null }>('/v1/billing/subscription'),
      ]);
      setVehicles(v.vehicles);
      setSubscribed(Boolean(s.subscription));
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
  // A saved design, a blocked or a new code shows at once (Stage 4.3).
  useEffect(() => onDecalChange(() => void load()), [load]);

  const printable = vehicles?.find((v) => v.decal && v.decal.status !== 'revoked') ?? null;
  return (
    <Screen tabBar>
      {printable && showWelcomePrintCta({ includedAvailable: welcomeFree, hasDecal: true }) && (
        <WelcomePrintCta vehicleId={printable.id} />
      )}
      {vehicles?.map((v) => (
        <Pressable
          key={v.id}
          accessibilityRole="button"
          accessibilityLabel={`${v.nickname}, ${pt('vehicles.open')}`}
          onPress={() => router.push({ pathname: '/fahrzeug/[id]', params: { id: v.id } })}
          style={({ pressed }) => [
            s.card,
            { backgroundColor: c.surface, borderColor: c.border, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <View style={[s.thumb, { borderColor: c.border }]}>
            {v.decal && v.decal.status !== 'revoked' && headers ? (
              <Image
                source={{ uri: decalPreviewUrl(v)!, headers }}
                contentFit="contain"
                style={s.thumbImage}
                accessible={false}
              />
            ) : (
              <Icon name="qr" size={32} color={c.muted} />
            )}
          </View>
          <View style={s.text}>
            <Text style={[typeScale.heading, { color: c.fg }]}>{v.nickname}</Text>
            <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
              {[v.plate, v.color, v.makeModel].filter(Boolean).join(' · ')}
            </Text>
            {!v.decal && <Chip tone="urgent">{t('noCodeChip')}</Chip>}
            {v.decal && (
              <Chip tone={v.decal.status === 'assigned' ? 'ok' : 'info'}>
                {pt('vehicles.decalStatus', {
                  hint: v.decal.codeHint,
                  status: pt(`vehicles.status_${v.decal.status}` as MessageKey),
                })}
              </Chip>
            )}
            <Text style={[typeScale.label, { color: c.primary }]}>{pt('vehicles.open')} ›</Text>
          </View>
        </Pressable>
      ))}
      {vehicles
        ?.filter((v) => !v.decal)
        .map((v) => (
          <NoCodeCard key={`no-code-${v.id}`} vehicle={v} onCreated={() => load()} />
        ))}

      {subscribed === false ? (
        <Section title={pt('vehicles.add')}>
          <Banner tone="info">{pt('vehicles.noSubscription')}</Banner>
          <Button label={t('homeNoPlanCta')} onPress={() => router.push('/tarif')} />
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
              <P muted>{t('vehicleLimitNote', { limit })}</P>
            ) : (
              <Section
                title={pt('vehicles.add')}
                intro={pt('portal.addIntro')}
                style={
                  vehicles?.length === 0 ? { borderColor: c.primary, borderWidth: 2 } : undefined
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
    </Screen>
  );
}

const s = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.md,
  },
  thumb: {
    width: 84,
    height: 84,
    borderRadius: radius.md,
    borderWidth: 1,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: { width: 76, height: 76 },
  text: { flex: 1, gap: space.xs },
});
