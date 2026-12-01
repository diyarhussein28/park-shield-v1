// Shared drawing code (characters, cars, places) for the storyboard and the episode videos.
// Storyboard concept frames for the Lena & Max ads (docs: ParkShield-Ad-Scripts-Lena-Max.md).
// Concept art only: every phone screen is a placeholder for the REAL screen recording, and the
// sticker is the real artwork from apps/web/public/images/sticker-nfc.svg.
const STICKER = window.STICKER_URL || '../../apps/web/public/images/sticker-nfc.svg';
const INK = '#1b2236';
const C = {
  blue: '#1d4ed8',
  blueDark: '#1e3a8a',
  blueMid: '#2f5fe0',
  yellow: '#facc15',
  skin: '#f7d6bd',
  skinShade: '#e9b796',
  lenaHair: '#a5693a',
  lenaHairShade: '#7c4a24',
  lenaEye: '#2f9e5b',
  maxHair: '#c9a24c',
  maxHairShade: '#9c7a2c',
  maxEye: '#6c8796',
  jeans: '#2d4f86',
  jeansShade: '#213d6b',
  chinos: '#d8c4a0',
  chinosShade: '#bfa77f',
};
const r = (n) => Math.round(n * 10) / 10;
const rad = (d) => (d * Math.PI) / 180;
const pt = (x, y, len, a) => [x + len * Math.sin(rad(a)), y + len * Math.cos(rad(a))];

// ---------- ParkShield logo (shield with squares), centred at 0,0, ~64 px tall at s = 1
function shield(x, y, s, fill = '#fff', sq = C.blue) {
  return `<g transform="translate(${x} ${y}) scale(${s}) translate(-16 -16)">
    <path d="M16 2 4 6.5v8.6C4 22.4 9.1 28.2 16 30c6.9-1.8 12-7.6 12-14.9V6.5L16 2Z" fill="${fill}" stroke="${INK}" stroke-width="${1.2 / s + 0.4}"/>
    <rect x="10.5" y="10" width="4.6" height="4.6" rx="1" fill="${sq}"/>
    <rect x="16.9" y="10" width="4.6" height="4.6" rx="1" fill="${C.yellow}"/>
    <rect x="10.5" y="16.4" width="4.6" height="4.6" rx="1" fill="${sq}"/>
    <rect x="16.9" y="16.4" width="2.3" height="2.3" rx="0.6" fill="${sq}"/>
  </g>`;
}

// ---------- limbs: thick strokes with an outline, angles absolute (0 = down, 90 = +x)
function limb(x, y, a1, a2, l1, l2, w, fill) {
  const [ex, ey] = pt(x, y, l1, a1);
  const [hx, hy] = pt(ex, ey, l2, a2);
  const d = `M${r(x)} ${r(y)} L${r(ex)} ${r(ey)} L${r(hx)} ${r(hy)}`;
  return {
    svg: `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 8}" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="${d}" fill="none" stroke="${fill}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`,
    hand: [hx, hy],
    elbow: [ex, ey],
  };
}
const hand = ([x, y], extra = '') =>
  `<circle cx="${r(x)}" cy="${r(y)}" r="21" fill="${C.skin}" stroke="${INK}" stroke-width="4"/>${extra}`;
const phoneAt = ([x, y], rot = -10) =>
  `<g transform="translate(${r(x)} ${r(y - 18)}) rotate(${rot})"><rect x="-24" y="-44" width="48" height="84" rx="9" fill="#111827" stroke="${INK}" stroke-width="4"/><rect x="-19" y="-37" width="38" height="68" rx="5" fill="#93c5fd"/></g>`;

// ---------- face
function eye(x, y, iris, mode, lash) {
  if (mode === 'closed')
    return `<path d="M${x - 22} ${y + 2} Q${x} ${y - 18} ${x + 22} ${y + 2}" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>`;
  const big = mode === 'wide' ? 1.12 : 1;
  return `<g>
    <ellipse cx="${x}" cy="${y}" rx="${22 * big}" ry="${28 * big}" fill="#fff" stroke="${INK}" stroke-width="3"/>
    <ellipse cx="${x + 2}" cy="${y + 3}" rx="${16 * big}" ry="${21 * big}" fill="${iris}"/>
    <ellipse cx="${x + 2}" cy="${y + 9}" rx="${14 * big}" ry="${11 * big}" fill="#000" opacity="0.18"/>
    <ellipse cx="${x + 2}" cy="${y + 4}" rx="${8 * big}" ry="${11 * big}" fill="#101624"/>
    <circle cx="${x + 8}" cy="${y - 7}" r="6.5" fill="#fff"/>
    <circle cx="${x - 5}" cy="${y + 12}" r="3" fill="#fff" opacity="0.9"/>
    <path d="M${x - 25} ${y - 18} Q${x} ${y - 36} ${x + 25} ${y - 20}" fill="none" stroke="${INK}" stroke-width="${lash ? 8 : 6}" stroke-linecap="round"/>
    ${lash ? `<path d="M${x + (x > 0 ? 22 : -22)} ${y - 20} l${x > 0 ? 12 : -12} -8" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>` : ''}
  </g>`;
}
function mouth(expr, y) {
  switch (expr) {
    case 'open':
    case 'laugh':
      return `<path d="M-24 ${y - 4} Q0 ${y - 8} 24 ${y - 4} Q20 ${y + 26} 0 ${y + 26} Q-20 ${y + 26} -24 ${y - 4}Z" fill="#8b2a2a" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
              <path d="M-13 ${y + 18} Q0 ${y + 8} 13 ${y + 18} Q8 ${y + 25} 0 ${y + 25} Q-8 ${y + 25} -13 ${y + 18}Z" fill="#f08a8a"/>`;
    case 'small':
      return `<ellipse cx="0" cy="${y + 6}" rx="15" ry="8" fill="#8b2a2a" stroke="${INK}" stroke-width="4"/>`;
    case 'surprised':
      return `<ellipse cx="0" cy="${y + 6}" rx="12" ry="15" fill="#8b2a2a" stroke="${INK}" stroke-width="4"/>`;
    case 'worried':
      return `<path d="M-18 ${y + 8} Q-9 ${y} 0 ${y + 6} Q9 ${y + 12} 18 ${y + 4}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;
    case 'sorry':
      return `<path d="M-20 ${y + 2} Q0 ${y + 14} 20 ${y + 2}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/><path d="M14 ${y - 2} l8 -4" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`;
    default:
      return `<path d="M-22 ${y} Q0 ${y + 20} 22 ${y}" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`;
  }
}
function face(who, expr, blink = false, talk = 0) {
  const hy = -800;
  const iris = who === 'lena' ? C.lenaEye : C.maxEye;
  const lash = who === 'lena';
  let eL = 'open',
    eR = 'open';
  if (expr === 'laugh') eL = eR = 'closed';
  if (expr === 'wink') eR = 'closed';
  if (blink) eL = eR = 'closed';
  if (expr === 'surprised' || expr === 'worried') eL = eR = 'wide';
  const browY = hy - 58;
  const brow =
    expr === 'worried' || expr === 'sorry'
      ? `<path d="M-62 ${browY + 4} L-20 ${browY - 8}" /><path d="M62 ${browY + 4} L20 ${browY - 8}" />`
      : expr === 'surprised'
        ? `<path d="M-62 ${browY - 8} Q-40 ${browY - 22} -18 ${browY - 10}" /><path d="M62 ${browY - 8} Q40 ${browY - 22} 18 ${browY - 10}" />`
        : `<path d="M-62 ${browY} Q-40 ${browY - 12} -18 ${browY - 4}" /><path d="M62 ${browY} Q40 ${browY - 12} 18 ${browY - 4}" />`;
  const browCol = who === 'lena' ? C.lenaHairShade : C.maxHairShade;
  return `
    <path d="M-90 -835 C-94 -760 -62 -702 0 -690 C62 -702 94 -760 90 -835 C88 -905 -88 -905 -90 -835Z" fill="${C.skin}" stroke="${INK}" stroke-width="5"/>
    <path d="M40 -720 C70 -735 88 -770 90 -830 L78 -830 C76 -775 62 -745 40 -720Z" fill="${C.skinShade}" opacity="0.8"/>
    <ellipse cx="-93" cy="-792" rx="13" ry="20" fill="${C.skin}" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="93" cy="-792" rx="13" ry="20" fill="${C.skin}" stroke="${INK}" stroke-width="4"/>
    ${eye(-40, hy, iris, eL, lash)}${eye(40, hy, iris, eR, lash)}
    <g fill="none" stroke="${browCol}" stroke-width="8" stroke-linecap="round">${brow}</g>
    <ellipse cx="-58" cy="-752" rx="17" ry="9" fill="#f47c8a" opacity="0.45"/>
    <ellipse cx="58" cy="-752" rx="17" ry="9" fill="#f47c8a" opacity="0.45"/>
    <path d="M-2 -772 q5 6 0 10" fill="none" stroke="${C.skinShade}" stroke-width="5" stroke-linecap="round"/>
    ${mouth(talk > 0.32 ? 'open' : talk > 0.08 ? 'small' : expr, -738)}`;
}

