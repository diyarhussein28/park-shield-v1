import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/tokens';

/**
 * A cover photo that fades into the screen background at the bottom (redesign 2027). The top has a
 * strong scrim so a header over the photo stays readable. Purely decorative: hidden from VoiceOver.
 * `focusY` (0 to 1) is the part of the photo kept when it is cropped; the fade uses an SVG gradient
 * because the app has no gradient or blur library.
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
      <Image
        testID={imageTestID}
        cachePolicy={cachePolicy}
        recyclingKey={recyclingKey}
        source={source}
        contentFit="cover"
        contentPosition={{ left: '50%', top: `${Math.round(focusY * 100)}%` }}
        style={StyleSheet.absoluteFill}
        accessible={false}
      />
      {dim ? (
        <View
          testID="hero-dim"
          style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, opacity: dim }]}
        />
      ) : null}
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="photoFade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={c.bg} stopOpacity={0.8} />
            <Stop offset="0.24" stopColor={c.bg} stopOpacity={0.1} />
            <Stop offset="0.45" stopColor={c.bg} stopOpacity={0.05} />
            <Stop offset="0.75" stopColor={c.bg} stopOpacity={0.85} />
            <Stop offset="1" stopColor={c.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#photoFade)" />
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
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#photoTopScrim)" />
        </Svg>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  scrim: { position: 'absolute', left: 0, right: 0, top: 0 },
  box: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
});
