// Ad images for Google Ads app campaigns and Apple Ads (2026-12-16):
//   node scripts/ad-assets.mjs
// Renders landscape (1200 × 628), square (1200 × 1200) and portrait (1200 × 1500) PNGs into
// apps/mobile/assets/store/ads/ from the Play phone screenshots (apps/mobile/assets/store/play-screens/,
// made by scripts/play-store-assets.mjs, git-ignored) and the sticker artwork. Every claim on an image
// must be true of the app: no number is shared, the finder needs no app, the reply shows live, 19,99 €/year.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const store = join(root, 'apps/mobile/assets/store');
const out = join(store, 'ads');
mkdirSync(out, { recursive: true });

// Data URLs: a page set with setContent() is about:blank, which may not load file:// URLs.
const data = (p, type) => `data:${type};base64,${readFileSync(p).toString('base64')}`;
const font = (f) => data(join(root, 'apps/api/assets/fonts', f), 'font/ttf');
const screen = (n) => data(join(store, 'play-screens', n), 'image/png');
const sticker = readFileSync(join(root, 'apps/web/public/images/sticker-nfc.svg'), 'utf8').replace(
  'aria-hidden="true" ',
  '',
);

// The official mark (apps/web/lib/brand-mark.ts), on a 32 × 32 grid.
const mark = `<svg viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b82f6"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient></defs>
<path d="M16 2 4 6.5v8.6C4 22.4 9.1 28.2 16 30c6.9-1.8 12-7.6 12-14.9V6.5L16 2Z" fill="url(#g)"/>
<rect x="10" y="10" width="5" height="5" rx="1" fill="#fff"/><rect x="17" y="10" width="5" height="5" rx="1" fill="#facc15"/>
<rect x="10" y="17" width="5" height="5" rx="1" fill="#fff"/><rect x="17.5" y="17.5" width="2" height="2" fill="#fff"/>
<rect x="20.5" y="20.5" width="2" height="2" fill="#fff"/></svg>`;

const base = `
@font-face { font-family: PJS; font-weight: 700; src: url(${font('PlusJakartaSans_700Bold.ttf')}); }
@font-face { font-family: PJS; font-weight: 800; src: url(${font('PlusJakartaSans_800ExtraBold.ttf')}); }
* { box-sizing: border-box; margin: 0; }
body { font-family: PJS, sans-serif; color: #fff; overflow: hidden;
  background: radial-gradient(120% 90% at 85% 10%, #1e3a8a 0%, #0a1430 45%, #050b1a 100%); }
.stage { position: relative; width: 100vw; height: 100vh; overflow: hidden; }
.glow { position: absolute; border-radius: 50%; background: #2563eb; filter: blur(80px); opacity: .35; }
.brand { display: flex; align-items: center; gap: 14px; font-weight: 800; letter-spacing: -.5px; }
.brand svg { display: block; }
.brand b { color: #60a5fa; font-weight: 800; }
h1 { font-weight: 800; letter-spacing: -1.5px; line-height: 1.02; }
h1 em { font-style: normal; color: #facc15; }
p.sub { color: #cbd5e1; font-weight: 700; line-height: 1.3; }
ul { list-style: none; padding: 0; }
li { display: flex; align-items: center; gap: 14px; font-weight: 700; color: #e2e8f0; }
li i { flex: none; display: grid; place-items: center; border-radius: 50%; background: #facc15; color: #0a1430; font-style: normal; font-weight: 800; }
.phone { position: absolute; border-radius: 54px; background: #0b1120; padding: 14px;
  box-shadow: 0 40px 80px rgba(0,0,0,.55), 0 0 0 2px #334155 inset; }
.phone img { display: block; width: 100%; border-radius: 42px; }
.sticker { position: absolute; border-radius: 18px; overflow: hidden; background: #fff;
  box-shadow: 0 30px 60px rgba(0,0,0,.5); transform: rotate(-8deg); }
.sticker svg { display: block; width: 100%; height: 100%; }
.price { position: absolute; background: #facc15; color: #0a1430; font-weight: 800; border-radius: 999px;
  box-shadow: 0 16px 30px rgba(0,0,0,.35); }
.price small { font-weight: 700; opacity: .8; }
.cta { display: inline-block; background: #2563eb; color: #fff; font-weight: 800; border-radius: 999px; }
`;

const brand = (size) =>
  `<div class="brand" style="font-size:${size}px">${mark.replace('<svg', `<svg width="${size * 1.25}" height="${size * 1.25}"`)}<span>Park<b>Shield</b></span></div>`;