// ---------- hair
function hairBack(who, swing = 0) {
  if (who === 'lena')
    return `<g transform="rotate(${swing} 20 -930)">
      <path d="M18 -935 C110 -990 150 -900 120 -800 C105 -740 125 -690 150 -660 C90 -680 70 -760 80 -830 C88 -880 60 -905 18 -915Z" fill="${C.lenaHair}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
      <path d="M95 -900 C120 -860 105 -790 112 -735" fill="none" stroke="${C.lenaHairShade}" stroke-width="7" stroke-linecap="round"/>
    </g>
    <circle cx="0" cy="-838" r="102" fill="${C.lenaHair}" stroke="${INK}" stroke-width="5"/>`;
  return `<circle cx="0" cy="-840" r="104" fill="${C.maxHair}" stroke="${INK}" stroke-width="5"/>`;
}
function hairFront(who) {
  if (who === 'lena')
    return `<path d="M-100 -800 C-110 -905 -40 -950 10 -944 C80 -942 112 -890 100 -800 L86 -812 C82 -850 66 -872 48 -872 L36 -896 C18 -872 -14 -862 -38 -872 C-50 -850 -74 -838 -88 -806Z" fill="${C.lenaHair}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
      <path d="M-100 -800 C-104 -760 -96 -720 -84 -700 L-80 -760Z" fill="${C.lenaHair}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M100 -800 C104 -760 96 -720 84 -700 L80 -760Z" fill="${C.lenaHair}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M-50 -920 C-20 -938 30 -936 60 -915" fill="none" stroke="#c98b55" stroke-width="7" stroke-linecap="round" opacity="0.8"/>
      <circle cx="24" cy="-936" r="13" fill="${C.blue}" stroke="${INK}" stroke-width="4"/>`;
  // Max: messy spikes on top, fringe over the forehead
  return `<path d="M-92 -915 L-128 -958 L-74 -952 L-66 -1004 L-26 -968 L0 -1020 L26 -970 L62 -1004 L74 -954 L124 -962 L94 -912Z" fill="${C.maxHair}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M-104 -812 C-118 -900 -70 -966 0 -968 C70 -966 118 -900 104 -812 L96 -846 L80 -820 L68 -866 L46 -836 L28 -878 L8 -844 L-12 -882 L-30 -842 L-52 -874 L-68 -828 L-86 -858Z" fill="${C.maxHair}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M-46 -940 C-16 -956 28 -954 56 -934" fill="none" stroke="#e8c877" stroke-width="7" stroke-linecap="round"/>`;
}

// ---------- poses: [leftArm a1,a2] [rightArm a1,a2] [leftLeg] [rightLeg]
const POSES = {
  stand: { la: [-8, -4], ra: [8, 4], ll: [-3, 0], rl: [3, 0] },
  wave: { la: [-8, -4], ra: [140, 175], ll: [-3, 0], rl: [3, 0] },
  phone: { la: [-12, -6], ra: [18, -150], ll: [-3, 0], rl: [3, 0], phone: 'r' },
  phoneUp: { la: [-12, -6], ra: [40, 175], ll: [-3, 0], rl: [3, 0], phone: 'r' },
  point: { la: [-8, -4], ra: [75, 85], ll: [-3, 0], rl: [3, 0] },
  pointL: { la: [-75, -85], ra: [8, 4], ll: [-3, 0], rl: [3, 0] },
  thumb: { la: [-8, -4], ra: [35, 165], ll: [-3, 0], rl: [3, 0], thumb: true },
  hands: { la: [-25, 160], ra: [25, -160], ll: [-3, 0], rl: [3, 0] },
  run: { la: [30, -40], ra: [-35, 60], ll: [28, -8], rl: [-26, -40] },
  box: { la: [-12, 70], ra: [12, -70], ll: [-3, 0], rl: [3, 0], box: true },
  boxWave: { la: [-10, 75], ra: [140, 175], ll: [-3, 0], rl: [3, 0], boxSide: true },
  umbrella: { la: [-20, 168], ra: [8, 4], ll: [-3, 0], rl: [3, 0], umbrella: 'l' },
  umbrellaWave: { la: [-20, 168], ra: [60, 175], ll: [-3, 0], rl: [3, 0], umbrella: 'l' },
  jacketHead: { la: [-150, -185], ra: [150, 185], ll: [-3, 0], rl: [3, 0], jacket: true },
  coffee: { la: [-12, -150], ra: [8, 4], ll: [-3, 0], rl: [3, 0], coffee: 'l' },
  coffeeShrug: { la: [-12, -150], ra: [60, 140], ll: [-3, 0], rl: [3, 0], coffee: 'l' },
  bread: { la: [-10, -4], ra: [40, 170], ll: [-3, 0], rl: [3, 0], bread: 'l' },
  reach: { la: [-8, -4], ra: [70, 120], ll: [-3, 0], rl: [3, 0] },
};

