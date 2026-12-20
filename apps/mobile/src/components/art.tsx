import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { useTheme, type Theme } from '@/theme/tokens';

/*
 * The app's illustrations (P13): one line weight (3), rounded joins, blue + the logo's yellow.
 * Always decorative: the text next to them carries the meaning, so they are hidden from VoiceOver.
 */

function Frame({
  width,
  height,
  viewBox,
  children,
  testID,
}: {
  width: number;
  height: number;
  viewBox: string;
  children: React.ReactNode;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={width} height={height} viewBox={viewBox}>
        {children}
      </Svg>
    </View>
  );
}

/** The decal: blue square, white QR finders, the yellow corner of the logo. */
function Decal({ x, y, size, c }: { x: number; y: number; size: number; c: Theme }) {
  const q = size / 4;
  return (
    <G>
      <Rect x={x} y={y} width={size} height={size} rx={size * 0.18} fill="#1d4ed8" />
      <Rect x={x + q * 0.6} y={y + q * 0.6} width={q} height={q} rx={1} fill="#ffffff" />
      <Rect x={x + q * 2.4} y={y + q * 0.6} width={q} height={q} rx={1} fill={c.accent} />
      <Rect x={x + q * 0.6} y={y + q * 2.4} width={q} height={q} rx={1} fill="#ffffff" />
      <Rect x={x + q * 2.5} y={y + q * 2.5} width={q * 0.5} height={q * 0.5} fill="#ffffff" />
    </G>
  );
}

/** A side view of a car with wheels and the decal low on the windscreen. */
function CarShape({ c }: { c: Theme }) {
  return (
    <G>
      <Path d="M8 112h224" stroke={c.border} strokeWidth={3} strokeLinecap="round" />
      <Path
        d="M20 92V79c0-6 4-10 10-11l30-5 25-24c4-4 9-6 15-6h58c6 0 11 2 15 6l23 23 17 4c7 2 11 6 11 13v13Z"
        fill={c.primary}
      />
      <Path d="M70 64 90 45c2-2 5-3 8-3h4v22Z" fill={c.infoBg} />
      <Path d="M110 42h46c4 0 7 1 10 4l18 18h-74Z" fill={c.infoBg} />
      <Decal x={162} y={50} size={11} c={c} />
      <Rect x={211} y={71} width={10} height={6} rx={3} fill={c.accent} />
      <Rect x={20} y={72} width={7} height={6} rx={3} fill={c.urgent} />
      <Path
        d="M104 72h14"
        stroke={c.primaryFg}
        strokeWidth={3}
        strokeLinecap="round"
        opacity={0.7}
      />
      {[62, 180].map((cx) => (
        <G key={cx}>
          <Circle cx={cx} cy={94} r={17} fill="#0f172a" stroke={c.border} strokeWidth={2} />
          <Circle cx={cx} cy={94} r={7} fill="#cbd5e1" />
        </G>
      ))}
    </G>
  );
}

export function CarArt({ width = 240 }: { width?: number }) {
  const c = useTheme();
  return (
    <Frame testID="art-car" width={width} height={(width * 130) / 240} viewBox="0 0 240 130">
      <CarShape c={c} />
    </Frame>
  );
}

/** Inside view of the windscreen: where the decal goes (low on the passenger side). */
export function WindscreenArt({ width = 220 }: { width?: number }) {
  const c = useTheme();
  return (
    <Frame testID="art-windscreen" width={width} height={(width * 130) / 220} viewBox="0 0 220 130">
      <Path
        d="M30 20h160l22 92H8Z"
        fill={c.infoBg}
        stroke={c.primary}
        strokeWidth={3}
        strokeLinejoin="round"
      />
      <Path d="M110 20v16" stroke={c.primary} strokeWidth={3} strokeLinecap="round" />
      <Rect x={98} y={34} width={24} height={9} rx={3} fill={c.primary} />
      <Decal x={140} y={78} size={26} c={c} />
      <Path
        d="M132 112c6-8 18-10 30-6"
        stroke={c.accent}
        strokeWidth={3}
        fill="none"
        strokeLinecap="round"
        strokeDasharray="1 7"
      />
    </Frame>
  );
}

/** The shield with a check: „protected“ (the empty alert list). */
export function ShieldArt({ size = 120 }: { size?: number }) {
  const c = useTheme();
  return (
    <Frame testID="art-shield" width={size} height={size} viewBox="0 0 120 120">
      <Circle cx={60} cy={60} r={56} fill={c.accentSubtle} />
      <Path d="M60 16 26 29v24c0 21 14 38 34 45 20-7 34-24 34-45V29Z" fill={c.primary} />
      <Path
        d="M44 58l11 11 22-24"
        stroke={c.primaryFg}
        strokeWidth={7}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Frame>
  );
}
