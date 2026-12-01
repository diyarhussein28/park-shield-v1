// Renders the storyboard frames of storyboard.html to out/frames/<id>.png and one sheet per episode.
//   node render.mjs            all frames + sheets
//   node render.mjs e1a cast   only these frames
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'out');
mkdirSync(join(out, 'frames'), { recursive: true });

const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({
  viewport: { width: 1080, height: 1920 },
  deviceScaleFactor: 1,
});
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(pathToFileURL(join(here, 'storyboard.html')).href);
await page.evaluate(() => document.fonts.ready);
const all = await page.evaluate(() => window.FRAME_IDS);
const ids = process.argv.length > 2 ? process.argv.slice(2) : all;
const svg = page.locator('#frame');
for (const id of ids) {
  await page.evaluate((x) => window.draw(x), id);
  await svg.screenshot({ path: join(out, 'frames', `${id}.png`) });
  console.log('frame', id);
}

if (process.argv.length <= 2) {
  // one sheet per episode: 4 frames side by side at half size, with a title bar
  const titles = {
    e1: 'Folge 1 – „Licht an“',
    e2: 'Folge 2 – „Zugeparkt“',
    e3: 'Folge 3 – „Fenster offen“ (Foto-Funktion)',
    e4: 'Folge 4 – „Bin gleich zurück“',
  };
  for (const [ep, title] of Object.entries(titles)) {
    const imgs = ['a', 'b', 'c', 'd'].map((k) => `frames/${ep}${k}.png`);
    const sheet = await browser.newPage({
      viewport: { width: 2220, height: 1110 },
      deviceScaleFactor: 1,
    });
    const html = join(out, `sheet-${ep}.html`);
    writeFileSync(
      html,
      `<html><body style="margin:0;background:#0b1020;font-family:Jakarta,sans-serif">
        <div style="height:110px;display:flex;align-items:center;padding:0 40px;color:#fff;font:800 48px sans-serif">${title}</div>
        <div style="display:flex;gap:20px;padding:0 40px">${imgs.map((s) => `<img src="${s}" style="width:525px;height:933px;border-radius:18px">`).join('')}</div>
      </body></html>`,
    );
    await sheet.goto(pathToFileURL(html).href);
    await sheet.screenshot({ path: join(out, `sheet-${ep}.png`) });
    await sheet.close();
    rmSync(html);
    console.log('sheet', ep);
  }
}
await browser.close();