// winter outfit (episode 5): Lena's puffer jacket quilting and white knit beanie; Max' open beige coat and red scarf
function winterTop(lena) {
  if (lena)
    return `<g stroke="${C.blueDark}" stroke-width="5" fill="none" opacity="0.7"><path d="M-104 -620 Q0 -606 104 -620"/><path d="M-102 -560 Q0 -546 102 -560"/><path d="M-98 -500 Q0 -486 98 -500"/></g>`;
  return `<path d="M-116 -688 C-126 -600 -120 -470 -112 -380 L-46 -380 C-50 -500 -54 -620 -40 -700Z" fill="#d6c3a0" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M116 -688 C126 -600 120 -470 112 -380 L46 -380 C50 -500 54 -620 40 -700Z" fill="#d6c3a0" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M60 -690 C90 -600 92 -480 86 -384" fill="none" stroke="#bfa77f" stroke-width="6"/>
    <path d="M-66 -706 C-40 -676 40 -676 66 -706 C54 -726 -54 -726 -66 -706Z" fill="#dc2626" stroke="${INK}" stroke-width="4"/>
    <path d="M18 -690 C26 -640 30 -600 24 -560 L50 -560 C52 -600 46 -650 40 -692Z" fill="#dc2626" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`;
}
function beanie() {
  return `<path d="M-108 -868 C-108 -990 108 -990 108 -868 Z" fill="#f8fafc" stroke="${INK}" stroke-width="5"/>
    <rect x="-114" y="-892" width="228" height="40" rx="18" fill="#e2e8f0" stroke="${INK}" stroke-width="5"/>
    <g stroke="#cbd5e1" stroke-width="4">${[-80, -50, -20, 10, 40, 70].map((x) => `<path d="M${x} -888 l0 32"/>`).join('')}</g>
    <circle cx="0" cy="-990" r="26" fill="#f8fafc" stroke="${INK}" stroke-width="5"/>`;
}

