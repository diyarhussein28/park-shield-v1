import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderHook } from '@testing-library/react-native';
import * as RN from 'react-native';
import { blend, dark, light, useTheme, type Theme } from './tokens';

/* The app's colours are the website's: parsed from packages/ui/src/theme.css, light and dark. */
const css = readFileSync(join(__dirname, '../../../../packages/ui/src/theme.css'), 'utf8');
const parse = (block: string): Record<string, string> =>
  Object.fromEntries(
    [...block.matchAll(/--ps-([a-z-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [
      m[1]!.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase()),
      m[2]!.toLowerCase(),
    ]),
  );
const web = {
  light: parse(css.slice(css.indexOf(':root {'), css.indexOf('@media (prefers-color-scheme'))),
  dark: parse(css.slice(css.indexOf('@media (prefers-color-scheme'), css.indexOf('@theme'))),
};

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

it('mirrors the website colours (light and dark)', () => {
  for (const [scheme, theme] of [
    ['light', light],
    ['dark', dark],
  ] as const) {
    expect(Object.keys(web[scheme]).length).toBeGreaterThan(15);
    for (const [key, value] of Object.entries(web[scheme])) {
      expect([scheme, key, theme[key as keyof Theme]?.toLowerCase()]).toEqual([scheme, key, value]);
    }
    expect(theme.urgent).toBe(theme.danger);
    expect(theme.brandYellow).toBe('#facc15');
  }
});

const PAIRS: [keyof Theme, keyof Theme][] = [
  ['fg', 'bg'],
  ['fg', 'surface'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['primary', 'bg'],
  ['primary', 'surface'],
  ['primaryFg', 'primary'],
  ['dangerFg', 'danger'],
  ['infoFg', 'infoBg'],
  ['successFg', 'successBg'],
  ['warningFg', 'warningBg'],
  ['dangerText', 'dangerBg'],
  ['accentFg', 'accent'],
  ['accentSubtleFg', 'accentSubtle'],
];

it('every text/background pair meets WCAG AA in both themes', () => {
  for (const theme of [light, dark]) {
    for (const [fg, bg] of PAIRS) {
      expect([fg, bg, contrast(theme[fg], theme[bg]) >= 4.5]).toEqual([fg, bg, true]);
    }
  }
});

/* The redesign's own colours (app-only, not part of the website mirror). Contrast is checked on the
   dark theme, the only one the app renders; `light` carries the same values to stay a complete Theme. */
const APP_PAIRS: [keyof Theme, keyof Theme][] = [
  ['actionFg', 'action'],
  ['highlight', 'bg'],
  ['accentFg', 'accent'],
  ['coachFg', 'coachBg'],
  ['actionFg', 'coachAccent'],
  ['coachFg', 'coachAlt'],
  // The demo vehicle's tip (frame 7.2): the row's label in coach blue inside the light card.
  ['coachAccent', 'coachBg'],
  ['fg', 'introBg'],
  ['highlight', 'introBg'],
  ['highlightYellow', 'introBg'],
  ['introMuted', 'introBg'],
];

it('is always dark', async () => {
  const spy = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
  const { result } = await renderHook(() => useTheme());
  expect(result.current.bg).toBe(dark.bg);
  spy.mockRestore();
});

it('new app tokens have the canvas values', () => {
  for (const theme of [light, dark]) {
    expect(theme.action).toBe('#2563eb');
    expect(theme.actionFg).toBe('#ffffff');
    expect(theme.highlight).toBe('#60a5fa');
    expect(theme.glass).toBe('rgba(255,255,255,0.055)');
    expect(theme.glassBorder).toBe('rgba(255,255,255,0.09)');
  }
});

it('the redesign text pairs meet WCAG AA on the dark theme', () => {
  for (const [fg, bg] of APP_PAIRS) {
    expect([fg, bg, contrast(dark[fg], dark[bg]) >= 4.5]).toEqual([fg, bg, true]);
  }
});

it('blend composites an rgba colour over a hex colour', () => {
  expect(blend('rgba(255,255,255,0.5)', '#000000')).toBe('#808080');
  expect(blend('rgba(255,255,255,1)', '#0b1220')).toBe('#ffffff');
});

it('the canvas tiles, timeline, step discs, result card and photo chips meet AA', () => {
  const glass = blend(dark.glass, dark.bg);
  // Icon tiles sit on glass cards and rows; the red tile's colour is also the red row's title.
  for (const [tile, fg] of [
    ['tileBlue', 'tileBlueFg'],
    ['tileYellow', 'tileYellowFg'],
    ['tileGreen', 'tileGreenFg'],
    ['tileRed', 'tileRedFg'],
  ] as const) {
    expect([tile, contrast(dark[fg], blend(dark[tile], glass)) >= 4.5]).toEqual([tile, true]);
  }
  expect(contrast(dark.tileRedFg, glass)).toBeGreaterThanOrEqual(4.5);
  // The digit on its disc, and the result card's title and line.
  expect(contrast(dark.stepNumFg, blend(dark.stepNumBg, dark.bg))).toBeGreaterThanOrEqual(4.5);
  const okCard = blend(dark.okCardBg, dark.bg);
  expect(contrast(dark.fg, okCard)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(dark.muted, okCard)).toBeGreaterThanOrEqual(4.5);
  // The plan card (canvas 6.2): its title, eyebrow and lines on the blue tint.
  const planCard = blend(dark.planCardBg, dark.bg);
  expect(contrast(dark.fg, planCard)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(dark.muted, planCard)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(dark.tileBlueFg, planCard)).toBeGreaterThanOrEqual(4.5);
  // A done dot (graphic, 3:1) and its check in the page colour.
  expect(contrast(dark.timelineDone, dark.bg)).toBeGreaterThanOrEqual(3);
  // A chip on a photo stays readable even over a white photo.
  expect(contrast(dark.fg, blend(dark.photoVeil, '#ffffff'))).toBeGreaterThanOrEqual(4.5);
  // Text in a bottom sheet (its surface) behind the scrim.
  expect(contrast(dark.fg, dark.surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(dark.muted, dark.surface)).toBeGreaterThanOrEqual(4.5);
});

it('the app-only colours have the canvas values in both themes', () => {
  for (const theme of [light, dark]) {
    expect(theme.tileBlue).toBe('rgba(96,165,250,0.14)');
    expect(theme.tileYellowFg).toBe('#facc15');
    expect(theme.tileGreen).toBe('rgba(74,222,128,0.14)');
    expect(theme.tileRedFg).toBe('#fca5a5');
    expect(theme.separator).toBe('rgba(255,255,255,0.07)');
    expect(theme.timelineDone).toBe('#22c55e');
    expect(theme.scrim).toBe('rgba(2,6,14,0.62)');
    expect(theme.viewfinder).toBe('#f8fafc');
    expect(theme.planCardBg).toBe('rgba(37,99,235,0.16)');
    expect(theme.planCardBorder).toBe('rgba(96,165,250,0.35)');
  }
});

it('text on glass meets AA', () => {
  const glass = blend(dark.glass, dark.bg);
  expect(contrast(dark.fg, glass)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(dark.muted, glass)).toBeGreaterThanOrEqual(4.5);
});
