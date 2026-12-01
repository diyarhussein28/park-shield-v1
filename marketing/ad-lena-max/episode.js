// Shared helpers of the episode videos: timing, walk cycles, subtitles, phone inserts, end card, render loop.
// Needs art.js first; window.TL (out/timeline.json) is set by the renderer before init().
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x) => {
  x = clamp(x);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
};
const back = (x) => {
  x = clamp(x);
  const c = 1.7;
  return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2);
};
const lerp = (a, b, x) => a + (b - a) * clamp(x);
let TL, EV;
const L = (o) => person({ who: 'lena', ...o });
const M = (o) => person({ who: 'max', ...o });

const level = (who, t) => {
  const v = TL.levels[who];
  const i = Math.floor(t * TL.fps);
  return v && i >= 0 && i < v.length ? v[i] : 0;
};
const blinkAt = (t, seed) => (t + seed) % 3.3 < 0.12;
const sceneAt = (t) => {
  let cur = TL.cuts[0];
  for (const c of TL.cuts) if (t >= c.t) cur = c;
  const i = TL.cuts.indexOf(cur);
  const end = i + 1 < TL.cuts.length ? TL.cuts[i + 1].t : TL.duration;
  return { id: cur.scene, t0: cur.t, t1: end, local: t - cur.t };
};

function walkPose(phase, run = false) {
  const s = Math.sin(phase);
  if (run)
    return {
      la: [25 * s, -40 * s + 20],
      ra: [-25 * s, 40 * s - 20],
      ll: [28 * s, 28 * s - 18 * Math.max(0, -s)],
      rl: [-28 * s, -28 * s - 18 * Math.max(0, s)],
    };
  return {
    la: [-8 + 10 * s, -4 + 14 * s],
    ra: [8 + 10 * s, 4 + 14 * s],
    ll: [16 * s, 16 * s - 8 * Math.max(0, -s)],
    rl: [-16 * s, -16 * s - 8 * Math.max(0, s)],
  };
}

function subtitle(t) {
  const ln = TL.lines.find((l) => t >= l.t0 - 0.05 && t <= l.t1 + 0.35);
  if (!ln || ln.who === 'sprecher') return '';
  const lines = wrap(`„${ln.text}“`, 26);
  const h = lines.length * 66 + 98;
  const y0 = 1600 - h;
  const a = clamp((t - ln.t0 + 0.05) / 0.12);
  let s = `<g opacity="${a}"><rect x="80" y="${y0}" width="920" height="${h}" rx="28" fill="#0b1020" opacity="0.82"/>`;
  s += `<text x="540" y="${y0 + 52}" text-anchor="middle" font-size="32" font-weight="800" fill="${C.yellow}">${esc(ln.name)}</text>`;
  lines.forEach(
    (l, i) =>
      (s += `<text x="540" y="${y0 + 118 + i * 66}" text-anchor="middle" font-size="54" font-weight="800" fill="#fff">${esc(l)}</text>`),
  );
  return s + '</g>';
}
function caption(text, a) {
  if (a <= 0) return '';
  const fs = Math.min(48, 920 / (text.length * 0.5625)); // shrink long captions to fit 1080 px
  const w = text.length * fs * 0.5625 + 90;
  return `<g opacity="${a}" transform="translate(540 ${330 - 30 * (1 - a)})"><rect x="${-w / 2}" y="-52" width="${w}" height="96" rx="48" fill="${C.yellow}"/><text y="${fs / 4}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="#0b1020">${esc(text)}</text></g>`;
}
const badge = `<g transform="translate(880 64)"><rect width="164" height="50" rx="10" fill="#fff" opacity="0.9"/><text x="82" y="34" text-anchor="middle" font-size="24" font-weight="800" fill="#0b1020">KI-generiert</text></g>`;
const cam = (inner, sc, cx = 540, cy = 960, dx = 0, dy = 0) =>
  `<g transform="translate(${cx + dx} ${cy + dy}) scale(${sc}) translate(${-cx} ${-cy})">${inner}</g>`;

