import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { DEMO_QR_PATH, DEMO_QR_SIZE } from '@parkshield/shared/demo-qr';

const QUIET = 4;

/** The demo sticker's QR code (encodes park-shield.de/demo), black on white with its quiet zone. */
export function DemoQr({ size = 160 }: { size?: number }) {
  const w = DEMO_QR_SIZE + QUIET * 2;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="QR-Code"
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${w} ${w}`}>
        <Rect x={0} y={0} width={w} height={w} fill="#ffffff" />
        <Path d={DEMO_QR_PATH} fill="#000000" transform={`translate(${QUIET} ${QUIET})`} />
      </Svg>
    </View>
  );
}
