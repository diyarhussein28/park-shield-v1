import { PLAN_LIMIT_DEFAULTS } from '@parkshield/shared/plans';
import { Image, type ImageSource } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { api, ApiError } from '@/lib/api';
import { CAR_SETUP_STEP, CAR_SETUP_STEPS, stickerStepHref } from '@/lib/car-setup';
import { t } from '@/lib/i18n';
import { errorText, type PortalVehicle } from '@/lib/portal';
import { getFlag } from '@/lib/prefs';
import { permission } from '@/lib/push';
import { pickPhoto, saveVehiclePhoto } from '@/lib/vehicle-photo';
import { space, type as typeScale, useTheme } from '@/theme/tokens';
import { Icon } from './icons';
import { StepProgress } from './list';
import { Banner, Loading, P, Screen, Title } from './ui';
import { VehicleForm, type VehicleInput } from './vehicle-forms';

// The unbranded car (Task 9) until the owner picks a photo of their own.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- bundled photo (Metro asset id)
const heroCar = require('../../assets/images/hero-car.jpg');

/** „1 von 3“ … „3 von 3“ of the car set-up (`lib/car-setup.ts`), the canvas' progress row. */
export function SetupProgress({ step }: { step: number }) {
  return (
    <StepProgress
      step={step}
      total={CAR_SETUP_STEPS}
      label={t('carSetupStep', { step, total: CAR_SETUP_STEPS })}
    />
  );
}

/**
 * A rounded photo box of the set-up frames (radius 24, hairline border), cropped around `focusY`.
 * Decorative: the screen's text carries the meaning. `own` is the owner's photo from this phone: memory
 * cache only, never a copy in the image disk cache.
 */
