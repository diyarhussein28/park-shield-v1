// Renders scene.html frame by frame with Playwright's Chromium and encodes the reel with ffmpeg.
//
//   node render.mjs --events          writes out/events.json (times for the sound effects)
//   node render.mjs --still 3.2,18    writes out/stills/<t>.png for a quick look
//   node render.mjs                   writes out/bruno-reel.mp4 (1080 × 1920, 30 fps, H.264 + AAC)
//
// Needs out/timeline.json (voice.py) and the env var FFMPEG (path to an ffmpeg binary) for the video.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'out');
const require = createRequire(import.meta.url);
const QRCode = require('qrcode');

const tl = JSON.parse(readFileSync(join(out, 'timeline.json'), 'utf8'));
const qr = QRCode.create('https://park-shield.de', { errorCorrectionLevel: 'Q' });
const QR = { size: qr.modules.size, data: Array.from(qr.modules.data) };

const args = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1080, height: 1920 },
  deviceScaleFactor: 1,
});
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(pathToFileURL(join(here, 'scene.html')).href);
await page.evaluate(
  ([t, q]) => {
    window.TL = t;
    window.QR = q;
  },
  [tl, QR],
);
await page.evaluate(() => document.fonts.ready);
const events = await page.evaluate(() => window.init());
writeFileSync(join(out, 'events.json'), JSON.stringify(events, null, 2));

const stage = page.locator('#stage');
const frameAt = async (t, type = 'jpeg') => {
  await page.evaluate((x) => window.render(x), t);
  return stage.screenshot(type === 'png' ? { type: 'png' } : { type: 'jpeg', quality: 92 });
};

if (args[0] === '--events') {
  console.log(events);
} else if (args[0] === '--still') {
  mkdirSync(join(out, 'stills'), { recursive: true });
  for (const t of args[1].split(',').map(Number)) {
    writeFileSync(join(out, 'stills', `${t.toFixed(2)}.png`), await frameAt(t, 'png'));
    console.log('still', t);
  }
} else {
  const ffmpeg = process.env.FFMPEG;
  if (!ffmpeg) throw new Error('Set FFMPEG to the path of an ffmpeg binary.');
  const audio = existsSync(join(out, 'final.wav'))
    ? join(out, 'final.wav')
    : join(out, 'voice.wav');
  const frames = Math.round(tl.duration * tl.fps);
  const mp4 = join(out, 'bruno-reel.mp4');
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
      audio,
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
