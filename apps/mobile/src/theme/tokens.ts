import type { TextStyle } from 'react-native';

/**
 * Design tokens of the app: the website's colour roles 1:1 (packages/ui/src/theme.css, light and dark;
 * tokens.test.ts checks both the values and their WCAG AA contrast), plus spacing, radius, type and
 * touch sizes. `urgent` is the website's `danger`; `brandYellow` is the logo's QR square, never text.
 * The accent tokens make the logo's yellow a real second colour: `accent` fills carry `accentFg`, and
 * `accentSubtle` surfaces carry `accentSubtleFg` (both pairs WCAG AA).
 */
export interface Theme {
  bg: string;
  fg: string;
  muted: string;
  surface: string;
  border: string;
  borderStrong: string;
  primary: string;
  primaryHover: string;
  primaryFg: string;
  secondary: string;
  secondaryFg: string;
  danger: string;
  dangerFg: string;
  focus: string;
  infoBg: string;
  infoFg: string;
  successBg: string;
  successFg: string;
  warningBg: string;
  warningFg: string;
  dangerBg: string;
  dangerText: string;
  urgent: string;
  brandYellow: string;
  accent: string;
  accentFg: string;
  accentSubtle: string;
  accentSubtleFg: string;
  /** Redesign 2027 (app-only): filled primary button and its text. */
  action: string;
  actionFg: string;
  /** Glass surface and its border (translucent, drawn over `bg`). */
  glass: string;
  glassBorder: string;
  /** Highlighted word in titles (blue); the yellow one is `highlightYellow`. */
  highlight: string;
  /** Yellow highlighted word in titles (same value as the logo's `brandYellow`). */
  highlightYellow: string;
  /** Demo coach card (light card on the dark screen): background, text, active dot / button, inactive dot, quiet button. */
  coachBg: string;
  coachFg: string;
  coachAccent: string;
  coachDot: string;
  coachAlt: string;
  /**
   * Animated intro (spec §4.5, frame 1.0): its navy background (= the canvas and the native splash, Task 18)
   * and its tagline grey.
   */
  introBg: string;
  introMuted: string;
}

export const light: Theme = {
  bg: '#ffffff',
  fg: '#0f172a',
  muted: '#475569',
  surface: '#f8fafc',
  border: '#e2e8f0',
  borderStrong: '#64748b',
  primary: '#1d4ed8',
  primaryHover: '#1e40af',
  primaryFg: '#ffffff',
  secondary: '#e2e8f0',
  secondaryFg: '#0f172a',
  danger: '#b91c1c',
  dangerFg: '#ffffff',
  focus: '#1d4ed8',
  infoBg: '#eff6ff',
  infoFg: '#1e3a8a',
  successBg: '#f0fdf4',
  successFg: '#14532d',
  warningBg: '#fffbeb',
  warningFg: '#78350f',
  dangerBg: '#fef2f2',
  dangerText: '#7f1d1d',
  urgent: '#b91c1c',
  brandYellow: '#facc15',
  accent: '#facc15',
  accentFg: '#422006',
  accentSubtle: '#fefce8',
  accentSubtleFg: '#713f12',
  action: '#2563eb',
  actionFg: '#ffffff',
  glass: 'rgba(255,255,255,0.055)',
  glassBorder: 'rgba(255,255,255,0.09)',
  highlight: '#60a5fa',
  highlightYellow: '#facc15',
  coachBg: '#f8fafc',
  coachFg: '#0f172a',
  coachAccent: '#1d4ed8',
  coachDot: '#cbd5e1',
  coachAlt: '#e2e8f0',
  introBg: '#070c18',
  introMuted: '#a5b4c8',
};

export const dark: Theme = {
  bg: '#0b1220',
  fg: '#f1f5f9',
  muted: '#94a3b8',
  surface: '#111a2e',
  border: '#1e293b',
  borderStrong: '#64748b',
  primary: '#60a5fa',
  primaryHover: '#93c5fd',
  primaryFg: '#0b1220',
  secondary: '#1e293b',
  secondaryFg: '#f1f5f9',
  danger: '#f87171',
  dangerFg: '#0b1220',
  focus: '#93c5fd',
  infoBg: '#172554',
  infoFg: '#dbeafe',
  successBg: '#052e16',
  successFg: '#dcfce7',
  warningBg: '#451a03',
  warningFg: '#fef3c7',
  dangerBg: '#450a0a',
  dangerText: '#fee2e2',
  urgent: '#f87171',
  brandYellow: '#facc15',
  accent: '#facc15',
  accentFg: '#422006',
  accentSubtle: '#2b2410',
  accentSubtleFg: '#fde68a',
  action: '#2563eb',
  actionFg: '#ffffff',
  glass: 'rgba(255,255,255,0.055)',
  glassBorder: 'rgba(255,255,255,0.09)',
  highlight: '#60a5fa',
  highlightYellow: '#facc15',
  coachBg: '#f8fafc',
  coachFg: '#0f172a',
  coachAccent: '#1d4ed8',
  coachDot: '#cbd5e1',
  coachAlt: '#e2e8f0',
  introBg: '#070c18',
  introMuted: '#a5b4c8',
};

/** The app is always dark (redesign 2027): the system setting is ignored. `light` stays for the website mirror. */
export const useTheme = (): Theme => dark;

/** Composites an `rgba(r,g,b,a)` colour over a `#rrggbb` one; returns `#rrggbb` (contrast checks, SVG fades). */
export function blend(rgba: string, over: string): string {
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(rgba);
  if (!m) throw new Error(`blend: not an rgba colour: ${rgba}`);
  const a = m[4] === undefined ? 1 : Number(m[4]);
  const fg = [m[1], m[2], m[3]].map(Number);
  const hex = [1, 3, 5].map((i) => {
    const base = parseInt(over.slice(i, i + 2), 16);
    const v = Math.round(fg[(i - 1) / 2]! * a + base * (1 - a));
    return v.toString(16).padStart(2, '0');
  });
  return `#${hex.join('')}`;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

/**
 * Heading typeface: Plus Jakarta Sans (SIL Open Font License), the website's typeface, bundled in
 * assets/fonts and loaded at start (root layout). Titles only; body text stays the system font so
 * Dynamic Type and the system's legibility features apply unchanged.
 */
export const HEADING_FONT = 'PlusJakartaSans_800ExtraBold';
export const HEADING_FONT_BOLD = 'PlusJakartaSans_700Bold';

const t = (fontSize: number, lineHeight: number, fontWeight: TextStyle['fontWeight']) => ({
  fontSize,
  lineHeight,
  fontWeight,
});
/** A custom family carries its own weight; no fontWeight (Android would look for a variant). */
const h = (fontSize: number, lineHeight: number, fontFamily: string): TextStyle => ({
  fontSize,
  lineHeight,
  fontFamily,
});
export const type = {
  display: h(30, 38, HEADING_FONT),
  title: h(24, 31, HEADING_FONT),
  heading: h(19, 25, HEADING_FONT_BOLD),
  body: t(17, 24, '400'),
  label: t(15, 20, '600'),
  caption: t(13, 18, '500'),
} as const;

/** Minimum touch target, button height, and the alert's „Ich komme“ button. */
export const touch = { min: 48, button: 56, primaryAction: 58 } as const;