export function SetupPhoto({
  source,
  height,
  focusY = 0.5,
  imageTestID,
  own,
  style,
  children,
}: {
  source: ImageSource | number;
  height: number;
  focusY?: number;
  imageTestID?: string;
  own?: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const c = useTheme();
  return (
    <View style={[s.photo, { height, borderColor: c.photoRim }, style]}>
      <Image
        testID={imageTestID}
        source={source}
        contentFit="cover"
        contentPosition={{ left: '50%', top: `${Math.round(focusY * 100)}%` }}
        cachePolicy={own ? 'memory' : undefined}
        recyclingKey={own}
        style={StyleSheet.absoluteFill}
        accessible={false}
      />
      {children}
    </View>
  );
}

/** A dark chip on a photo (canvas `.chip` with a navy veil), readable on any photo. */
export function PhotoChip({ children, icon }: { children: string; icon?: 'camera' | 'lock' }) {
  const c = useTheme();
  return (
    <View style={[s.photoChip, { backgroundColor: c.photoVeil }]}>
      {icon ? <Icon name={icon} size={14} color={c.fg} /> : null}
      <Text style={[typeScale.caption, s.shrink, { color: c.fg, fontWeight: '700' }]}>
        {children}
      </Text>
    </View>
  );
}

/**
 * Step 1 of the car set-up (frame 3.1, `/fahrzeug/neu`): a photo of the car (the bundled car until the
 * owner picks one; it is kept on this phone with the new car and never sent), the name and the plate
 * (the same rules and request as before), „Weiter“. Then step 2, the sticker order, opens above the new
 * car's page, so „Zurück“ never leads back to this form. An owner who already has a car (a renewed or
 * resumed plan: the car outlives the plan) goes to Fahrzeuge instead, as before the set-up; every entry
 * to this screen is checked here. `forClaim` (from a partner-decal claim): back to the claim afterwards,
 * the partner's sticker needs no order of ours.
 */
export function NewCarScreen({ forClaim = false }: { forClaim?: boolean }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Once on open: at the plan's vehicle limit (the Fahrzeuge tab's own rule) there is nothing to create.
  useEffect(() => {
    let live = true;
    void api<{ vehicles: PortalVehicle[] }>('/v1/vehicles')
      .then((r) => {
        if (!live) return;
        if (r.vehicles.length >= PLAN_LIMIT_DEFAULTS.vehicles) router.replace('/fahrzeuge');
        else setReady(true);
      })
      // Unknown (offline): the form; creating says what is wrong.
      .catch(() => live && setReady(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening, not per router object
  }, []);

  const choosePhoto = async () => {
    setPhotoFailed(false);
    try {
      const uri = await pickPhoto();
      if (uri) setDraft(uri);
    } catch {
      setPhotoFailed(true);
    }
  };

  const create = async (input: VehicleInput) => {
    setError(null);
    try {
      const created = await api<PortalVehicle>('/v1/vehicles', { body: input });
      // The photo is optional: a failed copy never stops the set-up.
      if (draft) await saveVehiclePhoto(created.id, draft).catch(() => undefined);
      if (forClaim) {
        // The claim screen below lists the new car and sets up the partner's sticker on it.
        router.back();
      } else {
        router.replace({ pathname: '/fahrzeug/[id]', params: { id: created.id } });
        router.push(stickerStepHref(created.id));
      }
      // As after the first QR code before (P6): our explanation once, if iOS / Android can still ask.
      const asked = await getFlag('pushAsked');
      const p = await permission().catch(() => 'granted' as const);
      if (!asked && p === 'undetermined') router.push('/push-erlauben');
    } catch (err) {
      if (err instanceof ApiError && err.body?.error === 'vehicle_limit') {
        const limit = typeof err.body.limit === 'number' ? err.body.limit : undefined;
        setError(t('vehicleLimitNote', { limit: limit ?? PLAN_LIMIT_DEFAULTS.vehicles }));
      } else if (err instanceof ApiError && err.status === 400) {
        // Say what is wrong instead of „Etwas ist schiefgelaufen“ (QA 2026-11-20).
        setError(t('vehicleInvalid'));
      } else setError(errorText(err));
    }
  };

  if (!ready) return <Loading />;
  return (
    <Screen>
      <Stack.Screen options={{ title: '' }} />
      <SetupProgress step={CAR_SETUP_STEP.car} />
      <View style={s.head}>
        <Title highlight={t('newCarTitleHl')}>{t('newCarTitle')}</Title>
        <P muted>{t('newCarText')}</P>
      </View>
      <Pressable
        testID="new-car-photo"
        accessibilityRole="button"
        accessibilityLabel={t('newCarPhoto')}
        accessibilityHint={t('carPhotoNote')}
        onPress={() => void choosePhoto()}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
      >
        <SetupPhoto
          source={draft ? { uri: draft } : heroCar}
          height={210}
          focusY={0.7}
          imageTestID={draft ? 'car-photo' : 'hero-car'}
          own={draft ?? undefined}
        >
          <View style={s.photoAction}>
            <PhotoChip icon="camera">{t('newCarPhoto')}</PhotoChip>
          </View>
        </SetupPhoto>
      </Pressable>
      {photoFailed && <Banner tone="err">{t('carPhotoFailed')}</Banner>}
      <View style={s.form}>
        <VehicleForm
          short
          submitLabel={t('continue')}
          submitTestID="new-car-next"
          onSubmit={create}
        />
      </View>
      {error && <Banner tone="warn">{error}</Banner>}
    </Screen>
  );
}

const s = StyleSheet.create({
  head: { gap: 6, marginTop: space.sm },
  photo: { borderRadius: 24, overflow: 'hidden', borderWidth: 1 },
  photoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 30,
    paddingHorizontal: 12,
    paddingVertical: 4,
    // Navy veil (`photoVeil`, canvas rgba(15,23,42,.8)): ≥ 7:1 for the light text even over a white
    // photo (tokens.test).
    borderRadius: 15,
  },
  photoAction: { position: 'absolute', left: 12, right: 12, bottom: 12, alignItems: 'flex-end' },
  form: { marginTop: space.sm },
  shrink: { flexShrink: 1 },
});
