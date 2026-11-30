// Google Play store graphics (2026-11-30, docs/store-listing.md):
//   node scripts/play-store-assets.mjs <screenshot.jpg> …
// - apps/mobile/assets/store/play-feature-1024x500.png: the feature graphic (brand mark, name, subtitle)
// - apps/mobile/assets/store/play-screens/<name>.png: each iPhone screenshot widened with its own background
//   colour to Play's 9:16 (1290 × 2796 becomes 1573 × 2796).
import { mkdirSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'apps/mobile/assets/store');
const fonts = join(root, 'apps/api/assets/fonts');
mkdirSync(join(out, 'play-screens'), { recursive: true });

// The official mark (apps/web/lib/brand-mark.ts), on a 32 × 32 grid.
const mark = (
  size,
) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient></defs>
<path d="M16 2 4 6.5v8.6C4 22.4 9.1 28.2 16 30c6.9-1.8 12-7.6 12-14.9V6.5L16 2Z" fill="url(#g)"/>
<rect x="10" y="10" width="5" height="5" rx="1" fill="#fff"/><rect x="17" y="10" width="5" height="5" rx="1" fill="#facc15"/>
<rect x="10" y="17" width="5" height="5" rx="1" fill="#fff"/><rect x="17.5" y="17.5" width="2" height="2" fill="#fff"/>
<rect x="20.5" y="20.5" width="2" height="2" fill="#fff"/></svg>`;

const text = (t, font, size, color) =>
  sharp({
    text: {
      text: `<span foreground="${color}">${t}</span>`,
      font: `Plus Jakarta Sans ${font.includes('ExtraBold') ? 'ExtraBold' : 'Bold'} ${size}`,
      fontfile: join(fonts, font),
      rgba: true,
      dpi: 72,
    },
  })
    .png()
    .toBuffer();

const W = 1024;
const H = 500;
const background = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#050b1a"/>
<stop offset="0.55" stop-color="#0a1430"/><stop offset="1" stop-color="#172554"/></linearGradient></defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<circle cx="930" cy="40" r="190" fill="#2563eb" fill-opacity="0.22"/>
<path d="M0 410 C 260 370 520 365 760 392 S 980 420 1024 396" fill="none" stroke="#2563eb" stroke-width="7"/>
<path d="M0 432 C 280 400 540 398 790 418 S 990 436 1024 420" fill="none" stroke="#2563eb" stroke-opacity="0.35" stroke-width="4"/>
</svg>`);

const name = await text('ParkShield', 'PlusJakartaSans_800ExtraBold.ttf', 92, '#ffffff');
const sub = await text('Erreichbar ohne Handynummer', 'PlusJakartaSans_700Bold.ttf', 40, '#cbd5e1');
const line = await text(
  'QR-Aufkleber · Warnung in der App · Nummer bleibt privat',
  'PlusJakartaSans_700Bold.ttf',
  21,
  '#93c5fd',
);
const logo = await sharp(Buffer.from(mark(240)))
  .png()
  .toBuffer();

await sharp(background)
  .composite([
    { input: logo, left: 64, top: 108 },
    { input: name, left: 340, top: 118 },
    { input: sub, left: 344, top: 238 },
    { input: line, left: 346, top: 300 },
  ])
  .png()
  .toFile(join(out, 'play-feature-1024x500.png'));
console.log('play-feature-1024x500.png');

for (const file of process.argv.slice(2)) {
  const img = sharp(file);
  const { width, height } = await img.metadata();
  const { data } = await sharp(file)
    .extract({ left: 2, top: Math.round(height / 2), width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const [r, g, b] = data;
  // Play's phone screenshots must be 9:16 (Console, 2026-11-30): widen to height × 9 / 16.
  const target = Math.max(width, Math.round((height * 9) / 16));
  const pad = target - width;
  await img
    .extend({ left: Math.floor(pad / 2), right: Math.ceil(pad / 2), background: { r, g, b } })
    .png()
    .toFile(join(out, 'play-screens', `${basename(file, extname(file))}.png`));
  console.log(`${basename(file)}: ${width}×${height} → ${target}×${height}`);
}
