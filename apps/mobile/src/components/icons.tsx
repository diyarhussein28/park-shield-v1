import { useId } from 'react';
import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/tokens';

/** The website's line icons (apps/web/components/icons.tsx, 24 px grid, stroke 2), copied verbatim. */
export const ICON_PATHS = {
  shield: 'M12 3 4 6v6c0 4.6 3.2 8.4 8 9.6 4.8-1.2 8-5 8-9.6V6l-8-3Z',
  shieldCheck: 'M12 3 4 6v6c0 4.6 3.2 8.4 8 9.6 4.8-1.2 8-5 8-9.6V6l-8-3Z M8.5 12l2.5 2.5 4.5-5',
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9 M10.3 21a1.9 1.9 0 0 0 3.4 0',
  phone: 'M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z M11 18h2',
  mail: 'M3 6h18v12H3z M3 7l9 6 9-6',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z',
  eyeOff:
    'M3 3l18 18 M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.6 3.6 M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7c1.7 0 3.2-.5 4.5-1.2 M9.9 9.9a3 3 0 0 0 4.2 4.2',
  lock: 'M5 11h14v10H5z M8 11V7a4 4 0 1 1 8 0v4',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8',
  zap: 'M13 2 3 14h9l-1 8 10-12h-9l1-8Z',
  qr: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h-3z M20 14v.01 M14 20v.01 M17 20h4v-3 M6 6v.01 M17 6v.01 M6 17v.01',
  check: 'M5 12.5 10 17 19 7',
  nfc: 'M2.5 9a14 14 0 0 1 19 0 M6 12.5a9 9 0 0 1 12 0 M9.5 16a4 4 0 0 1 5 0 M12 19.5h.01',
  sticker: 'M4 4h16v10l-6 6H4z M14 20v-6h6',
  arrowRight: 'M5 12h14 M13 6l6 6-6 6',
  play: 'M7 4v16l13-8L7 4Z',
  pause: 'M7 4h3v16H7z M14 4h3v16h-3z',
  volume: 'M11 5 6 9H3v6h3l5 4V5Z M15.5 8.5a5 5 0 0 1 0 7 M18.5 5.5a9 9 0 0 1 0 13',
  volumeOff: 'M11 5 6 9H3v6h3l5 4V5Z M16 9l6 6 M22 9l-6 6',
  menu: 'M4 7h16 M4 12h16 M4 17h16',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z',
  close: 'M6 6l12 12 M18 6 6 18',
  plus: 'M12 5v14 M5 12h14',
  car: 'M5 17h14v-5l-2-5H7l-2 5v5Z M5 12h14 M7.5 17v2 M16.5 17v2 M8 14.5h.01 M16 14.5h.01',
  lightbulb:
    'M9 18h6 M10 22h4 M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1V18h6v-1.2c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2Z',
  cloudRain: 'M20 16.6A5 5 0 0 0 18 7h-1.3A8 8 0 1 0 4 15.3 M8 19v2 M12 17v4 M16 19v2',
  truck:
    'M2 6h12v10H2z M14 10h4l4 4v2h-8z M6.5 18.5a1.5 1.5 0 1 0 0-.01 M17.5 18.5a1.5 1.5 0 1 0 0-.01',
  globe:
    'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z M2 12h20 M12 2a15 15 0 0 1 0 20 M12 2a15 15 0 0 0 0 20',
  home: 'M3 11 12 3l9 8 M5 10v10h5v-6h4v6h5V10',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z M12 7v5l3 2',
  card: 'M2 5h20v14H2z M2 10h20 M6 15h4',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 20h16',
  help: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3 M12 17h.01',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9',
  database:
    'M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3Z M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5 M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  scan: 'M3 7V5a2 2 0 0 1 2-2h2 M17 3h2a2 2 0 0 1 2 2v2 M21 17v2a2 2 0 0 1-2 2h-2 M7 21H5a2 2 0 0 1-2-2v-2 M7 12h10',
  chevronDown: 'M6 9l6 6 6-6',
  arrowLeft: 'M19 12H5 M11 6l-6 6 6 6',
  alert: 'M12 3 2 20h20L12 3Z M12 10v4 M12 17h.01',
} as const;