// person: feet at (x,y), scale s; who = lena|max; pose; expr; flip
function person({
  who,
  x,
  y,
  s = 1,
  pose = 'stand',
  expr = 'smile',
  flip = false,
  swing = 0,
  blink = false,
  talk = 0,
  winter = false,
}) {
  const p = typeof pose === 'string' ? POSES[pose] : pose;
  const lena = who === 'lena';
  const top = !lena && winter ? '#d6c3a0' : C.blue; // Max' winter coat sleeves are beige
  const pants = lena ? C.jeans : C.chinos;
  const shoeCol = lena ? '#ffffff' : '#e5e7eb';
  const sh = lena ? 96 : 108;
  const sy = -668;
  const L = limb(-sh, sy, p.la[0], p.la[1], 150, 138, 46, top);
  const R = limb(sh, sy, p.ra[0], p.ra[1], 150, 138, 46, top);
  const LL = limb(-40, -430, p.ll[0], p.ll[1], 205, 195, 62, pants);
  const RL = limb(40, -430, p.rl[0], p.rl[1], 205, 195, 62, pants);
  const shoe = ([hx, hy], dir) =>
    `<path d="M${r(hx - 30 * dir)} ${r(hy - 14)} Q${r(hx + 46 * dir)} ${r(hy - 22)} ${r(hx + 52 * dir)} ${r(hy + 10)} L${r(hx - 32 * dir)} ${r(hy + 14)}Z" fill="${shoeCol}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><path d="M${r(hx - 30 * dir)} ${r(hy + 8)} L${r(hx + 50 * dir)} ${r(hy + 6)}" stroke="${lena ? C.blue : '#9ca3af'}" stroke-width="5"/>`;
  const torso = lena
    ? `<path d="M-100 -688 C-112 -600 -100 -500 -94 -414 L94 -414 C100 -500 112 -600 100 -688 C60 -706 -60 -706 -100 -688Z" fill="${C.blue}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
       <path d="M30 -700 C70 -700 100 -690 100 -688 C112 -600 100 -500 94 -414 L58 -414 C66 -520 64 -620 30 -700Z" fill="${C.blueDark}" opacity="0.55"/>
       <path d="M0 -690 L0 -416" stroke="${C.blueDark}" stroke-width="5"/>
       <path d="M-94 -440 L94 -440" stroke="${C.blueDark}" stroke-width="6"/>
       ${shield(48, -600, 1.55)}
       <path d="M-62 -700 C-40 -672 40 -672 62 -700 C50 -718 -50 -718 -62 -700Z" fill="#fff" stroke="${INK}" stroke-width="4"/>
       <path d="M-30 -684 C-44 -640 -50 -600 -40 -560 L-14 -566 C-20 -604 -14 -640 -6 -680Z" fill="#fff" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`
    : `<ellipse cx="0" cy="-700" rx="82" ry="34" fill="${C.blueDark}" stroke="${INK}" stroke-width="5"/>
       <path d="M-112 -684 C-122 -600 -112 -500 -104 -420 L104 -420 C112 -500 122 -600 112 -684 C70 -704 -70 -704 -112 -684Z" fill="${C.blue}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
       <path d="M36 -700 C76 -700 110 -690 112 -684 C122 -600 112 -500 104 -420 L64 -420 C72 -520 70 -620 36 -700Z" fill="${C.blueDark}" opacity="0.55"/>
       <rect x="-104" y="-446" width="208" height="30" rx="6" fill="${C.blueMid}" stroke="${INK}" stroke-width="4"/>
       <path d="M-70 -540 L70 -540 L80 -460 L-80 -460Z" fill="${C.blueMid}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
       <path d="M-22 -684 L-26 -610 M22 -684 L26 -610" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
       <circle cx="-26" cy="-606" r="6" fill="#fff"/><circle cx="26" cy="-606" r="6" fill="#fff"/>
       ${shield(0, -588, 1.35)}`;
  const neck = `<rect x="-26" y="-720" width="52" height="40" fill="${C.skinShade}" stroke="${INK}" stroke-width="4"/>`;
  let props = '';
  const LH = L.hand,
    RH = R.hand;
  if (p.phone === 'r') props += phoneAt(RH, pose === 'phoneUp' ? 0 : -14);
  if (p.note === 'r')
    props += `<g transform="translate(${r(RH[0])} ${r(RH[1] - 30)}) rotate(-8)"><rect x="-34" y="-44" width="68" height="80" fill="#fffbea" stroke="${INK}" stroke-width="4"/><path d="M-22 -24 h40 M-22 -8 h44 M-22 8 h30" stroke="#64748b" stroke-width="4"/></g>`;
  if (p.heart === 'r')
    props += `<g transform="translate(${r(RH[0])} ${r(RH[1] - 46)})"><path d="M0 40 C-60 0 -60 -40 -30 -48 C-12 -52 0 -40 0 -28 C0 -40 12 -52 30 -48 C60 -40 60 0 0 40Z" fill="#b45309" stroke="${INK}" stroke-width="5"/><path d="M0 30 C-44 0 -44 -32 -24 -38 C-12 -40 0 -30 0 -20 C0 -30 12 -40 24 -38 C44 -32 44 0 0 30Z" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="6 6"/><text y="-2" text-anchor="middle" font-size="22" font-weight="800" fill="#fff">Danke!</text></g>`;
  if (p.box || p.boxSide) {
    const bx = p.box ? 0 : -120;
    const by = p.box ? -560 : -520;
    props += `<g transform="translate(${bx} ${by})"><rect x="-95" y="-70" width="190" height="140" fill="#c58b4a" stroke="${INK}" stroke-width="5"/><path d="M-95 -20 L95 -20" stroke="#9a6a33" stroke-width="5"/><rect x="-24" y="-70" width="48" height="50" fill="#e7c38f"/></g>`;
  }
  if (p.coffee === 'l')
    props += `<g transform="translate(${r(LH[0])} ${r(LH[1] - 30)})"><path d="M-20 -30 L20 -30 L15 30 L-15 30Z" fill="#fff" stroke="${INK}" stroke-width="4"/><rect x="-23" y="-40" width="46" height="12" rx="4" fill="#3f3f46"/><rect x="-18" y="-6" width="36" height="16" fill="#a16207"/></g>`;
  if (p.bread === 'l')
    props += `<g transform="translate(${r(LH[0] - 10)} ${r(LH[1] + 10)})"><path d="M-36 -20 L36 -20 L30 70 L-30 70Z" fill="#e9d5b0" stroke="${INK}" stroke-width="4"/><ellipse cx="-6" cy="-26" rx="30" ry="14" fill="#c08a43" stroke="${INK}" stroke-width="4"/><ellipse cx="16" cy="-34" rx="10" ry="26" transform="rotate(30 16 -34)" fill="#d49a4d" stroke="${INK}" stroke-width="4"/></g>`;
  let umbrella = '';
  if (p.umbrella === 'l') {
    const [ux, uy] = LH;
    umbrella = `<path d="M${r(ux)} ${r(uy + 40)} L${r(ux)} ${r(uy - 240)}" stroke="${INK}" stroke-width="7"/>
      <path d="M${r(ux - 230)} ${r(uy - 220)} Q${r(ux)} ${r(uy - 420)} ${r(ux + 230)} ${r(uy - 220)} Q${r(ux + 172)} ${r(uy - 245)} ${r(ux + 115)} ${r(uy - 220)} Q${r(ux + 57)} ${r(uy - 245)} ${r(ux)} ${r(uy - 220)} Q${r(ux - 57)} ${r(uy - 245)} ${r(ux - 115)} ${r(uy - 220)} Q${r(ux - 172)} ${r(uy - 245)} ${r(ux - 230)} ${r(uy - 220)}Z" fill="${C.yellow}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>
      <path d="M${r(ux)} ${r(uy - 380)} Q${r(ux - 60)} ${r(uy - 300)} ${r(ux - 57)} ${r(uy - 232)} M${r(ux)} ${r(uy - 380)} Q${r(ux + 60)} ${r(uy - 300)} ${r(ux + 57)} ${r(uy - 232)}" fill="none" stroke="#d4a90a" stroke-width="5"/>`;
  }
  let jacket = '';
  if (p.jacket)
    jacket = `<path d="M-230 -1000 Q0 -1110 230 -1000 L215 -950 Q0 -1040 -215 -950Z" fill="#4b5563" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
  const thumb = p.thumb
    ? `<path d="M${r(RH[0])} ${r(RH[1] - 18)} l0 -26" stroke="${INK}" stroke-width="20" stroke-linecap="round"/><path d="M${r(RH[0])} ${r(RH[1] - 18)} l0 -26" stroke="${C.skin}" stroke-width="12" stroke-linecap="round"/>`
    : '';
  const behind = (a) => a[0] > 100 || a[0] < -100; // raised arms are drawn behind the head? no: in front
  return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})">
    <ellipse cx="0" cy="8" rx="150" ry="24" fill="#000" opacity="0.22"/>
    ${umbrella}
    ${hairBack(who, swing)}
    ${LL.svg}${RL.svg}${shoe(LL.hand, -1)}${shoe(RL.hand, 1)}
    ${neck}${torso}${winter ? winterTop(lena) : ''}
    ${L.svg}${R.svg}
    <g>${face(who, expr, blink, talk)}</g>
    ${hairFront(who)}${winter && lena ? beanie() : ''}
    ${hand(LH)}${hand(RH)}${thumb}
    ${props}${jacket}
  </g>`;
}

// the open tailgate of the car, full of wrapped presents (episode 5)
function trunk() {
  const gift = (x, y, w, h, c, rib) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="${INK}" stroke-width="4"/><path d="M${x + w / 2} ${y} v${h} M${x} ${y + h / 2} h${w}" stroke="${rib}" stroke-width="7"/>`;
  return `<path d="M790 -205 L905 -205 L905 -120 L790 -120Z" fill="#141b2b" stroke="${INK}" stroke-width="5"/>
    ${gift(796, -190, 50, 66, '#dc2626', '#facc15')}${gift(850, -176, 50, 52, '#16a34a', '#fff')}${gift(812, -238, 44, 50, '#2563eb', '#fef08a')}${gift(858, -226, 40, 52, '#facc15', '#dc2626')}
    <path d="M770 -296 L1010 -420 L1030 -390 L800 -270Z" fill="#c7ccd4" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M800 -286 L990 -386" stroke="#9fb7cc" stroke-width="14"/>`;
}