function phoneHand(x, y, rot, text) {
  return `<g transform="translate(${x} ${y}) rotate(${rot})">
    <path d="M-60 260 C-80 120 -60 40 0 30 C70 20 100 120 90 300Z" fill="${C.skin}" stroke="${INK}" stroke-width="6"/>
    <rect x="-120" y="-250" width="240" height="440" rx="34" fill="#111827" stroke="${INK}" stroke-width="6"/>
    ${placeholderScreen(-102, -228, 204, 396, text, 28)}
    <ellipse cx="-70" cy="60" rx="26" ry="40" fill="${C.skin}" stroke="${INK}" stroke-width="5"/>
  </g>`;
}

function sInsert(t, text, sub, cap, tap) {
  let s = `<rect width="1080" height="1920" fill="#dbeafe"/><circle cx="540" cy="900" r="700" fill="#bfdbfe"/>`;
  const p = back(t / 0.45);
  s += `<g transform="translate(0 ${400 * (1 - p)})">${bigPhone(text, sub)}</g>`;
  if (tap != null && t > tap && t < tap + 0.6) {
    const k = (t - tap) / 0.6;
    s += `<circle cx="540" cy="1250" r="${30 + 90 * k}" fill="none" stroke="${C.yellow}" stroke-width="10" opacity="${1 - k}"/>`;
  }
  s += caption(cap, ease((t - 0.3) / 0.3));
  return s;
}

function sEnd(t) {
  let s = `<rect width="1080" height="1920" fill="#0b1a4a"/><radialGradient id="eg" cx="0.5" cy="0.35" r="0.7"><stop offset="0" stop-color="#1d4ed8" stop-opacity="0.8"/><stop offset="1" stop-color="#0b1a4a" stop-opacity="0"/></radialGradient><rect width="1080" height="1920" fill="url(#eg)"/>`;
  const a = back(t / 0.5);
  s += `<g transform="translate(540 560) scale(${a}) rotate(${-4 * (1 - a)}) translate(-200 -200)"><rect x="-10" y="-10" width="420" height="420" rx="24" fill="#000" opacity="0.3"/><image href="${STICKER}" width="400" height="400"/></g>`;
  const b = ease((t - 0.3) / 0.4);
  s += `<g opacity="${b}" transform="translate(0 ${30 * (1 - b)})">${shield(540, 900, 3.2, '#fff')}<text x="540" y="1090" text-anchor="middle" font-size="96" font-weight="800" fill="#fff">ParkShield</text></g>`;
  const c = ease((t - 0.8) / 0.4);
  s += `<g opacity="${c}" transform="translate(0 ${30 * (1 - c)})"><text x="540" y="1200" text-anchor="middle" font-size="52" font-weight="800" fill="#fff">Erreichbar –</text><text x="540" y="1270" text-anchor="middle" font-size="52" font-weight="800" fill="${C.yellow}">ohne deine Nummer zu teilen.</text></g>`;
  const d = back((t - 1.6) / 0.4);
  s += `<g transform="translate(540 1382) scale(${d})"><rect x="-210" y="-42" width="420" height="84" rx="42" fill="#fff"/><text y="14" text-anchor="middle" font-size="44" font-weight="800" fill="#0b1a4a">park-shield.de</text></g>`;
  return s;
}

window.init = () => {
  TL = window.TL;
  EV = TL.events;
  return true;
};
// window.SCENES maps every scene id of the timeline's cuts to a function of the scene's local time.
window.render = (t) => {
  const sc = sceneAt(t);
  let s = DEFS + window.SCENES[sc.id](sc.local);
  // short flash at every cut
  const k = sc.local < 0.12 && sc.t0 > 0 ? 1 - sc.local / 0.12 : 0;
  if (k > 0) s += `<rect width="1080" height="1920" fill="#fff" opacity="${0.35 * k}"/>`;
  s += subtitle(t) + badge;
  document.getElementById('stage').innerHTML = s;
};
