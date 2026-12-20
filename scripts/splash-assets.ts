// Renders the native splash image of the app (apps/mobile/assets/splash-shield.png): the real ParkShield
// shield with the QR finder squares from apps/web/lib/brand-mark.ts, on a transparent background.
// The app's animated intro (apps/mobile/src/components/intro.tsx) draws the same mark on a 32-unit grid
// at 150 pt, centred, so the whole 32 × 32 grid is rendered (not cropped to the shield) and the splash
// plugin shows it at imageWidth 150: same size and position, a seamless hand-over. 1024 px = 6.8 px/pt.
//   node --import tsx scripts/splash-assets.ts
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { markSvgBody } from '../apps/web/lib/brand-mark.ts';
import { ROOT } from './lib/paths.ts';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="1024" height="1024">${markSvgBody('s')}</svg>`;
const png = await sharp(Buffer.from(svg), { density: 72 }).resize(1024, 1024).png().toBuffer();
writeFileSync(join(ROOT, 'apps/mobile/assets/splash-shield.png'), png);
console.log('apps/mobile/assets/splash-shield.png');