// ---------- car (side view, front on the left), ground at y; no licence plate is ever visible
function car({
  x,
  y,
  s = 1,
  color = '#c7ccd4',
  shade = '#9aa1ab',
  lights = false,
  openRear = false,
  sticker = true,
  flip = false,
  trunkOpen = false,
  note = false,
}) {
  const beam = lights
    ? `<polygon points="20,-160 -620,-330 -620,40 20,-130" fill="url(#beam)"/><circle cx="26" cy="-148" r="120" fill="url(#headGlow)"/>`
    : '';
  const rear = openRear
    ? `<path d="M535 -308 L615 -308 C690 -305 740 -270 790 -205 L535 -205Z" fill="#141b2b" stroke="${INK}" stroke-width="5"/><path d="M540 -214 L780 -214" stroke="#9fb7cc" stroke-width="8"/>`
    : `<path d="M535 -308 L615 -308 C690 -305 740 -270 790 -205 L535 -205Z" fill="url(#glass)" stroke="${INK}" stroke-width="5"/>`;
  return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})">
    <ellipse cx="450" cy="0" rx="470" ry="26" fill="#000" opacity="0.3"/>
    ${beam}
    <path d="M0 -70 L0 -150 C0 -175 20 -185 60 -190 L230 -200 C280 -290 330 -320 420 -322 L620 -322 C700 -320 760 -280 820 -205 L880 -195 C900 -190 905 -170 905 -150 L905 -70 C905 -55 895 -50 880 -50 L25 -50 C10 -50 0 -55 0 -70Z" fill="${color}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M10 -120 L895 -120 L895 -80 L10 -80Z" fill="${shade}" opacity="0.7"/>
    <path d="M250 -205 C295 -280 335 -305 420 -308 L520 -308 L520 -205Z" fill="url(#glass)" stroke="${INK}" stroke-width="5"/>
    ${rear}
    <path d="M527 -308 L527 -205" stroke="${INK}" stroke-width="8"/>
    <path d="M520 -190 L520 -70" stroke="${shade}" stroke-width="5"/>
    <rect x="440" y="-178" width="44" height="10" rx="5" fill="${shade}" stroke="${INK}" stroke-width="3"/>
    <rect x="600" y="-178" width="44" height="10" rx="5" fill="${shade}" stroke="${INK}" stroke-width="3"/>
    ${sticker ? `<image href="${STICKER}" x="268" y="-246" width="34" height="34"/><rect x="268" y="-246" width="34" height="34" fill="none" stroke="${INK}" stroke-width="2"/>` : ''}
    <ellipse cx="22" cy="-150" rx="16" ry="22" fill="${lights ? '#fffbe6' : '#e5e7eb'}" stroke="${INK}" stroke-width="4"/>
    <path d="M893 -175 L905 -175 L905 -130 L893 -130Z" fill="#b91c1c" stroke="${INK}" stroke-width="3"/>
    ${trunkOpen ? trunk() : ''}
    ${note ? `<g transform="translate(300 -214) rotate(${typeof note === 'number' ? note : -6})"><rect x="-26" y="-18" width="52" height="34" fill="#fffbea" stroke="${INK}" stroke-width="3"/><path d="M-16 -6 h30 M-16 4 h24" stroke="#64748b" stroke-width="3"/></g><path d="M250 -205 L345 -232" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>` : ''}
    ${[180, 730].map((wx) => `<g transform="translate(${wx} -50)"><circle r="78" fill="#1f2937" stroke="${INK}" stroke-width="6"/><circle r="44" fill="#9ca3af" stroke="${INK}" stroke-width="4"/><circle r="12" fill="#4b5563"/></g>`).join('')}
  </g>`;
}

// ---------- backgrounds
const DEFS = `<defs>
  <linearGradient id="skyEve" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset="0.6" stop-color="#4c3a8a"/><stop offset="1" stop-color="#f59e8b"/></linearGradient>
  <linearGradient id="skyMorning" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#fde68a"/></linearGradient>
  <linearGradient id="skyRain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#475569"/><stop offset="1" stop-color="#94a3b8"/></linearGradient>
  <linearGradient id="skyDay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#dbeafe"/></linearGradient>
  <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bfe3f7"/><stop offset="1" stop-color="#5b88a8"/></linearGradient>
  <linearGradient id="beam" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#fff7c2" stop-opacity="0.75"/><stop offset="1" stop-color="#fff7c2" stop-opacity="0"/></linearGradient>
  <radialGradient id="headGlow"><stop offset="0" stop-color="#fffbe0" stop-opacity="0.95"/><stop offset="1" stop-color="#fffbe0" stop-opacity="0"/></radialGradient>
  <radialGradient id="lampGlow"><stop offset="0" stop-color="#ffe9a8" stop-opacity="0.8"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>
  <radialGradient id="vignette" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>
  <linearGradient id="windshield" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe8f6"/><stop offset="0.55" stop-color="#7ea6c2"/><stop offset="1" stop-color="#3e5f7a"/></linearGradient>
