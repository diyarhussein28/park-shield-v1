import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/tokens';

/**
 * A cover photo that fades into the screen background at the bottom (redesign 2027). The top has a
 * strong scrim so a header over the photo stays readable. Purely decorative: hidden from VoiceOver.
 * `focusY` (0 to 1) is the part of the photo kept when it is cropped; the fade uses an SVG gradient
 * because the app has no gradient or blur library.
 *
 * The gradients are drawn for the height in points, not "100%" (simulator screen test 2026-12-20,
 * D1): react-native-svg caches a shape's percentage size (canvas size and path) until one of the
 * shape's own props changes, so when the box shrank (the welcome slides measure their text after the
 * first frame, and the last slide's footer is taller) the fade stayed stretched for the old height
 * and the photo ended in a hard line. A new height is a new prop and a new drawing.
 */
export function PhotoHero({
  source,
  height,
  focusY = 0.5,
  imageTestID,
  cachePolicy,
  recyclingKey,
  topScrim,
  dim,
  fit = 'cover',
}: {
  source: ImageSource | number;
  height: number;
  focusY?: number;
  /** testID of the photo itself (tests find which photo is shown). */
  imageTestID?: string;
  /** `memory` for a photo that must not be copied into the image disk cache (the owner's own). */
  cachePolicy?: 'none' | 'disk' | 'memory' | 'memory-disk';
  recyclingKey?: string;
  /** Height in pt of an extra dark scrim at the top, so text over any photo keeps 4.5:1. */
  topScrim?: number;
  /** 0 to 1: a navy veil over the whole photo (the „not protected“ Start shows it muted). */
  dim?: number;
  /**
   * `contain`: the whole photo, never cut, over a blurred copy of itself that fills the box — for the
   * owner's own car photo, which can have any shape (owner test 2026-12-20: it came out cropped).
   */
  fit?: 'cover' | 'contain';
}) {
  const c = useTheme();
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[s.box, { height }]}
      testID="photo-hero"
    >
      {fit === 'contain' && (
        <>
          <Image
            testID="photo-hero-fill"
            cachePolicy={cachePolicy}
            recyclingKey={recyclingKey}
            source={source}
            contentFit="cover"
            blurRadius={30}
            style={s.photo}
            accessible={false}
          />
          {/* A navy veil over the blur: a light photo never turns the header area white (owner
              test 2026-12-20: „Hallo“ on a white band). */}
          <View
            testID="photo-hero-veil"
            style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: 0.6 }]}
          />
        </>
      )}
      <Image
        testID={imageTestID}
        cachePolicy={cachePolicy}
        recyclingKey={recyclingKey}
        source={source}
        contentFit={fit}
        contentPosition={
          fit === 'contain' ? 'center' : { left: '50%', top: `${Math.round(focusY * 100)}%` }
        }
        // The whole photo sits below the header (the top scrim's height), so the header and the
        // greeting stand on the dark veil, never on the photo.
        style={
          fit === 'contain' ? [s.photo, { top: Math.min(topScrim ?? 0, height / 2) }] : s.photo
        }
        accessible={false}
      />
      {dim ? (
        <View
          testID="hero-dim"
          style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: dim }]}
        />
      ) : null}
      <Svg width="100%" height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="photoFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.bg} stopOpacity={0.8} />
            <Stop offset="0.24" stopColor={c.bg} stopOpacity={0.1} />
            <Stop offset="0.45" stopColor={c.bg} stopOpacity={0.05} />
            <Stop offset="0.75" stopColor={c.bg} stopOpacity={0.85} />
            <Stop offset="1" stopColor={c.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height={height} fill="url(#photoFade)" />
      </Svg>
      {topScrim ? (
        <Svg width="100%" height={topScrim} style={s.scrim}>
          <Defs>
            <LinearGradient id="photoTopScrim" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={c.bg} stopOpacity={0.92} />
              <Stop offset="0.65" stopColor={c.bg} stopOpacity={0.88} />
              <Stop offset="1" stopColor={c.bg} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height={topScrim} fill="url(#photoTopScrim)" />
        </Svg>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  // The photo ends 1 pt above the fade: a height such as 345.33 pt is rounded to pixels separately for the
  // photo and the drawing, and the photo's last row stayed bare, a bright line (owner test 2027-01-02).
  photo: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 1 },
  scrim: { position: 'absolute', left: 0, right: 0, top: 0 },
  box: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
});
