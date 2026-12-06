import type { DecalSpec, Ink, Primitive } from './layout';
import { FIXED_SENTENCE, logoPrimitives, qrModules, yellow } from './layout';

/**
 * The in-house NFC stock sticker (owner design 2026-11-27, new 80 × 80 look 2026-12-07,
 * docs/nfc-sticker-plan.md): 80 × 80 mm,
 * generic (no vehicle label, no design choice), the same for every sticker except its QR code and
 * serial number. Blue frame running into the bleed, the ParkShield mark and name, „FAHRER
 * KONTAKTIEREN“, the QR code on the left (black, no logo over it, wide quiet zone), the NFC tap
 * hint on the right (the chip's antenna sits behind it), and the dark footer with the domain and the
 * fixed trust sentence (SC-15). The print shop reverse-prints it for the inside of the glass.
 */
export interface StockStickerInput {
  code: string;
  scannerBaseUrl: string;
  /** `PS-000001`, printed under the QR code. */
  serial: string;
  /**
   * Trim size (2026-12-02): `80x80` is the owner design, `80x50` the landscape variant for print
   * partners whose die-cut tools have no 80 × 80 mm shape. Same content, same rules.
   */
  format?: StockStickerFormat;
}

export const STOCK_STICKER_FORMATS = ['80x80', '80x50'] as const;
export type StockStickerFormat = (typeof STOCK_STICKER_FORMATS)[number];

const W = 80;
const H = 80;
const white: Ink = { rgb: '#ffffff', cmyk: [0, 0, 0, 0] };
const navy: Ink = { rgb: '#0f172a', cmyk: [0, 0, 0, 95] };
const blue: Ink = { rgb: '#1d4ed8', cmyk: [87, 64, 0, 15] };
const lightBlue: Ink = { rgb: '#3b82f6', cmyk: [75, 45, 0, 4] };
const footerNavy: Ink = { rgb: '#172554', cmyk: [100, 80, 0, 55] };
const divider: Ink = { rgb: '#cbd5e1', cmyk: [15, 8, 4, 8] };
const paleText: Ink = { rgb: '#bfdbfe', cmyk: [25, 12, 0, 0] };
const qrDark: Ink = { rgb: '#000000', cmyk: [0, 0, 0, 100] };

/** Helvetica-Bold advance widths (em) of the fixed strings, for placing lines and icons beside them. */
const EM = {
  Park: 2.168,
  Shield: 3.001,
  tagline: 12.388, // FAHRER KONTAKTIEREN
} as const;

/** Helvetica-Bold advance widths (1/1000 em) of the characters a domain can have. */
const BOLD: Record<string, number> = {
  ...Object.fromEntries('acesvxy'.split('').map((c) => [c, 556])),
  ...Object.fromEntries('bdghnopqu'.split('').map((c) => [c, 611])),
  ...Object.fromEntries('ijl.'.split('').map((c) => [c, 278])),
  ...Object.fromEntries('ft-'.split('').map((c) => [c, 333])),
  ...Object.fromEntries('0123456789'.split('').map((c) => [c, 556])),
  k: 556,
  m: 889,
  r: 389,
  w: 778,
  z: 500,
};
const boldEm = (s: string) => [...s].reduce((sum, c) => sum + (BOLD[c] ?? 611), 0) / 1000;

/** The frame: content area inside the blue border (mm), corner radius of the white panel. */
const IN = 2.6;
const R = 5.5;
const K = 0.5523; // cubic handle for a quarter circle

/** Wi-Fi-like tap waves on a 24-unit grid: three 90° arcs around (12, 21). */
function waves(): string {
  const s = Math.SQRT1_2;
  return [5, 10, 15]
    .map((r) => {
      const [x0, y0, x3] = [12 - r * s, 21 - r * s, 12 + r * s];
      const h = K * r * s;
      const f = (v: number) => Number(v.toFixed(3));
      return `M${f(x0)} ${f(y0)}C${f(x0 + h)} ${f(y0 - h)} ${f(x3 - h)} ${f(y0 - h)} ${f(x3)} ${f(y0)}`;
    })
    .join('');
}

/** A globe on a 24-unit grid (stroke). */
const GLOBE =
  'M3 12C3 7 7 3 12 3C17 3 21 7 21 12C21 17 17 21 12 21C7 21 3 17 3 12Z' +
  'M3 12H21M4.6 7.5H19.4M4.6 16.5H19.4' +
  'M12 3C9.6 5.6 8.6 8.6 8.6 12C8.6 15.4 9.6 18.4 12 21' +
  'M12 3C14.4 5.6 15.4 8.6 15.4 12C15.4 15.4 14.4 18.4 12 21';

/**
 * The footer: a curved top edge starting at `top` on the left (shifted down by `dy`), the panel's
 * rounded bottom corners on a sticker `height` mm high.
 */