</defs>`;

function houses(mode) {
  const lit = mode === 'evening';
  const facades =
    mode === 'rain'
      ? ['#8b94a3', '#a3927f', '#7f8f99', '#9b8a96', '#8a9a8a']
      : lit
        ? ['#4a3f6b', '#5b3f5a', '#3f4f6b', '#5a4a6a', '#4b3a5a']
        : ['#f0c987', '#e8a87c', '#b5d0a8', '#f2d7b0', '#d9a3a3'];
  let s = '';
  const widths = [250, 220, 260, 230, 240];
  let x = -40;
  for (let i = 0; i < 5; i++) {
    const w = widths[i];
    const top = 520 + (i % 2) * 70;
    const f = facades[i];
    s += `<path d="M${x} 1360 L${x} ${top} L${x + w / 2} ${top - 130} L${x + w} ${top} L${x + w} 1360Z" fill="${f}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
    s += `<path d="M${x - 10} ${top + 8} L${x + w / 2} ${top - 140} L${x + w + 10} ${top + 8}" fill="none" stroke="${mode === 'evening' ? '#2a2140' : '#7c2d12'}" stroke-width="22" stroke-linejoin="round"/>`;
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 2; col++) {
        const wx = x + 40 + col * (w - 120);
        const wy = top + 60 + row * 170;
        if (wy > 1180) continue;
        const on = lit ? (i + row + col) % 3 !== 0 : false;
        s += `<rect x="${wx}" y="${wy}" width="60" height="96" rx="6" fill="${on ? '#fcd34d' : mode === 'rain' ? '#64748b' : '#7dd3fc'}" stroke="${INK}" stroke-width="4"/><path d="M${wx + 30} ${wy} L${wx + 30} ${wy + 96} M${wx} ${wy + 48} L${wx + 60} ${wy + 48}" stroke="${INK}" stroke-width="3"/>`;
      }
    s += `<rect x="${x + w / 2 - 40}" y="1220" width="80" height="140" rx="8" fill="#5b3a1e" stroke="${INK}" stroke-width="4"/>`;
    x += w;
  }
  return s;
}
function street(mode) {
  const sky = { evening: 'skyEve', morning: 'skyMorning', rain: 'skyRain', day: 'skyDay' }[mode];
  let s = `<rect width="1080" height="1920" fill="url(#${sky})"/>`;
  if (mode === 'evening')
    s +=
      Array.from(
        { length: 26 },
        (_, i) =>
          `<circle cx="${(i * 197) % 1080}" cy="${((i * 113) % 420) + 40}" r="${i % 3 ? 2 : 3.5}" fill="#fff" opacity="0.8"/>`,
      ).join('') +
      `<circle cx="860" cy="200" r="60" fill="#fef3c7"/><circle cx="885" cy="185" r="56" fill="#352f6b"/>`;
  if (mode === 'morning') s += `<circle cx="850" cy="300" r="90" fill="#fde047" opacity="0.9"/>`;
  if (mode === 'rain')
    s += `<g fill="#334155">${[0, 260, 540, 820].map((cx, i) => `<ellipse cx="${cx + 120}" cy="${180 + (i % 2) * 60}" rx="230" ry="90"/>`).join('')}</g><g fill="#1e293b" opacity="0.7">${[100, 500, 900].map((cx) => `<ellipse cx="${cx}" cy="300" rx="200" ry="70"/>`).join('')}</g>`;
  if (mode === 'day')
    s += `<g fill="#fff" opacity="0.9"><ellipse cx="250" cy="220" rx="120" ry="40"/><ellipse cx="320" cy="200" rx="90" ry="45"/><ellipse cx="820" cy="320" rx="140" ry="42"/></g>`;
  s += houses(mode);
  // lamp
  s += `<g transform="translate(980 0)"><rect x="-10" y="760" width="20" height="600" fill="#1f2937"/><path d="M-40 760 L40 760 L28 700 L-28 700Z" fill="#374151" stroke="${INK}" stroke-width="4"/>${mode === 'evening' || mode === 'rain' ? `<circle cx="0" cy="760" r="160" fill="url(#lampGlow)"/>` : ''}</g>`;
  // sidewalk back, road, sidewalk front
  s += `<rect x="0" y="1360" width="1080" height="60" fill="${mode === 'evening' ? '#4b4f6a' : '#b8bcc6'}" stroke="${INK}" stroke-width="4"/>`;
  s += `<rect x="0" y="1420" width="1080" height="210" fill="${mode === 'evening' ? '#2c2f45' : mode === 'rain' ? '#4b5563' : '#6b7280'}"/>`;
  s += `<path d="M0 1525 L1080 1525" stroke="#e5e7eb" stroke-width="8" stroke-dasharray="70 60" opacity="0.6"/>`;
  s += `<rect x="0" y="1630" width="1080" height="290" fill="${mode === 'evening' ? '#555a78' : '#c9ccd3'}"/>`;
  s += Array.from(
    { length: 9 },
    (_, i) =>
      `<path d="M${i * 135} 1630 L${i * 135 - 60} 1920" stroke="${INK}" stroke-width="3" opacity="0.25"/>`,
  ).join('');
  s += `<path d="M0 1630 L1080 1630" stroke="${INK}" stroke-width="6"/>`;
  if (mode === 'rain') s += rainLines();
  return s;
}
function rainLines() {
  let s = '<g stroke="#e0f2fe" stroke-width="4" stroke-linecap="round" opacity="0.55">';
  for (let i = 0; i < 90; i++) {
    const x = (i * 137) % 1100;
    const y = (i * 211) % 1900;
    s += `<path d="M${x} ${y} l-14 46"/>`;
  }
  return s + '</g>';
}

