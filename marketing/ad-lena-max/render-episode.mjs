// Renders an episode's scene.html frame by frame with Playwright's Chromium and encodes it with ffmpeg.
//
//   node render-episode.mjs ep1 --still 3.2,18   writes ep1/out/stills/<t>.png for a quick look
//   node render-episode.mjs ep1                  writes ep1/out/<timeline.output> (1080 × 1920, 30 fps, H.264 + AAC)
//
// Needs <ep>/out/timeline.json and <ep>/out/final.wav (python3 <ep>/mix.py) and the env var FFMPEG for the video.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const here = join(dirname(fileURLToPath(import.meta.url)), process.argv[2] ?? '');
const out = join(here, 'out');
const tl = JSON.parse(readFileSync(join(out, 'timeline.json'), 'utf8'));
const args = process.argv.slice(3);

const browser = await chromium.launch({
  args: [
    '--allow-file-access-from-files',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
  ],
});
const page = await browser.newPage({
  viewport: { width: 1080, height: 1920 },
  deviceScaleFactor: 1,
});
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(pathToFileURL(join(here, 'scene.html')).href);
// module scripts (the 3D episode) define init/render a moment after load
await page.waitForFunction(
  () =>
    typeof window.init === 'function' &&
    (!document.querySelector('script[type=module]') || window.ready3d),
);
await page.evaluate((t) => (window.TL = t), tl);
await page.evaluate(() => document.fonts.ready);
await page.evaluate(() => window.init());
// warm the image cache (the sticker) once
await page.evaluate(() => window.render(28));
await page.waitForTimeout(300);

const stage = page.locator('#stage');
const frameAt = async (t, type = 'jpeg') => {
  await page.evaluate((x) => window.render(x), t);
  return stage.screenshot(type === 'png' ? { type: 'png' } : { type: 'jpeg', quality: 92 });
};

if (args[0] === '--still') {
  mkdirSync(join(out, 'stills'), { recursive: true });
  for (const t of args[1].split(',').map(Number)) {
    writeFileSync(join(out, 'stills', `${t.toFixed(2)}.png`), await frameAt(t, 'png'));
    console.log('still', t);
  }
} else {
  const ffmpeg = process.env.FFMPEG;
  if (!ffmpeg) throw new Error('Set FFMPEG to the path of an ffmpeg binary.');
  const frames = Math.round(tl.duration * tl.fps);
  const mp4 = join(out, tl.output);
  const ff = spawn(
    ffmpeg,
    [
      '-y',
      '-v',
      'error',
      '-f',
      'image2pipe',
      '-framerate',
      String(tl.fps),
      '-c:v',
      'mjpeg',
      '-i',
      '-',
      '-i',
      join(out, 'final.wav'),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '19',
      '-pix_fmt',
      'yuv420p',
      '-r',
      String(tl.fps),
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-shortest',
      '-movflags',
      '+faststart',
      mp4,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const done = new Promise((res, rej) =>
    ff.on('close', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg ${c}`)))),
  );
  const t0 = Date.now();
  for (let i = 0; i < frames; i++) {
    const buf = await frameAt(i / tl.fps);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % 150 === 0)
      console.log(`frame ${i}/${frames} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
  ff.stdin.end();
  await done;
  console.log('wrote', mp4);
}
await browser.close();