function footerPath(dy: number, top = 69, height = H): string {
  const a = height - IN; // bottom of the white panel
  const c = a - R; // where the corners start
  const h = R * K;
  const y = (v: number) => Number((v + dy).toFixed(3));
  return (
    `M${IN} ${y(top)}C28 ${y(top - 2.6)} 52 ${y(top - 2.8)} ${W - IN} ${y(top - 1.4)}` +
    `L${W - IN} ${c}C${W - IN} ${c + h} ${W - IN - R + h} ${a} ${W - IN - R} ${a}` +
    `L${IN + R} ${a}C${IN + R - h} ${a} ${IN} ${c + h} ${IN} ${c}Z`
  );
}

/**
 * The footer of the 2026-12-07 design: like `footerPath`, inside a panel from `x0` to `x1` whose
 * bottom is `bottom` with corner radius `r`; the curved top edge starts at `top` on the left.
 */
function panelFooterPath(
  x0: number,
  x1: number,
  top: number,
  bottom: number,
  r: number,
  dy: number,
) {
  const c = bottom - r;
  const h = r * K;
  const f = (v: number) => Number(v.toFixed(3));
  const y = (v: number) => f(v + dy);
  const span = x1 - x0;
  return (
    `M${f(x0)} ${y(top)}C${f(x0 + span * 0.33)} ${y(top - 2.4)} ${f(x0 + span * 0.67)} ${y(top - 2.6)} ${f(x1)} ${y(top - 1.3)}` +
    `L${f(x1)} ${f(c)}C${f(x1)} ${f(c + h)} ${f(x1 - r + h)} ${f(bottom)} ${f(x1 - r)} ${f(bottom)}` +
    `L${f(x0 + r)} ${f(bottom)}C${f(x0 + r - h)} ${f(bottom)} ${f(x0)} ${f(c + h)} ${f(x0)} ${f(c)}Z`
  );
}

/**
 * 80 × 80 mm, owner design of 2026-12-07 (the print partners get the same file): a white band on
 * top with a tall „FAHRER KONTAKTIEREN“, then a white panel inside the blue frame with the QR code
 * on the left and, right of a thin divider, the mark and name over a yellow bar, the NFC tap hint
 * (the chip's antenna sits behind this column), the „Handy anhalten“ pill, „Ohne App · anonym“ and
 * the serial number; the dark footer carries the domain and, small, the fixed trust sentence (SC-15).
 */