// ---------- interiors
function biergarten() {
  let s = `<rect width="1080" height="1920" fill="url(#skyEve)"/>`;
  s += `<rect x="0" y="900" width="1080" height="1020" fill="#3b2f2a"/>`;
  s += `<g fill="#1f3a2a">${[0, 220, 470, 760, 980].map((cx) => `<ellipse cx="${cx}" cy="780" rx="190" ry="260"/>`).join('')}</g>`;
  // string lights
  s += `<path d="M-20 360 Q270 470 540 380 Q810 300 1100 420" fill="none" stroke="#111" stroke-width="4"/>`;
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const x = -20 + t * 1120;
    const y =
      t < 0.5
        ? 360 + Math.sin(t * 2 * Math.PI) * 70 + t * 40
        : 380 + Math.sin((t - 0.5) * 2 * Math.PI) * -60 + (t - 0.5) * 80;
    s += `<circle cx="${r(x)}" cy="${r(y + 18)}" r="40" fill="url(#lampGlow)"/><circle cx="${r(x)}" cy="${r(y + 18)}" r="12" fill="#fde68a" stroke="${INK}" stroke-width="3"/>`;
  }
  // friends (silhouettes)
  s += `<g fill="#2a2140" opacity="0.95"><circle cx="170" cy="980" r="70"/><path d="M60 1300 C60 1100 280 1100 280 1300Z"/><circle cx="910" cy="960" r="72"/><path d="M800 1300 C800 1090 1020 1090 1020 1300Z"/></g>`;
  // table
  s += `<rect x="40" y="1260" width="1000" height="60" rx="10" fill="#9a6a3a" stroke="${INK}" stroke-width="5"/><rect x="120" y="1320" width="40" height="320" fill="#7a5028" stroke="${INK}" stroke-width="4"/><rect x="920" y="1320" width="40" height="320" fill="#7a5028" stroke="${INK}" stroke-width="4"/>`;
  s += `<rect x="0" y="1640" width="1080" height="280" fill="#5a4636"/>`;
  // glasses of apple spritzer
  s += [210, 860]
    .map(
      (gx) =>
        `<g transform="translate(${gx} 1150)"><path d="M-40 0 L40 0 L34 110 L-34 110Z" fill="#fbbf24" fill-opacity="0.8" stroke="${INK}" stroke-width="5"/><rect x="-40" y="-10" width="80" height="22" rx="6" fill="#fff"/></g>`,
    )
    .join('');
  return s;
}
function bakery() {
  let s = `<rect width="1080" height="1920" fill="#f6e3c6"/>`;
  s += `<rect x="0" y="0" width="1080" height="160" fill="#b45309"/><text x="540" y="108" text-anchor="middle" font-size="64" font-weight="800" fill="#fff7ed">Bäckerei</text>`;
  for (let row = 0; row < 3; row++) {
    const y = 300 + row * 230;
    s += `<rect x="60" y="${y + 120}" width="960" height="24" fill="#8b5a2b" stroke="${INK}" stroke-width="4"/>`;
    for (let i = 0; i < 6; i++) {
      const bx = 130 + i * 160;
      s +=
        row === 1
          ? `<ellipse cx="${bx}" cy="${y + 80}" rx="62" ry="40" fill="#d49a4d" stroke="${INK}" stroke-width="4"/><path d="M${bx - 30} ${y + 70} l20 -14 M${bx} ${y + 72} l20 -14" stroke="#a5672a" stroke-width="5"/>`
          : `<path d="M${bx - 60} ${y + 118} Q${bx} ${y + 30} ${bx + 60} ${y + 118}Z" fill="#c4823d" stroke="${INK}" stroke-width="4"/>`;
    }
  }
  s += `<rect x="0" y="1100" width="1080" height="260" fill="#e7d3b3" stroke="${INK}" stroke-width="5"/><rect x="0" y="1100" width="1080" height="40" fill="#a16207"/>`;
  s += `<rect x="0" y="1360" width="1080" height="560" fill="#d6c4a5"/>`;
  s += Array.from(
    { length: 8 },
    (_, i) =>
      `<path d="M${i * 150} 1360 L${i * 150 - 80} 1920" stroke="${INK}" stroke-width="3" opacity="0.2"/>`,
  ).join('');
  // queue silhouettes
  s += `<g fill="#6b5a4a" opacity="0.85"><circle cx="140" cy="900" r="70"/><path d="M30 1360 C30 1020 250 1020 250 1360Z"/><circle cx="940" cy="880" r="72"/><path d="M830 1360 C830 1000 1050 1000 1050 1360Z"/></g>`;
  return s;
}
function office() {
  let s = `<rect width="1080" height="1920" fill="#e8edf5"/>`;
  s += `<rect x="80" y="180" width="920" height="700" rx="10" fill="url(#skyDay)" stroke="${INK}" stroke-width="6"/>`;
  s += `<g fill="#94a3b8" stroke="${INK}" stroke-width="4">${[
    [120, 520, 140],
    [280, 420, 120],
    [420, 560, 150],
    [600, 380, 130],
    [760, 500, 160],
    [900, 450, 90],
  ]
    .map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${880 - y}"/>`)
    .join('')}</g>`;
  s += `<g stroke="#cbd5e1" stroke-width="3" opacity="0.6">${Array.from({ length: 8 }, (_, i) => `<path d="M${120 + i * 120} 180 l-60 700"/>`).join('')}</g>`;
  s += `<path d="M540 180 L540 880 M80 530 L1000 530" stroke="${INK}" stroke-width="8"/>`;
  s += rainLines().replace('opacity="0.55"', 'opacity="0.35"');
  s += `<rect x="0" y="1180" width="1080" height="740" fill="#cbd5e1"/>`;
  s += `<g fill="#475569" opacity="0.9"><circle cx="140" cy="960" r="66"/><path d="M40 1260 C40 1060 240 1060 240 1260Z"/><circle cx="940" cy="950" r="66"/><path d="M840 1260 C840 1050 1040 1050 1040 1260Z"/></g>`;
  s += `<rect x="20" y="1220" width="1040" height="60" rx="10" fill="#f8fafc" stroke="${INK}" stroke-width="5"/><rect x="60" y="1280" width="30" height="400" fill="#94a3b8"/><rect x="990" y="1280" width="30" height="400" fill="#94a3b8"/>`;
  s += `<g transform="translate(860 1220)"><rect x="-90" y="-110" width="180" height="110" rx="8" fill="#334155" stroke="${INK}" stroke-width="5"/><rect x="-110" y="-6" width="220" height="12" rx="4" fill="#64748b"/></g>`;
  return s;
}

// ---------- close-ups
function stickerCloseup({ rain = false, night = false, phone = false, nfc = false }) {
  let s = `<rect width="1080" height="1920" fill="${night ? '#1e1b4b' : rain ? '#64748b' : '#bae6fd'}"/>`;
  s += `<path d="M-40 260 L1120 120 L1120 1500 L-40 1700Z" fill="url(#windshield)" stroke="${INK}" stroke-width="10"/>`;
  s += `<path d="M120 300 L520 250 L180 1100Z" fill="#fff" opacity="0.18"/>`;
  s += `<g transform="translate(330 620) rotate(-4)"><rect x="-8" y="-8" width="436" height="436" rx="18" fill="#000" opacity="0.25"/><image href="${STICKER}" width="420" height="420"/></g>`;
  if (night) s += `<rect width="1080" height="1920" fill="#1e1b4b" opacity="0.18"/>`;
  if (rain) {
    s += '<g fill="#e0f2fe" stroke="#94a3b8" stroke-width="2" opacity="0.8">';
    for (let i = 0; i < 40; i++) {
      const x = ((i * 173) % 1040) + 20;
      const y = ((i * 307) % 1300) + 260;
      const rr = 6 + (i % 4) * 4;
      s += `<ellipse cx="${x}" cy="${y}" rx="${rr}" ry="${rr * 1.3}"/>`;
    }
    s += '</g>' + rainLines();
  }
  s += `<rect x="-40" y="1600" width="1160" height="400" fill="#9ca3af" stroke="${INK}" stroke-width="8"/>`;
  if (phone) {
    // a hand with a phone coming in from the bottom right
    s += `<g transform="translate(${nfc ? 540 : 760} ${nfc ? 1000 : 1320}) rotate(${nfc ? -8 : -18})">
      <path d="M-60 260 C-80 120 -60 40 0 30 C70 20 100 120 90 300Z" fill="${C.skin}" stroke="${INK}" stroke-width="6"/>
      <rect x="-120" y="-250" width="240" height="440" rx="34" fill="#111827" stroke="${INK}" stroke-width="6" opacity="${nfc ? 0.92 : 1}"/>
      ${placeholderScreen(-102, -228, 204, 396, nfc ? 'NFC-Tipp: echte Aufnahme' : 'Kamera scannt den QR-Code', 28)}
      <path d="M-80 120 C-100 60 -90 0 -60 -10" fill="none" stroke="${INK}" stroke-width="6"/>
      <ellipse cx="-70" cy="60" rx="26" ry="40" fill="${C.skin}" stroke="${INK}" stroke-width="5"/>
    </g>`;
    if (nfc)
      s += `<g fill="none" stroke="${C.yellow}" stroke-width="10" stroke-linecap="round">${[60, 100, 140].map((rr) => `<path d="M${540 - rr} ${780 - rr * 0.2} A${rr} ${rr} 0 0 1 ${540 + rr} ${780 - rr * 0.2}"/>`).join('')}</g>`;
  }
  return s;
}
// the placeholder that stands in for a REAL screen recording (never draw app UI here)
function placeholderScreen(x, y, w, h, text, size = 30) {
  const lines = wrap(text, Math.max(8, Math.floor(w / (size * 0.58))));
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(24, w / 10)}" fill="#0f172a" stroke="${C.yellow}" stroke-width="5" stroke-dasharray="16 10"/>
    <text x="${x + w / 2}" y="${y + h / 2 - (lines.length * size * 1.25) / 2 - size * 0.4}" text-anchor="middle" font-size="${size * 0.8}" font-weight="800" fill="${C.yellow}">ECHTE AUFNAHME</text>
    ${lines.map((l, i) => `<text x="${x + w / 2}" y="${y + h / 2 + size * 0.9 + i * size * 1.25 - (lines.length * size * 1.25) / 2}" text-anchor="middle" font-size="${size}" font-weight="700" fill="#e2e8f0">${esc(l)}</text>`).join('')}`;
}
function bigPhone(text, sub) {
  return `<g transform="translate(540 980)">
    <rect x="-300" y="-620" width="600" height="1180" rx="80" fill="#111827" stroke="${INK}" stroke-width="10"/>
    <rect x="-90" y="-596" width="180" height="40" rx="20" fill="#000"/>
    ${placeholderScreen(-268, -540, 536, 1060, text, 44)}
    ${sub ? `<text x="0" y="470" text-anchor="middle" font-size="30" font-weight="700" fill="#94a3b8">${esc(sub)}</text>` : ''}
  </g>`;
}
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function wrap(text, max) {
  const out = [];
  let line = '';
  for (const w of text.split(' ')) {
    if ((line + ' ' + w).trim().length > max && line) {
      out.push(line);
      line = w;
    } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out;
}

// ---------- overlays
function overlay({ ep, time, source, sub, speaker, note }) {
  const src = {
    ai: ['KI-Szene', '#7c3aed'],
    sticker: ['KI + echter Aufkleber', '#0f766e'],
    real: ['Echte Aufnahme', '#15803d'],
    mix: ['KI → echte Aufnahme', '#0f766e'],
    end: ['Endkarte', '#1d4ed8'],
  }[source];
  let s = `<rect width="1080" height="1920" fill="url(#vignette)"/>`;
  s += `<g transform="translate(40 60)"><rect width="${170 + time.length * 18}" height="64" rx="32" fill="#0b1020" opacity="0.82"/><text x="28" y="43" font-size="30" font-weight="800" fill="#fff">${ep} · ${time}</text></g>`;
  s += `<g transform="translate(40 136)"><rect width="${src[0].length * 19 + 56}" height="56" rx="28" fill="${src[1]}"/><text x="28" y="38" font-size="27" font-weight="800" fill="#fff">${src[0]}</text></g>`;
  s += `<g transform="translate(870 60)"><rect width="170" height="52" rx="10" fill="#fff" opacity="0.92"/><text x="85" y="35" text-anchor="middle" font-size="25" font-weight="800" fill="#0b1020">KI-generiert</text></g>`;
  if (sub) {
    const lines = wrap(sub, 30);
    const h = lines.length * 62 + (speaker ? 54 : 0) + 44;
    const y0 = 1850 - h;
    s += `<rect x="70" y="${y0}" width="940" height="${h}" rx="26" fill="#0b1020" opacity="0.8"/>`;
    if (speaker)
      s += `<text x="540" y="${y0 + 52}" text-anchor="middle" font-size="30" font-weight="800" fill="${C.yellow}">${esc(speaker)}</text>`;
    lines.forEach((l, i) => {
      s += `<text x="540" y="${y0 + (speaker ? 54 : 0) + 72 + i * 62}" text-anchor="middle" font-size="48" font-weight="800" fill="#fff">${esc(l)}</text>`;
    });
  }
  if (note)
    s += `<g transform="translate(40 214)"><rect width="1000" height="${wrap(note, 52).length * 40 + 30}" rx="18" fill="#fef9c3" opacity="0.95"/>${wrap(
      note,
      52,
    )
      .map(
        (l, i) =>
          `<text x="24" y="${48 + i * 40}" font-size="28" font-weight="700" fill="#713f12">${esc(l)}</text>`,
      )
      .join('')}</g>`;
  return s;
}

function endCard() {
  let s = `<rect width="1080" height="1920" fill="#0b1a4a"/><radialGradient id="eg" cx="0.5" cy="0.35" r="0.7"><stop offset="0" stop-color="#1d4ed8" stop-opacity="0.8"/><stop offset="1" stop-color="#0b1a4a" stop-opacity="0"/></radialGradient><rect width="1080" height="1920" fill="url(#eg)"/>`;
  s += `<g transform="translate(340 360)"><rect x="-10" y="-10" width="420" height="420" rx="24" fill="#000" opacity="0.3"/><image href="${STICKER}" width="400" height="400"/></g>`;
  s += shield(540, 900, 3.2, '#fff');
  s += `<text x="540" y="1090" text-anchor="middle" font-size="96" font-weight="800" fill="#fff">ParkShield</text>`;
  s += `<text x="540" y="1200" text-anchor="middle" font-size="52" font-weight="800" fill="#fff">Erreichbar –</text>`;
  s += `<text x="540" y="1270" text-anchor="middle" font-size="52" font-weight="800" fill="${C.yellow}">ohne deine Nummer zu teilen.</text>`;
  s += `<rect x="330" y="1340" width="420" height="84" rx="42" fill="#fff"/><text x="540" y="1396" text-anchor="middle" font-size="44" font-weight="800" fill="#0b1a4a">park-shield.de</text>`;
  return s;
}