/** App-only icons in the same 24 px grid and stroke 2 style (not on the website). */
export const APP_ICON_PATHS = {
  chevronRight: 'M9 6l6 6-6 6',
  faceId:
    'M4 8V6a2 2 0 0 1 2-2h2 M16 4h2a2 2 0 0 1 2 2v2 M20 16v2a2 2 0 0 1-2 2h-2 M8 20H6a2 2 0 0 1-2-2v-2 M9 9v1 M15 9v1 M12 9v4h-1 M9 15.5a4 4 0 0 0 6 0',
  fingerprint:
    'M12 11v3a8 8 0 0 0 1.5 4.6 M8.5 8.5A5 5 0 0 1 17 12v1 M7 12a5 5 0 0 0 .5 2.2 M5 9a8 8 0 0 1 14 2 M9 15.5a10 10 0 0 0 1.4 4 M16.5 16.5c-.2 1.3-.6 2.5-1.2 3.5',
  share: 'M12 3v12 M7 8l5-5 5 5 M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7',
  printer:
    'M7 8V3h10v5 M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2 M7 14h10v7H7z',
  palette:
    'M12 3a9 9 0 1 0 0 18c1 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1 0-.8.7-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.4-4-7.8-9-7.8Z M7.5 11h.01 M10 7h.01 M14.5 7h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M4 21a8 8 0 0 1 16 0',
  mapPin:
    'M12 21s-7-6.1-7-11a7 7 0 1 1 14 0c0 4.9-7 11-7 11Z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  /** „Absender blockieren“: a circle with a slash. */
  ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M5.6 5.6l12.8 12.8',
  /** „Blockierung aufheben“: an open circle with a check. */
  unlock: 'M7 11V7a5 5 0 0 1 9.9-1 M5 11h14v10H5z',
  /** „Foto ändern“ (car set-up, canvas 3.1): a camera. */
  camera:
    'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  /** Test alerts: a laboratory flask. */
  flask: 'M9 3h6 M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3 M7.5 15h9',
  /** The chat's send button (canvas 4.4): a paper plane. */
  send: 'M21 3 10 14 M21 3l-7 18-4-7-7-4z',
  /** Invoices and the privacy policy (canvas 6.2, 6.5): a page with lines. */
  file: 'M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z M14 3v5h5 M9 13h6 M9 17h6',
  /** „Konto löschen“ (canvas 6.5): a bin. */
  trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
  /** The finder sees (canvas 4.6 preview): an eye. */
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  /** The Christmas campaign banner (2026-12-23): a wrapped gift. */
  gift: 'M3 8h18v4H3Z M5 12h14v9H5Z M12 8v13 M7.5 8c-1.5 0-2.5-1-2.5-2.5S6 3 7.5 3 12 8 12 8 M16.5 8c1.5 0 2.5-1 2.5-2.5S18 3 16.5 3 12 8 12 8',
  /** The Christmas campaign's end date pill: a calendar. */
  calendarEvent: 'M4 5h16v16H4Z M4 9h16 M8 3v4 M16 3v4',
  /** Decorative only (the Christmas campaign banner): a snowflake. */
  snowflake: 'M12 2v20 M2 12h20 M4.5 4.5l15 15 M19.5 4.5l-15 15',
} as const;

const PATHS = { ...ICON_PATHS, ...APP_ICON_PATHS };
export type IconName = keyof typeof PATHS;

/** A decorative icon: the text next to it carries the meaning (hidden from screen readers). */
export function Icon({ name, size = 24, color }: { name: IconName; size?: number; color: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <Path d={PATHS[name]} />
    </Svg>
  );
}

/**
 * The mark's geometry, the website's `apps/web/lib/brand-mark.ts` 1:1 (the app cannot import from
 * apps/web; intro.test.tsx checks that both stay equal). Never redraw it, never use another icon as the
 * logo. Shield outline on a 32 × 32 grid, its gradient (top left to bottom right) and the QR finder
 * squares: x, y, size, corner radius, colour.
 */
export const MARK_SHIELD = 'M16 2 4 6.5v8.6C4 22.4 9.1 28.2 16 30c6.9-1.8 12-7.6 12-14.9V6.5L16 2Z';
export const MARK_GRADIENT = ['#3b82f6', '#1d4ed8'] as const;
export const MARK_SQUARES: readonly (readonly [number, number, number, number, string])[] = [
  [10, 10, 5, 1, '#fff'],
  [17, 10, 5, 1, '#facc15'],
  [10, 17, 5, 1, '#fff'],
  [17.5, 17.5, 2, 0, '#fff'],
  [20.5, 20.5, 2, 0, '#fff'],
];

/** The ParkShield mark, exactly as on the website: a shield with a QR finder pattern. */
export function LogoMark({ size = 32 }: { size?: number }) {
  const id = `ps-logo-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessible={false}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={MARK_GRADIENT[0]} />
          <Stop offset="1" stopColor={MARK_GRADIENT[1]} />
        </LinearGradient>
      </Defs>
      <Path d={MARK_SHIELD} fill={`url(#${id})`} />
      {MARK_SQUARES.map(([x, y, s, r, fill]) => (
        <Rect key={`${x}-${y}`} x={x} y={y} width={s} height={s} rx={r || undefined} fill={fill} />
      ))}
    </Svg>
  );
}

/** „Park“ in the text colour, „Shield“ in the primary colour, weight 800 (as in the website header). */
export function Wordmark({ size = 22, maxScale }: { size?: number; maxScale?: number }) {
  const c = useTheme();
  const style = { fontSize: size, fontWeight: '800' as const, letterSpacing: -0.3 };
  return (
    <Text
      accessibilityLabel="ParkShield"
      maxFontSizeMultiplier={maxScale}
      style={[style, { color: c.fg }]}
    >
      Park<Text style={[style, { color: c.primary }]}>Shield</Text>
    </Text>
  );
}

const TYPE_ICON: Record<string, IconName> = {
  blocking: 'car',
  lights_on: 'lightbulb',
  window_open: 'cloudRain',
  damage: 'alert',
  alarm: 'bell',
  towing_risk: 'truck',
  custom: 'chat',
  // „Ich warte“ while „Bin gleich zurück“ is on (2026-11-26).
  waiting: 'clock',
};
export const alertTypeIcon = (code: string): IconName => TYPE_ICON[code] ?? 'alert';

/** The alert type's icon in a tinted circle; urgent alerts in the urgent colours. */
export function AlertTypeIcon({
  code,
  urgent,
  size = 32,
}: {
  code: string;
  urgent?: boolean;
  size?: number;
}) {
  const c = useTheme();
  const box = Math.round(size * 1.6);
  return (
    <View
      accessible={false}
      style={{
        width: box,
        height: box,
        borderRadius: box / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: urgent ? c.dangerBg : c.infoBg,
      }}
    >
      <Icon name={alertTypeIcon(code)} size={size} color={urgent ? c.urgent : c.primary} />
    </View>
  );
}