export function layoutStockSticker(input: StockStickerInput): DecalSpec {
  if (input.format === '80x50') return layoutWide(input);
  const url = `${input.scannerBaseUrl.replace(/\/$/, '')}/s/${input.code}`;
  const domain = new URL(url).host;
  const p: Primitive[] = [];

  // 1. Top band with the headline: Helvetica-Bold stretched upwards reads like a condensed face.
  const bandTop = IN;
  const bandH = 15.2;
  p.push({ kind: 'rect', x: IN, y: bandTop, w: W - 2 * IN, h: bandH, fill: white, radius: 1.2 });
  const tagW = W - 2 * IN - 4;
  const tag = tagW / EM.tagline;
  const stretch = 1.75;
  const capH = tag * 0.718 * stretch;
  p.push({
    kind: 'text',
    x: IN + 2,
    y: bandTop + bandH / 2 + capH / 2,
    size: tag,
    text: 'FAHRER KONTAKTIEREN',
    fill: qrDark,
    bold: true,
    width: tagW,
    stretch,
  });

  // 2. The white panel below a strip of the blue frame.
  const px0 = 4.4;
  const px1 = W - 4.4;
  const pTop = bandTop + bandH + 2.6;
  const pBottom = H - 3.2;
  const pr = 5;
  p.push({
    kind: 'rect',
    x: px0,
    y: pTop,
    w: px1 - px0,
    h: pBottom - pTop,
    fill: white,
    radius: pr,
  });

  // 3. QR code: black on white, no logo over it, ≥ 4 modules of white to the panel edge and divider.
  const modules = qrModules(url);
  const qs = 30;
  const quiet = (4 * qs) / modules.length;
  const footerTop = 67;
  const qx = px0 + quiet + 0.1;
  const qy = pTop + (footerTop - 2.6 - pTop - qs) / 2;
  p.push({ kind: 'qr', x: qx, y: qy, size: qs, modules, fill: qrDark, roundFinders: true });

  // 4. Divider and the right column.
  const divX = qx + qs + quiet + 0.1;
  p.push({ kind: 'rect', x: divX, y: qy - 1, w: 0.35, h: qs + 2, fill: divider });
  const colX = divX + 1.4;
  const colW = px1 - 1.4 - colX;
  const cx = colX + colW / 2;

  // Mark and name, centred in the column, over the yellow bar.
  const mark = 6;
  const size = 4.3;
  const parkW = EM.Park * size;
  const shieldW = EM.Shield * size;
  const left = cx - (mark + 1 + parkW + shieldW) / 2;
  const markY = pTop + 3;
  p.push(...logoPrimitives(left, markY, mark, blue, white));
  const base = markY + mark / 2 + size * 0.359;
  const tx = left + mark + 1;
  p.push({
    kind: 'text',
    x: tx,
    y: base,
    size,
    text: 'Park',
    fill: navy,
    bold: true,
    width: parkW + 0.5,
    align: 'left',
  });
  p.push({
    kind: 'text',
    x: tx + parkW,
    y: base,
    size,
    text: 'Shield',
    fill: blue,
    bold: true,
    width: shieldW + 0.5,
    align: 'left',
  });
  const barY = markY + mark + 1.3;
  p.push({
    kind: 'rect',
    x: colX + 0.6,
    y: barY,
    w: colW - 1.2,
    h: 1.6,
    fill: yellow,
    radius: 0.8,
  });

  // NFC tap waves, „NFC“, the pill, „Ohne App · anonym“ and the serial number.
  const wv = 9;
  p.push({
    kind: 'path',
    x: cx - wv / 2,
    y: barY + 0.6,
    size: wv,
    box: 24,
    d: waves(),
    fill: null,
    stroke: blue,
    strokeWidth: 2.6,
  });
  const nfcBase = barY + 0.6 + wv + 5.2;
  p.push({
    kind: 'text',
    x: colX,
    y: nfcBase,
    size: 7.2,
    text: 'NFC',
    fill: qrDark,
    bold: true,
    width: colW,
  });
  const pillY = nfcBase + 1.6;
  const pillW = Math.min(colW - 1, 28);
  p.push({ kind: 'rect', x: cx - pillW / 2, y: pillY, w: pillW, h: 5, fill: blue, radius: 2.5 });
  p.push({
    kind: 'text',
    x: cx - pillW / 2,
    y: pillY + 2.5 + 2.8 * 0.359,
    size: 2.8,
    text: 'Handy anhalten',
    fill: white,
    bold: true,
    width: pillW,
  });
  const ohneBase = pillY + 5 + 3.4;
  p.push({
    kind: 'text',
    x: colX,
    y: ohneBase,
    size: 2.6,
    text: 'Ohne App · anonym',
    fill: blue,
    bold: true,
    width: colW,
  });
  p.push({
    kind: 'text',
    x: colX,
    y: ohneBase + 3.1,
    size: 2.5,
    text: input.serial,
    fill: qrDark,
    bold: false,
    width: colW,
  });

  // 5. Footer: light stripe, dark band, globe + domain, the fixed trust sentence (small).
  const fp = (dy: number) => panelFooterPath(px0, px1, footerTop, pBottom, pr, dy);
  p.push({ kind: 'path', x: 0, y: 0, size: W, box: W, d: fp(0), fill: lightBlue });
  p.push({ kind: 'path', x: 0, y: 0, size: W, box: W, d: fp(1.3), fill: footerNavy });
  const globe = 4.4;
  const dSize = Math.min(4.3, (px1 - px0 - 8 - globe - 1.5) / boldEm(domain));
  const dW = boldEm(domain) * dSize;
  const gx = (W - (globe + 1.5 + dW)) / 2;
  const dBase = 72.3;
  p.push({
    kind: 'path',
    x: gx,
    y: dBase - dSize * 0.359 - globe / 2,
    size: globe,
    box: 24,
    d: GLOBE,
    fill: null,
    stroke: white,
    strokeWidth: 1.7,
  });
  p.push({
    kind: 'text',
    x: gx + globe + 1.5,
    y: dBase,
    size: dSize,
    text: domain,
    fill: white,
    bold: true,
    width: dW + 0.5,
    align: 'left',
  });
  p.push({
    kind: 'text',
    x: px0 + 3,
    y: 75.2,
    size: 1.5,
    text: FIXED_SENTENCE,
    fill: paleText,
    bold: false,
    width: px1 - px0 - 6,
  });

  return { width: W, height: H, background: blue, primitives: p };
}

/** Height of the landscape variant (80 × 50 mm). */
const H_WIDE = 50;

/**
 * The landscape variant, 80 × 50 mm (2026-12-02): the same elements as the square sticker, the QR
 * code on the left over the full height (≥ 4 modules of white to the frame, the divider and the
 * footer), the mark, „FAHRER KONTAKTIEREN“ and the NFC hint in the right column (the chip's
 * antenna goes behind it), the serial number at the foot of that column and a lower footer.
 */
