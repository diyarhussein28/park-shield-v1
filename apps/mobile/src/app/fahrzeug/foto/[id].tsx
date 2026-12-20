import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PhotoChip } from '@/components/car-setup';
import { Icon } from '@/components/icons';
import { PhotoHero } from '@/components/photo-hero';
import { Banner, Button, P } from '@/components/ui';
import { t } from '@/lib/i18n';
import { pickPhoto, removeVehiclePhoto, saveVehiclePhoto, vehiclePhoto } from '@/lib/vehicle-photo';
import { space, type as typeScale, useTheme } from '@/theme/tokens';

// The unbranded car until the owner picks a photo of their own.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- bundled photo (Metro asset id)
const heroCar = require('../../../../assets/images/hero-car.jpg');

/**
 * „Foto Ihres Autos“ (Stage 4.2, redesign 2027 frame 3.2): the photo full screen behind a viewfinder,
 * and below it: pick a photo from the library or remove it. The photo stays on this device (document
 * directory) and is never sent to the API; the screen says so. The app has no camera access (no
 * permission in app.config.ts), so the frame's shutter is the library picker.
 */
export default function CarPhotoScreen() {
  const c = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { id, nickname = '' } = useLocalSearchParams<{ id: string; nickname?: string }>();
  // The saved photo, and a newly picked one that is only a preview until „Speichern“ (owner test
  // 2026-12-20: picking used to save at once, so ✕ seemed to save). ✕ discards the preview.
  const [saved, setSaved] = useState<string | null>(() => vehiclePhoto(id));
  const [pending, setPending] = useState<string | null>(null);
  const uri = pending ?? saved;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const pick = async () => {
    setBusy(true);
    setError(false);
    try {
      const next = await pickPhoto();
      if (next) setPending(next);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!pending) return;
    setBusy(true);
    setError(false);
    try {
      setSaved(await saveVehiclePhoto(id, pending));
      setPending(null);
      router.back();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[s.flex, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      {/* The owner's photo stays out of the image disk cache (it is deleted with „Abmelden“). */}
      <PhotoHero
        source={uri ? { uri } : heroCar}
        // The owner's photo whole above the panel (owner test 2026-12-20: it came out cropped).
        height={uri ? Math.round(height * 0.62) : height}
        fit={uri ? 'contain' : 'cover'}
        focusY={0.6}
        imageTestID={uri ? 'car-photo' : 'hero-car'}
        cachePolicy={uri ? 'memory' : undefined}
        recyclingKey={uri ?? undefined}
        topScrim={insets.top + 110}
      />
      {!uri && (
        <View
          style={[s.viewfinder, { top: insets.top + 110, height: height * 0.4 }]}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View style={[s.corner, s.tl, { borderColor: c.viewfinder }]} />
          <View style={[s.corner, s.tr, { borderColor: c.viewfinder }]} />
          <View style={[s.corner, s.bl, { borderColor: c.viewfinder }]} />
          <View style={[s.corner, s.br, { borderColor: c.viewfinder }]} />
        </View>
      )}

      <View style={[s.top, { paddingTop: insets.top + space.sm }]}>
        <Pressable
          testID="photo-close"
          accessibilityRole="button"
          accessibilityLabel={t('close')}
          onPress={() => router.back()}
          style={({ pressed }) => [
            s.iconBtn,
            { backgroundColor: c.glass, borderColor: c.glassBorder, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Icon name="close" size={20} color={c.fg} />
        </Pressable>
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={[typeScale.heading, s.title, { color: c.fg }]}
        >
          {t('carPhotoTitle')}
        </Text>
        <View style={s.iconSpace} />
      </View>

      <ScrollView
        style={s.flex}
        contentContainerStyle={s.scroll}
        // The photo is the screen's picture; the panel below holds everything to read and tap.
        showsVerticalScrollIndicator={false}
      >
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel={uri ? t('carPhotoAlt', { nickname }) : t('carPhotoTitle')}
          style={s.photoSpace}
        />
        <View style={[s.panel, { backgroundColor: c.bg, paddingBottom: insets.bottom + space.lg }]}>
          <View style={s.center}>
            <PhotoChip icon="lock">{t('carPhotoLocal')}</PhotoChip>
          </View>
          <P muted>{t('carPhotoNote')}</P>
          {pending && (
            <Button
              label={t('savePhoto')}
              busy={busy}
              onPress={() => void save()}
              testID="photo-save"
            />
          )}
          <Button
            label={uri ? t('carPhotoChange') : t('carPhotoPick')}
            variant={pending ? 'secondary' : 'primary'}
            busy={busy && !pending}
            disabled={busy}
            onPress={() => void pick()}
            testID="photo-pick"
          />
          {saved && !pending && (
            <Button
              label={t('carPhotoRemove')}
              variant="ghost"
              onPress={() => {
                removeVehiclePhoto(id);
                setSaved(null);
              }}
              testID="photo-remove"
            />
          )}
          {error && <Banner tone="err">{t('carPhotoFailed')}</Banner>}
        </View>
      </ScrollView>
    </View>
  );
}

const CORNER = { position: 'absolute', width: 44, height: 44 } as const;

const s = StyleSheet.create({
  flex: { flex: 1 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: 22,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSpace: { width: 44 },
  title: { flex: 1, textAlign: 'center' },
  viewfinder: { position: 'absolute', left: 22, right: 22 },
  corner: CORNER,
  tl: { left: 18, top: 18, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 14 },
  tr: { right: 18, top: 18, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 14 },
  bl: {
    left: 18,
    bottom: 18,
    borderLeftWidth: 4,
    borderBottomWidth: 4,
    borderBottomLeftRadius: 14,
  },
  br: {
    right: 18,
    bottom: 18,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderBottomRightRadius: 14,
  },
  scroll: { flexGrow: 1, justifyContent: 'flex-end' },
  photoSpace: { flexGrow: 1, minHeight: 160 },
  panel: {
    gap: space.md,
    paddingHorizontal: 22,
    paddingTop: space.lg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  center: { alignItems: 'center' },
});