const bullets = (items, size) =>
  `<ul>${items.map((t) => `<li style="font-size:${size}px;margin-top:${size * 0.7}px"><i style="width:${size * 1.4}px;height:${size * 1.4}px;font-size:${size * 0.8}px">✓</i>${t}</li>`).join('')}</ul>`;

/** Two messages: A = the problem (blocked, someone wants to reach you), B = privacy (number stays private). */
const copy = {
  a: {
    title: 'Zugeparkt?<br><em>Halter erreichen.</em>',
    sub: 'QR-Aufkleber an die Scheibe – Warnung kommt sofort aufs Handy.',
    bullets: ['Ohne Handynummer', 'Antwort live: „Ich komme“', 'Finder braucht keine App'],
    screen: '2-warnung.png',
  },
  b: {
    title: 'Erreichbar.<br><em>Nummer bleibt privat.</em>',
    sub: 'Niemand sieht Ihre Nummer, Ihren Namen oder Ihr Kennzeichen.',
    bullets: [
      'Server in Deutschland',
      'Kein Tracking, keine Werbung in der App',
      'Aufkleber mit QR & NFC',
    ],
    screen: '1-start.png',
  },
};

const layouts = {
  // 1200 × 628 (1.91:1)
  landscape: (c) => `<div class="stage">
    <div class="glow" style="width:520px;height:520px;right:-80px;top:-160px"></div>
    <div style="position:absolute;left:64px;top:56px;width:640px">
      ${brand(30)}
      <h1 style="font-size:66px;margin-top:34px">${c.title}</h1>
      <p class="sub" style="font-size:24px;margin-top:20px;width:600px">${c.sub}</p>
      ${bullets(c.bullets, 22)}
    </div>
    <div class="phone" style="width:270px;right:150px;top:46px;transform:rotate(4deg)"><img src="${screen(c.screen)}"></div>
    <div class="sticker" style="width:170px;height:170px;right:46px;top:370px">${sticker}</div>
    <div class="price" style="right:330px;bottom:26px;padding:12px 22px;font-size:22px">19,99 € <small>/ Jahr</small></div>
  </div>`,
  // 1200 × 1200 (1:1)
  square: (c) => `<div class="stage">
    <div class="glow" style="width:700px;height:700px;right:-200px;top:-260px"></div>
    <div style="position:absolute;left:80px;top:76px;width:1040px">
      ${brand(38)}
      <h1 style="font-size:92px;margin-top:40px">${c.title}</h1>
      <p class="sub" style="font-size:32px;margin-top:24px;width:620px">${c.sub}</p>
      ${bullets(c.bullets, 30)}
    </div>
    <div class="phone" style="width:400px;right:70px;top:520px;transform:rotate(5deg)"><img src="${screen(c.screen)}"></div>
    <div class="sticker" style="width:230px;height:230px;left:90px;bottom:120px">${sticker}</div>
    <div class="price" style="left:360px;bottom:150px;padding:16px 30px;font-size:34px">19,99 € <small>/ Jahr</small></div>
  </div>`,
  // 1200 × 1500 (4:5)
  portrait: (c) => `<div class="stage">
    <div class="glow" style="width:800px;height:800px;right:-260px;top:-300px"></div>
    <div style="position:absolute;left:80px;top:86px;width:1040px">
      ${brand(40)}
      <h1 style="font-size:100px;margin-top:44px">${c.title}</h1>
      <p class="sub" style="font-size:34px;margin-top:26px;width:700px">${c.sub}</p>
      ${bullets(c.bullets, 32)}
    </div>
    <div class="phone" style="width:450px;right:80px;top:700px;transform:rotate(5deg)"><img src="${screen(c.screen)}"></div>
    <div class="sticker" style="width:260px;height:260px;left:100px;bottom:170px">${sticker}</div>
    <div class="price" style="left:100px;bottom:80px;padding:18px 34px;font-size:38px">19,99 € <small>/ Jahr inkl. MwSt.</small></div>
  </div>`,
};
const sizes = { landscape: [1200, 628], square: [1200, 1200], portrait: [1200, 1500] };

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [key, c] of Object.entries(copy)) {
  for (const [layout, [w, h]] of Object.entries(sizes)) {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(
      `<!doctype html><html lang="de"><head><style>${base}</style></head><body>${layouts[layout](c)}</body></html>`,
      { waitUntil: 'load' },
    );
    await page.evaluate(() => document.fonts.ready);
    const file = join(out, `${key}-${layout}-${w}x${h}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  }
}
await browser.close();