function layoutWide(input: StockStickerInput): DecalSpec {
  const url = `${input.scannerBaseUrl.replace(/\/$/, '')}/s/${input.code}`;
  const domain = new URL(url).host;
  const H2 = H_WIDE;
  const p: Primitive[] = [];

  p.push({ kind: 'rect', x: IN, y: IN, w: W - 2 * IN, h: H2 - 2 * IN, fill: white, radius: R });

  // QR code: the module grid decides the quiet zone (4 modules to the frame on top and left).
  const modules = qrModules(url);
  const qs = 29.6;
  const quiet = (4 * qs) / modules.length;
  const qx = IN + quiet + 0.1;
  const qy = IN + quiet + 0.1;
  p.push({ kind: 'qr', x: qx, y: qy, size: qs, modules, fill: qrDark, roundFinders: true });

  // Divider, then the right column.
  const divX = qx + qs + quiet + 0.1;
  p.push({ kind: 'rect', x: divX, y: 7, w: 0.35, h: 29, fill: divider });
  const colX = divX + 1.4;
  const colW = W - IN - 1.4 - colX;
  const cx = colX + colW / 2;

  // Mark and name, centred in the column.
  const mark = 6;
  const size = 4.8;
  const parkW = EM.Park * size;
  const shieldW = EM.Shield * size;
  const left = cx - (mark + 1.2 + parkW + shieldW) / 2;
  p.push(...logoPrimitives(left, 5, mark, blue, white));
  const base = 5 + mark / 2 + size * 0.359;
  const tx = left + mark + 1.2;
  p.push({
    kind: 'text',
    x: tx,
    y: base,
    size,
    text: 'Park',
    fill: navy,
    bold: true,
    width: parkW + 0.5,
    align: 'left',
  });
  p.push({
    kind: 'text',
    x: tx + parkW,
    y: base,
    size,
    text: 'Shield',
    fill: blue,
    bold: true,
    width: shieldW + 0.5,
    align: 'left',
  });
  p.push({
    kind: 'text',
    x: colX,
    y: 14.6,
    size: 2.3,
    text: 'FAHRER KONTAKTIEREN',
    fill: navy,
    bold: true,
    width: colW,
  });

  // NFC: tap waves, „NFC“, the „Handy anhalten“ pill, „Ohne App · anonym“.
  p.push({
    kind: 'path',
    x: cx - 3.5,
    y: 14.4,
    size: 7,
    box: 24,
    d: waves(),
    fill: null,
    stroke: blue,
    strokeWidth: 2.4,
  });
  p.push({
    kind: 'text',
    x: colX,
    y: 25.8,
    size: 5.2,
    text: 'NFC',
    fill: navy,
    bold: true,
    width: colW,
  });
  const pillW = 22;
  p.push({ kind: 'rect', x: cx - pillW / 2, y: 27.3, w: pillW, h: 4.4, fill: blue, radius: 2.2 });
  p.push({
    kind: 'text',
    x: cx - pillW / 2,
    y: 27.3 + 2.2 + 2.4 * 0.359,
    size: 2.4,
    text: 'Handy anhalten',
    fill: white,
    bold: true,
    width: pillW,
  });
  p.push({
    kind: 'text',
    x: colX,
    y: 34.7,
    size: 2.1,
    text: 'Ohne App · anonym',
    fill: blue,
    bold: true,
    width: colW,
  });
  p.push({
    kind: 'text',
    x: colX,
    y: 37.6,
    size: 2.1,
    text: input.serial,
    fill: navy,
    bold: false,
    width: colW,
  });

  // Footer: light stripe, dark band, globe + domain, the fixed trust sentence.
  const top = 41.8;
  p.push({ kind: 'path', x: 0, y: 0, size: W, box: W, d: footerPath(0, top, H2), fill: lightBlue });
  p.push({
    kind: 'path',
    x: 0,
    y: 0,
    size: W,
    box: W,
    d: footerPath(1.2, top, H2),
    fill: footerNavy,
  });
  const globe = 3.4;
  const dSize = Math.min(3.2, (W - 2 * IN - 8 - globe - 1.2) / boldEm(domain));
  const dW = boldEm(domain) * dSize;
  const gx = (W - (globe + 1.2 + dW)) / 2;
  const dBase = 44.3;
  p.push({
    kind: 'path',
    x: gx,
    y: dBase - dSize * 0.359 - globe / 2,
    size: globe,
    box: 24,
    d: GLOBE,
    fill: null,
    stroke: white,
    strokeWidth: 1.7,
  });
  p.push({
    kind: 'text',
    x: gx + globe + 1.2,
    y: dBase,
    size: dSize,
    text: domain,
    fill: white,
    bold: true,
    width: dW + 0.5,
    align: 'left',
  });
  p.push({
    kind: 'text',
    x: IN + 3,
    y: 46.5,
    size: 1.6,
    text: FIXED_SENTENCE,
    fill: paleText,
    bold: false,
    width: W - 2 * IN - 6,
  });

  return { width: W, height: H2, background: blue, primitives: p };
}
