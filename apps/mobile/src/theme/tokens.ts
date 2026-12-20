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
  /**
   * Icon tiles (canvas `.ic`, `.ic.y`, `.ic.g`, `.ic.r`): a translucent tint behind a light icon (and
   * the red row's title). Each `…Fg` reads ≥ 4.5:1 on its tile over the glass.
   */
  tileBlue: string;
  tileBlueFg: string;
  tileYellow: string;
  tileYellowFg: string;
  tileGreen: string;
  tileGreenFg: string;
  tileRed: string;
  tileRedFg: string;
  /** The hairline between rows of one glass list (canvas `.row + .row`). */
  separator: string;
  /** Timeline (canvas `.tl`): a done dot, the ring of a dot still to come, the line between dots. */
  timelineDone: string;
  timelineIdle: string;
  timelineLine: string;
  /** A numbered step (canvas `.num`): the blue disc and its digit. */
  stepNumBg: string;
  stepNumFg: string;
  /** A success card on the navy (the sticker test's result): green tint and its rim. */
  okCardBg: string;
  okCardBorder: string;
  /** The plan card on „Abo & Rechnungen“ (canvas 6.2): a blue tint and its rim. */
  planCardBg: string;
  planCardBorder: string;
  /** The hairline rim of a photo box, and the navy veil under a chip on a photo. */
  photoRim: string;
  photoVeil: string;
  /** Bottom sheets (canvas `.sheet`): the scrim behind, the sheet's top rim and its grabber. */
  scrim: string;
  sheetRim: string;
  grabber: string;
  /** The white behind a decal image (the sticker as printed). */
  paper: string;
  /** The viewfinder corners over the car photo (canvas `.corner`, frame 3.2; decorative). */
  viewfinder: string;
}

/** The redesign's own colours (app-only, the same in both themes; tokens.test.ts checks the pairs). */
const APP_ONLY = {
  tileBlue: 'rgba(96,165,250,0.14)',
  tileBlueFg: '#93c5fd',
  tileYellow: 'rgba(250,204,21,0.14)',
  tileYellowFg: '#facc15',
  tileGreen: 'rgba(74,222,128,0.14)',
  tileGreenFg: '#86efac',
  tileRed: 'rgba(248,113,113,0.14)',
  tileRedFg: '#fca5a5',
  separator: 'rgba(255,255,255,0.07)',
  timelineDone: '#22c55e',
  timelineIdle: 'rgba(255,255,255,0.22)',
  timelineLine: 'rgba(255,255,255,0.14)',
  stepNumBg: 'rgba(96,165,250,0.18)',
  stepNumFg: '#bfdbfe',
  okCardBg: 'rgba(34,197,94,0.1)',
  okCardBorder: 'rgba(74,222,128,0.35)',
  planCardBg: 'rgba(37,99,235,0.16)',
  planCardBorder: 'rgba(96,165,250,0.35)',
  photoRim: 'rgba(255,255,255,0.1)',
  photoVeil: 'rgba(15,23,42,0.85)',
  scrim: 'rgba(2,6,14,0.62)',
  sheetRim: 'rgba(255,255,255,0.12)',
  grabber: 'rgba(255,255,255,0.25)',
  paper: '#ffffff',
  viewfinder: '#f8fafc',
} as const;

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
  ...APP_ONLY,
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
  ...APP_ONLY,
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
