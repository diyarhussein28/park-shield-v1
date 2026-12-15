// Renders the sample decals shown on the landing page with the real decal layout (US-04 redesign).
//   npx tsx scripts/landing-decals.ts
// The QR codes point at the home page, so scanning the picture never hits a real scanner page.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { layoutDecal } from '../apps/api/src/decal/layout.ts';
import { layoutStockSticker } from '../apps/api/src/decal/stock-sticker.ts';
import { renderSvg } from '../apps/api/src/decal/svg.ts';
import { ROOT } from './lib/paths.ts';

// One design for every decal since 2026-11-29 (`DECAL_DESIGN`), so one sample.
{
  const spec = layoutDecal({
    code: 'BEISPIEL',
    scannerBaseUrl: 'https://park-shield.de',
    product: 'uv_vinyl_sticker',
  });
  // Decorative on the page (aria-hidden), so no role/label and no fixed millimetre size.
  const svg = renderSvg(spec, 'ParkShield')
    .replace(/ width="[\d.]+mm" height="[\d.]+mm" role="img" aria-label="[^"]*"/, '')
    .replace('<svg ', '<svg aria-hidden="true" ');
  writeFileSync(join(ROOT, 'apps', 'web', 'public', 'images', 'decal-classic.svg'), svg);
  // The same sample in the app (design 2026-12-15 §A2): Start shows it with a „MUSTER“ overlay to
  // accounts without a plan. Code BEISPIEL belongs to no vehicle, so a scan shows „not active“.
  await sharp(Buffer.from(svg), { density: 600 })
    .resize(600)
    .png()
    .toFile(join(ROOT, 'apps', 'mobile', 'assets', 'sample-decal.png'));
}

// The printed sticker with QR code and NFC chip (owner design 2026-11-27): the example on the website.
const sticker = renderSvg(
  layoutStockSticker({
    code: 'BEISPIEL',
    scannerBaseUrl: 'https://park-shield.de',
    serial: 'PS-000123',
  }),
  'ParkShield',
)
  .replace(/ width="[\d.]+mm" height="[\d.]+mm" role="img" aria-label="[^"]*"/, '')
  .replace('<svg ', '<svg aria-hidden="true" ');
writeFileSync(join(ROOT, 'apps', 'web', 'public', 'images', 'sticker-nfc.svg'), sticker);
console.log(
  'wrote apps/web/public/images/decal-classic.svg, sticker-nfc.svg and apps/mobile/assets/sample-decal.png',
);
