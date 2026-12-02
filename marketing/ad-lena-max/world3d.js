// 3D building blocks for the ad episodes (three.js, rendered in headless Chromium by render-episode.mjs).
// Stylised characters made of rounded primitives, a Mercedes-style estate car (no badge), a Christmas market at blue hour, snow.
// Units are metres; y is up; characters face +z by default.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------- helpers
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (x) => {
  x = clamp(x);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
};
export const lerp = (a, b, x) => a + (b - a) * clamp(x);
const mat = (color, o = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o });
const glow = (color, intensity = 2) =>
  new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.4,
  });
function mesh(geo, m, cast = true) {
  const x = new THREE.Mesh(geo, m);
  x.castShadow = cast;
  x.receiveShadow = true;
  return x;
}
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// deterministic pseudo random
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------- the ParkShield shield logo as a texture
const SHIELD_PATH = 'M16 2 4 6.5v8.6C4 22.4 9.1 28.2 16 30c6.9-1.8 12-7.6 12-14.9V6.5L16 2Z';
export function shieldTexture() {
  return canvasTexture(256, 256, (g) => {
    g.scale(8, 8);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#1b2236';
    g.lineWidth = 0.8;
    const p = new Path2D(SHIELD_PATH);
    g.fill(p);
    g.stroke(p);
    g.fillStyle = '#1d4ed8';
    g.fillRect(10.5, 10, 4.6, 4.6);
    g.fillRect(10.5, 16.4, 4.6, 4.6);
    g.fillRect(16.9, 16.4, 2.3, 2.3);
    g.fillStyle = '#facc15';
    g.fillRect(16.9, 10, 4.6, 4.6);
  });
}
let SHIELD_TEX = null;

// ---------- characters
const SKIN = '#f3c6a5';
export const LOOKS = {
  lena: {
    hair: '#a5693a',
    iris: '#2f9e5b',
    top: '#1d4ed8',
    sleeve: '#1d4ed8',
    pants: '#2d4f86',
    shoes: '#f8fafc',
    scarf: '#f8fafc',
    female: true,
  },
  max: {
    hair: '#d1a64e',
    iris: '#6c8796',
    top: '#1d4ed8',
    sleeve: '#8a5a2e',
    coat: '#8a5a2e',
    pants: '#2b3a55',
    shoes: '#3b2a1e',
    scarf: '#dc2626',
    female: false,
  },
};

/**
 * makePerson({ look, winter, logo, beanie, hat, beard }) → { root, setPose(pose), setFace(face), props }.
 * pose: { aL:[forward, out, elbow], aR:[…], lL:[hip, knee], lR:[…], bob, lean }   (radians; L = the +x side)
 * face: { expr, talk, blink, lookX }
 */
export function makePerson(o) {
  const look = o.look;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mSkin = mat(look.skin || SKIN, { roughness: 0.6 });
  const mTop = mat(look.top, { roughness: o.winter && look.female ? 0.45 : 0.85 });
  const mSleeve = mat(look.sleeve);
  const mPants = mat(look.pants, { roughness: 0.9 });
  const mShoe = mat(look.shoes, { roughness: 0.5 });
  const mHair = mat(look.hair, { roughness: 0.55 });

  function limb(len, r, m) {
    const g = new THREE.Group();
    const x = mesh(new THREE.CapsuleGeometry(r, len, 6, 14), m);
    x.position.y = -len / 2;
    g.add(x);
    const end = new THREE.Group();
    end.position.y = -len;
    g.add(end);
    return { g, end };
  }
  // legs
  const legs = {};
  for (const [k, sx] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const hip = new THREE.Group();
    hip.position.set(0.09 * sx, 0.86, 0);
    const up = limb(0.34, 0.078, mPants);
    hip.add(up.g);
    const knee = limb(0.33, 0.068, mPants);
    up.end.add(knee.g);
    const shoe = mesh(new RoundedBoxGeometry(0.13, 0.1, 0.27, 3, 0.04), mShoe);
    shoe.position.set(0, -0.05, 0.05);
    knee.end.add(shoe);
    body.add(hip);
    legs[k] = { hip: up.g, knee: knee.g };
  }
  // torso
  const torso = mesh(new THREE.CapsuleGeometry(0.17, 0.32, 8, 20), mTop);
  torso.scale.set(1.08, 1, 0.78);
  torso.position.y = 1.14;
  body.add(torso);
  if (look.female && o.winter) {
    // puffer jacket quilting
    for (const y of [1.0, 1.1, 1.2, 1.3]) {
      const ring = mesh(new THREE.TorusGeometry(0.183, 0.016, 8, 32), mat('#1e40af'));
      ring.rotation.x = Math.PI / 2;
      ring.scale.set(1.08, 0.78, 1);
      ring.position.y = y;
      body.add(ring);
    }
  }
  if (look.coat && o.winter) {
    // open camel coat over the blue hoodie: two front panels and the back
    const mCoat = mat(look.coat, { roughness: 0.85 });
    const back = mesh(new RoundedBoxGeometry(0.4, 0.62, 0.1, 3, 0.04), mCoat);
    back.position.set(0, 1.08, -0.1);
    body.add(back);
    for (const sx of [1, -1]) {
      const panel = mesh(new RoundedBoxGeometry(0.13, 0.62, 0.26, 3, 0.04), mCoat);
      panel.position.set(0.15 * sx, 1.08, 0.02);
      body.add(panel);
      const lapel = mesh(new RoundedBoxGeometry(0.06, 0.2, 0.03, 2, 0.01), mat('#6b4422'));
      lapel.position.set(0.1 * sx, 1.3, 0.14);
      lapel.rotation.z = -0.35 * sx;
      body.add(lapel);
    }
    const hood = mesh(new THREE.SphereGeometry(0.13, 16, 12), mTop);
    hood.position.set(0, 1.38, -0.11);
    hood.scale.set(1.3, 0.7, 0.8);
    body.add(hood);
  } else if (!look.female) {
    const pocket = mesh(new RoundedBoxGeometry(0.22, 0.1, 0.04, 2, 0.02), mat('#2f5fe0'));
    pocket.position.set(0, 1.0, 0.13);
    body.add(pocket);
  }
  if (o.logo !== false) {
    SHIELD_TEX = SHIELD_TEX || shieldTexture();
    const logo = new THREE.Mesh(
      new THREE.PlaneGeometry(0.085, 0.085),
      new THREE.MeshStandardMaterial({ map: SHIELD_TEX, transparent: true, roughness: 0.6 }),
    );
    logo.position.set(look.female ? 0.08 : 0, 1.23, 0.145);
    body.add(logo);
  }
  // scarf (looks without one set scarf: null)
  if (look.scarf) {
    const scarf = mesh(
      new THREE.TorusGeometry(0.1, 0.045, 10, 24),
      mat(look.scarf, { roughness: 0.95 }),
    );
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.4;
    body.add(scarf);
    const tail = mesh(
      new RoundedBoxGeometry(0.07, 0.24, 0.035, 2, 0.015),
      mat(look.scarf, { roughness: 0.95 }),
    );
    tail.position.set(look.female ? -0.05 : 0.05, 1.28, 0.13);
    tail.rotation.z = 0.08;
    body.add(tail);
  }
  // neck + head
  const neck = mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 12), mSkin);
  neck.position.y = 1.43;
  body.add(neck);
  const head = new THREE.Group();
  head.position.y = 1.62;
  body.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.175, 32, 24), mSkin);
  skull.scale.set(1, 1.06, 0.96);
  head.add(skull);
  for (const sx of [1, -1]) {
    const ear = mesh(new THREE.SphereGeometry(0.035, 12, 10), mSkin);
    ear.position.set(0.172 * sx, -0.01, 0);
    ear.scale.set(0.6, 1, 0.8);
    head.add(ear);
  }
  // eyes (big, expressive)
  const eyes = [];
  const mWhite = mat('#ffffff', { roughness: 0.2 });
  const mIris = mat(look.iris, { roughness: 0.25 });
  const mPupil = mat('#0b0f1a', { roughness: 0.2 });
  const mSpec = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  for (const sx of [1, -1]) {
    const e = new THREE.Group();
    e.position.set(0.064 * sx, 0.005, 0.138);
    const white = mesh(new THREE.SphereGeometry(0.052, 20, 16), mWhite, false);
    white.scale.set(0.95, 1.15, 0.55);
    e.add(white);
    const iris = new THREE.Group();
    const ir = mesh(new THREE.SphereGeometry(0.036, 20, 16), mIris, false);
    ir.scale.set(1, 1.15, 0.4);
    ir.position.z = 0.016;
    iris.add(ir);
    const pu = mesh(new THREE.SphereGeometry(0.019, 14, 12), mPupil, false);
    pu.scale.set(1, 1.15, 0.4);
    pu.position.z = 0.022;
    iris.add(pu);
    const sp = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), mSpec);
    sp.position.set(0.01, 0.016, 0.03);
    iris.add(sp);
    e.add(iris);
    // eyelid (skin) for blinking, sits above the eye and slides down
    const lid = mesh(
      new THREE.SphereGeometry(0.05, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      mSkin,
      false,
    );
    lid.scale.set(0.98, 1.2, 0.62);
    lid.position.y = 0.002;
    e.add(lid);
    if (look.female) {
      const lash = mesh(new THREE.TorusGeometry(0.045, 0.006, 6, 16, Math.PI), mPupil, false);
      lash.position.set(0, 0.012, 0.018);
      lash.scale.set(1, 1.2, 1);
      e.add(lash);
    }
    head.add(e);
    eyes.push({ g: e, iris, lid, white, sx });
  }
  const brows = [];
  for (const sx of [1, -1]) {
    const b = mesh(
      new THREE.CapsuleGeometry(0.009, 0.05, 4, 8),
      mat(look.female ? '#6b3f1f' : '#9c7a2c'),
      false,
    );
    b.rotation.z = Math.PI / 2;
    b.position.set(0.064 * sx, 0.083, 0.15);
    head.add(b);
    brows.push({ m: b, sx });
  }
  const nose = mesh(new THREE.SphereGeometry(0.022, 12, 10), mat(look.nose || '#eab08f'), false);
  nose.position.set(0, -0.04, 0.17);
  head.add(nose);
  for (const sx of [1, -1]) {
    const ch = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 12, 10),
      new THREE.MeshStandardMaterial({ color: '#f48a9a', transparent: true, opacity: 0.45 }),
    );
    ch.position.set(0.1 * sx, -0.045, 0.125);
    ch.scale.set(1.2, 0.7, 0.4);
    head.add(ch);
  }
  // mouth: an open shape and a closed smile
  const mouthOpen = mesh(
    new THREE.SphereGeometry(0.03, 16, 12),
    mat('#8b2a2a', { roughness: 0.5 }),
    false,
  );
  mouthOpen.position.set(0, -0.09, 0.148);
  head.add(mouthOpen);
  const smile = mesh(new THREE.TorusGeometry(0.034, 0.007, 6, 16, Math.PI), mat('#7a2a2a'), false);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.075, 0.155);
  head.add(smile);
  // hair
  if (look.female) {
    const cap = mesh(
      new THREE.SphereGeometry(0.188, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55),
      mHair,
    );
    cap.rotation.x = -0.35;
    cap.position.set(0, 0.012, -0.01);
    head.add(cap);
    for (let i = -3; i <= 3; i++) {
      const bang = mesh(new THREE.SphereGeometry(0.06, 14, 10), mHair);
      bang.position.set(i * 0.035, 0.11 - Math.abs(i) * 0.008, 0.12 - Math.abs(i) * 0.012);
      bang.scale.set(0.9, 0.55, 0.6);
      head.add(bang);
    }
    for (const sx of [1, -1]) {
      const lock = mesh(new THREE.CapsuleGeometry(0.035, 0.16, 6, 10), mHair);
      lock.position.set(0.155 * sx, -0.07, 0.04);
      lock.rotation.z = 0.12 * sx;
      head.add(lock);
    }
    const tie = new THREE.Group();
    tie.position.set(0, 0.17, -0.12);
    head.add(tie);
    let prev = tie;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      seg.position.y = i === 0 ? 0 : -0.07;
      seg.position.z = i === 0 ? 0 : -0.02;
      const s = mesh(new THREE.SphereGeometry(0.055 - i * 0.008, 14, 10), mHair);
      s.scale.set(0.9, 1.3, 0.9);
      seg.add(s);
      prev.add(seg);
      prev = seg;
    }
    head.userData.pony = tie;
    if (o.winter) {
      const mKnit = mat('#f1f5f9', { roughness: 1 });
      const hat = mesh(
        new THREE.SphereGeometry(0.195, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
        mKnit,
      );
      hat.position.y = 0.03;
      hat.rotation.x = -0.2;
      head.add(hat);
      const band = mesh(
        new THREE.TorusGeometry(0.188, 0.03, 10, 32),
        mat('#e2e8f0', { roughness: 1 }),
      );
      band.rotation.x = Math.PI / 2 - 0.2;
      band.position.set(0, 0.045, 0.01);
      head.add(band);
      const pom = mesh(new THREE.SphereGeometry(0.055, 14, 12), mKnit);
      pom.position.set(0, 0.23, -0.04);
      head.add(pom);
    }
  } else {
    const cap = mesh(
      new THREE.SphereGeometry(0.19, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.48),
      mHair,
    );
    cap.rotation.x = -0.5;
    cap.position.y = 0.02;
    head.add(cap);
    const r = rng(7);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      const up = 1.1 + r() * 0.5;
      const spike = mesh(new THREE.ConeGeometry(0.04, 0.12 + r() * 0.05, 8), mHair);
      const dir = new THREE.Vector3(Math.cos(a) * 0.55, up, Math.sin(a) * 0.55 + 0.25).normalize();
      spike.position.copy(dir.clone().multiplyScalar(0.17));
      spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      head.add(spike);
    }
    for (let i = -2; i <= 2; i++) {
      const fringe = mesh(new THREE.ConeGeometry(0.03, 0.08, 8), mHair);
      fringe.position.set(i * 0.045, 0.135, 0.13);
      fringe.rotation.x = Math.PI * 0.72;
      fringe.rotation.z = i * 0.2;
      head.add(fringe);
    }
  }
  if (o.hat) {
    // stall owner: red knit hat
    const h = mesh(
      new THREE.SphereGeometry(0.195, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mat('#b91c1c', { roughness: 1 }),
    );
    h.position.y = 0.04;
    head.add(h);
    const pom = mesh(new THREE.SphereGeometry(0.05, 12, 10), mat('#f8fafc', { roughness: 1 }));
    pom.position.y = 0.24;
    head.add(pom);
  }
  if (o.beret) {
    // a beret, tilted to one side
    const b = mesh(new THREE.SphereGeometry(0.2, 24, 12), mat(o.beret, { roughness: 0.9 }));
    b.scale.set(1.05, 0.32, 1.05);
    b.position.set(0.03, 0.17, -0.01);
    b.rotation.z = -0.2;
    head.add(b);
    const stalk = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6), mat(o.beret));
    stalk.position.set(0.02, 0.24, 0);
    head.add(stalk);
  }
  if (o.beard) {
    const b = mesh(new THREE.SphereGeometry(0.15, 20, 14), mat(o.beard, { roughness: 1 }));
    b.position.set(0, -0.11, 0.07);
    b.scale.set(1, 0.75, 0.75);
    head.add(b);
  }
  // arms
  const arms = {};
  for (const [k, sx] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const sh = new THREE.Group();
    sh.position.set(0.215 * sx, 1.34, 0);
    const up = limb(0.23, 0.058, mSleeve);
    sh.add(up.g);
    const el = limb(0.21, 0.052, mSleeve);
    up.end.add(el.g);
    const hand = mesh(new THREE.SphereGeometry(0.056, 16, 12), mSkin);
    hand.position.y = -0.03;
    el.end.add(hand);
    const holder = new THREE.Group();
    holder.position.y = -0.06;
    el.end.add(holder);
    body.add(sh);
    arms[k] = { sh: up.g, el: el.g, hand, holder, sx };
  }
  const thumb = mesh(new THREE.CapsuleGeometry(0.02, 0.05, 4, 8), mSkin);
  thumb.position.set(0, 0.05, 0.02);
  thumb.visible = false;
  arms.R.hand.add(thumb);

  function setPose(p) {
    for (const k of ['L', 'R']) {
      const a = p['a' + k] || [0, 0.1, 0.1];
      const arm = arms[k];
      arm.sh.rotation.set(-a[0], 0, arm.sx * a[1]);
      arm.el.rotation.set(-(a[2] || 0), 0, 0);
      const l = p['l' + k] || [0, 0];
      legs[k].hip.rotation.set(-l[0], 0, 0);
      legs[k].knee.rotation.set(l[1] || 0, 0, 0);
    }
    body.position.y = p.bob || 0;
    body.rotation.x = p.lean || 0;
    thumb.visible = !!p.thumb;
  }
  function setFace(f) {
    const expr = f.expr || 'smile';
    const talk = f.talk || 0;
    const open =
      expr === 'laugh' ? Math.max(0.55, talk) : expr === 'surprised' ? Math.max(0.5, talk) : talk;
    mouthOpen.visible = open > 0.06;
    mouthOpen.scale.set(expr === 'surprised' && talk < 0.2 ? 0.9 : 1.35, 0.25 + open * 0.9, 0.45);
    smile.visible = !mouthOpen.visible;
    smile.scale.set(expr === 'worried' ? 0.7 : 1, expr === 'worried' ? -0.6 : 1, 1);
    const closedBoth = f.blink || expr === 'laugh';
    for (const e of eyes) {
      const closed = closedBoth || (expr === 'wink' && e.sx < 0);
      e.lid.scale.y = 1.25;
      e.lid.position.y = -0.022;
      e.lid.visible = closed;
      const big = expr === 'surprised' ? 1.12 : 1;
      e.white.scale.set(0.95 * big, 1.15 * big, 0.55);
      e.iris.position.x = (f.lookX || 0) * 0.012;
      e.iris.visible = !closed;
    }
    for (const b of brows) {
      const up = expr === 'surprised' ? 0.025 : 0;
      b.m.position.y = 0.083 + up;
      b.m.rotation.z =
        Math.PI / 2 +
        (expr === 'worried' ? -0.35 * b.sx : expr === 'surprised' ? 0.12 * b.sx : 0.05 * b.sx);
    }
    if (head.userData.pony) head.userData.pony.rotation.x = Math.sin((f.time || 0) * 3) * 0.08;
    head.rotation.y = f.headTurn || 0;
    head.rotation.x = f.headTilt || 0;
  }
  setPose({});
  setFace({});
  return { root, setPose, setFace, hand: { L: arms.L.holder, R: arms.R.holder } };
}

// poses
export const POSE = {
  stand: { aL: [0.05, 0.12, 0.15], aR: [0.05, 0.12, 0.15] },
  cup: { aL: [0.45, 0.12, 1.75], aR: [0.05, 0.12, 0.15] },
  write: { aL: [0.6, 0.05, 1.45], aR: [0.55, -0.05, 1.5] },
  reach: { aL: [0.05, 0.12, 0.15], aR: [1.35, 0.05, 0.25] },
  wave: { aL: [0.05, 0.12, 0.15], aR: [0.2, 2.6, 0.6] },
  phone: { aL: [0.05, 0.12, 0.15], aR: [0.55, 0.12, 1.85] },
  give: { aL: [0.05, 0.12, 0.15], aR: [1.25, -0.05, 0.25] },
  thumb: { aL: [0.45, 0.12, 1.75], aR: [0.35, 0.25, 1.9], thumb: true },
  lid: { aL: [2.7, 0.15, 0.2], aR: [2.7, 0.15, 0.2] },
  surprisedHands: { aL: [0.3, 0.35, 1.9], aR: [0.3, 0.35, 1.9] },
};
export function walk(phase, run = false, base = POSE.stand) {
  const s = Math.sin(phase);
  const A = run ? 0.75 : 0.4;
  const p = {
    aL: base === POSE.stand ? [-s * A * 0.8, 0.12, run ? 1.2 : 0.3] : base.aL,
    aR: [s * A * 0.8, 0.12, run ? 1.2 : 0.3],
    // the knee bends while the leg swings forward (cos > 0 for the left leg) and is almost straight on the ground
    lL: [s * A, 0.08 + Math.max(0, Math.cos(phase)) * (run ? 1.3 : 0.75)],
    lR: [-s * A, 0.08 + Math.max(0, -Math.cos(phase)) * (run ? 1.3 : 0.75)],
    bob: Math.abs(Math.cos(phase)) * (run ? 0.06 : 0.03),
    lean: run ? 0.15 : 0.03,
  };
  return p;
}

// ---------- props
export function cup() {
  const g = new THREE.Group();
  const c = mesh(
    new THREE.CylinderGeometry(0.045, 0.035, 0.11, 18),
    mat('#f8fafc', { roughness: 0.4 }),
  );
  g.add(c);
  const sleeve = mesh(new THREE.CylinderGeometry(0.047, 0.04, 0.05, 18), mat('#b45309'));
  g.add(sleeve);
  const lid = mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.015, 18), mat('#7c2d12'));
  lid.position.y = 0.06;
  g.add(lid);
  g.position.set(0, -0.04, 0.03);
  return g;
}
export function mug(color = '#b91c1c') {
  const g = new THREE.Group();
  const c = mesh(
    new THREE.CylinderGeometry(0.05, 0.045, 0.11, 18),
    mat(color, { roughness: 0.35 }),
  );
  g.add(c);
  const h = mesh(new THREE.TorusGeometry(0.03, 0.01, 8, 14), mat(color, { roughness: 0.35 }));
  h.position.x = 0.055;
  g.add(h);
  const wine = mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.005, 18),
    mat('#5b0f1a', { roughness: 0.1 }),
    false,
  );
  wine.position.y = 0.052;
  g.add(wine);
  return g;
}
export function paper(lines = true) {
  const t = canvasTexture(256, 180, (g, w, h) => {
    g.fillStyle = '#fffbea';
    g.fillRect(0, 0, w, h);
    if (!lines) return;
    g.strokeStyle = '#475569';
    g.lineWidth = 7;
    g.lineCap = 'round';
    for (const [y, l] of [
      [50, 200],
      [95, 170],
      [140, 120],
    ]) {
      g.beginPath();
      g.moveTo(30, y);
      g.quadraticCurveTo(30 + l / 2, y - 12, 30 + l, y);
      g.stroke();
    }
  });
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.15, 0.105),
    new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 }),
  );
  m.castShadow = true;
  return m;
}
export function phone() {
  const g = new THREE.Group();
  g.add(
    mesh(new RoundedBoxGeometry(0.075, 0.15, 0.01, 2, 0.008), mat('#111827', { roughness: 0.3 })),
  );
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.138), glow('#93c5fd', 1.2));
  scr.position.z = 0.0055;
  g.add(scr);
  g.position.set(0, 0.03, 0.04);
  g.userData.screen = scr;
  return g;
}
export function heart() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.07);
  s.bezierCurveTo(-0.11, 0.0, -0.08, 0.09, 0, 0.045);
  s.bezierCurveTo(0.08, 0.09, 0.11, 0.0, 0, -0.07);
  const g = new THREE.Group();
  const m = mesh(
    new THREE.ExtrudeGeometry(s, {
      depth: 0.015,
      bevelEnabled: true,
      bevelSize: 0.006,
      bevelThickness: 0.006,
      bevelSegments: 3,
    }),
    mat('#b45309', { roughness: 0.8 }),
  );
  g.add(m);
  const t = canvasTexture(256, 160, (c) => {
    c.fillStyle = '#ffffff';
    c.font = '800 64px Jakarta, sans-serif';
    c.textAlign = 'center';
    c.fillText('Danke!', 128, 100);
  });
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.11, 0.07),
    new THREE.MeshBasicMaterial({ map: t, transparent: true }),
  );
  label.position.set(0, 0.005, 0.025);
  g.add(label);
  return g;
}
function gift(w, h, d, color, ribbon) {
  const g = new THREE.Group();
  g.add(mesh(new RoundedBoxGeometry(w, h, d, 2, 0.01), mat(color, { roughness: 0.5 })));
  const rm = mat(ribbon, { roughness: 0.3, metalness: 0.2 });
  g.add(mesh(new THREE.BoxGeometry(w + 0.005, h + 0.005, 0.03), rm, false));
  g.add(mesh(new THREE.BoxGeometry(0.03, h + 0.005, d + 0.005), rm, false));
  const bow = mesh(new THREE.TorusKnotGeometry(0.025, 0.008, 32, 6, 2, 3), rm, false);
  bow.position.y = h / 2 + 0.02;
  g.add(bow);
  return g;
}

// ---------- the car: a Mercedes-style estate (no badge, no star), built from its side profile, then shaped in
// 3D (rounded corners in plan view, tumblehome above the beltline). Front at -x, tailgate at +x, 2D units × S.
const S = 0.0045; // 2D units → metres (905 units ≈ 4.07 m)
function profile(points) {
  const sh = new THREE.Shape();
  sh.moveTo(points[0][0] * S, points[0][1] * S);
  for (const p of points.slice(1)) {
    if (p.length === 2) sh.lineTo(p[0] * S, p[1] * S);
    else if (p.length === 3) sh.absarc(p[0] * S, p[1] * S, p[2] * S, 0, Math.PI, false);
    else sh.bezierCurveTo(p[0] * S, p[1] * S, p[2] * S, p[3] * S, p[4] * S, p[5] * S);
  }
  return sh;
}
const CAR_LEN = 905 * S;
const FRONT = 135 * S; // the bonnet reaches this far in front of x = 0
// narrows the body towards the bumpers and above the beltline, so it reads as a car, not a slab
function shapeZ(x, y) {
  const e = Math.min(x + 0.07 + FRONT, CAR_LEN + 0.07 - x);
  const plan = 0.84 + 0.16 * Math.sin((Math.PI / 2) * clamp(e / 0.5));
  const tumble = 1 - 0.2 * clamp((y - 0.98) / 0.48);
  return plan * tumble;
}
function carGeo(geo, extra = 1) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * shapeZ(p.getX(i), p.getY(i)) * extra);
  geo.computeVertexNormals();
  return geo;
}
function extrude(shape, depth, bevel = 0.07) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 6,
    curveSegments: 28,
  });
  g.translate(0, 0, -(depth - 2 * bevel) / 2);
  return g;
}
export function makeCar({ color = '#c3c8cf', sticker = null } = {}) {
  const car = new THREE.Group();
  // the body sits on its springs: shell pitches and bounces, the wheels stay on the ground
  const shell = new THREE.Group();
  car.add(shell);
  const headM = glow('#f8fbff', 0);
  const tailM = glow('#dc2626', 1.3);
  const blinkM = glow('#f59e0b', 0);
  const width = 1.78;
  const paint = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.3,
    metalness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
  const black = mat('#0b0f17', { roughness: 0.5 });
  const chrome = mat('#e5e7eb', { roughness: 0.15, metalness: 0.9 });
  const glassM = new THREE.MeshPhysicalMaterial({
    color: '#111a2b',
    roughness: 0.05,
    metalness: 0.3,
    clearcoat: 1,
  });
  // body: long bonnet, steep screen, long roof, cut-out for the tailgate, wheel arches
  const body = profile([
    [-137, 78],
    [-141, 128],
    [-141, 156, -124, 172, -90, 178],
    [235, 210],
    [290, 285, 335, 310, 440, 312],
    [780, 312],
    [792, 214],
    [905, 205],
    [912, 190, 912, 140, 908, 90],
    [906, 62, 895, 50, 870, 48],
    [730, 62, 92],
    [78, 62, 92],
    [-110, 48],
    [-130, 50, -137, 60, -137, 78],
  ]);
  shell.add(mesh(carGeo(extrude(body, width)), paint));
  // glass: windscreen and side windows, proud of the body
  const windows = profile([
    [262, 224],
    [300, 280, 340, 300, 440, 300],
    [770, 300],
    [780, 226],
  ]);
  shell.add(mesh(carGeo(extrude(windows, width, 0), 1.012), glassM, false));
  // pillars (B, C) and a chrome line around the windows
  for (const [x, w] of [
    [520, 0.08],
    [650, 0.1],
  ]) {
    const p = mesh(
      carGeo(new THREE.BoxGeometry(w, 0.36, width + 0.02).translate(x * S, 262 * S, 0), 1.014),
      black,
      false,
    );
    shell.add(p);
  }
  for (const sz of [1, -1]) {
    const line = new THREE.CatmullRomCurve3(
      [
        [262, 226],
        [305, 282],
        [440, 302],
        [770, 302],
        [782, 226],
      ].map(([x, y]) => new THREE.Vector3(x * S, y * S, 0)),
      false,
      'catmullrom',
      0.1,
    );
    const tube = new THREE.TubeGeometry(line, 60, 0.012, 6, false);
    const pos = tube.attributes.position;
    for (let i = 0; i < pos.count; i++)
      pos.setZ(i, ((sz * width) / 2) * shapeZ(pos.getX(i), pos.getY(i)) * 1.016);
    shell.add(mesh(tube, chrome, false));
    // beltline trim, door seams, handles, mirror
    const belt = new THREE.BoxGeometry(2.4, 0.018, 0.02).translate(2.25, 0.995, (sz * width) / 2);
    shell.add(mesh(carGeo(belt, 1.004), chrome, false));
    for (const x of [1.15, 2.33, 3.42]) {
      const seam = new THREE.BoxGeometry(0.012, 0.55, 0.02).translate(x, 0.72, (sz * width) / 2);
      shell.add(mesh(carGeo(seam, 1.002), black, false));
    }
    for (const x of [1.95, 2.98]) {
      const h = new THREE.BoxGeometry(0.16, 0.035, 0.03).translate(x, 0.86, (sz * width) / 2);
      shell.add(mesh(carGeo(h, 1.01), chrome, false));
    }
    const mirror = mesh(new RoundedBoxGeometry(0.2, 0.11, 0.16, 3, 0.04), paint);
    mirror.position.set(1.22, 1.02, sz * (width / 2 + 0.03));
    shell.add(mirror);
    const skirt = new THREE.BoxGeometry(2.2, 0.08, 0.03).translate(1.83, 0.27, (sz * width) / 2);
    shell.add(mesh(carGeo(skirt, 0.995), black, false));
  }
  // front: wide grille with chrome slats (no badge), slim LED headlights, lower intake
  const grille = new THREE.Group();
  grille.add(mesh(new RoundedBoxGeometry(0.06, 0.24, 0.78, 3, 0.03), black, false));
  for (const y of [-0.05, 0.03]) {
    const slat = mesh(new THREE.BoxGeometry(0.07, 0.025, 0.74), chrome, false);
    slat.position.y = y;
    grille.add(slat);
  }
  const frame = mesh(new THREE.TorusGeometry(0.4, 0.012, 6, 40), chrome, false);
  frame.rotation.y = Math.PI / 2;
  frame.scale.set(1, 0.32, 1);
  grille.add(frame);
  grille.position.set(-FRONT - 0.085, 0.62, 0);
  shell.add(grille);
  const intake = mesh(new RoundedBoxGeometry(0.05, 0.1, 1.1, 2, 0.02), black, false);
  intake.position.set(-FRONT - 0.09, 0.36, 0);
  shell.add(intake);
  for (const sz of [1, -1]) {
    const hl = mesh(new RoundedBoxGeometry(0.08, 0.08, 0.34, 2, 0.03), headM, false);
    hl.position.set(-FRONT + 0.02, 0.71, sz * 0.58);
    hl.rotation.x = sz * 0.12;
    shell.add(hl);
    const drl = mesh(new THREE.BoxGeometry(0.03, 0.015, 0.3), glow('#e0f2fe', 3), false);
    drl.position.set(-FRONT - 0.03, 0.665, sz * 0.58);
    shell.add(drl);
  }
  // rear: wide tail lights on the body (the tailgate carries a matching strip)
  for (const sz of [1, -1]) {
    const tl = mesh(new RoundedBoxGeometry(0.05, 0.09, 0.42, 2, 0.02), tailM, false);
    tl.position.set(CAR_LEN + 0.07, 0.86, sz * 0.56);
    shell.add(tl);
  }
  // indicators at the four corners (they flash when the car is locked)
  for (const sz of [1, -1]) {
    for (const [x, y] of [
      [-FRONT + 0.05, 0.6],
      [CAR_LEN + 0.06, 0.74],
    ]) {
      const ind = mesh(new RoundedBoxGeometry(0.05, 0.05, 0.14, 2, 0.02), blinkM, false);
      ind.position.set(x, y, sz * 0.74);
      shell.add(ind);
    }
  }
  // exhaust puffs in the cold air
  const puffM = [];
  const puffs = [];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.MeshStandardMaterial({
      color: '#e5e7eb',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const p = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), m);
    car.add(p);
    puffM.push(m);
    puffs.push(p);
  }
  const bumper = mesh(new RoundedBoxGeometry(0.05, 0.05, 1.3, 2, 0.02), chrome, false);
  bumper.position.set(CAR_LEN + 0.075, 0.42, 0);
  shell.add(bumper);
  // wheels: tyre, multi-spoke rim, they turn with setDrive()
  const wheels = [];
  const tyreM = mat('#111827', { roughness: 0.9 });
  const rimM = mat('#cbd5e1', { roughness: 0.25, metalness: 0.85 });
  for (const x of [78, 730])
    for (const sz of [-1, 1]) {
      const w = new THREE.Group();
      const tyre = mesh(new THREE.TorusGeometry(0.255, 0.085, 14, 36), tyreM);
      w.add(tyre);
      const disc = mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.06, 28),
        mat('#1f2937', { roughness: 0.6 }),
        false,
      );
      disc.rotation.x = Math.PI / 2;
      w.add(disc);
      const spokes = new THREE.Group();
      for (let i = 0; i < 10; i++) {
        const sp = mesh(new THREE.BoxGeometry(0.035, 0.2, 0.03), rimM, false);
        const a = (i / 10) * Math.PI * 2 + (i % 2 ? 0.1 : -0.1);
        sp.position.set(Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0);
        sp.rotation.z = -a;
        spokes.add(sp);
      }
      const hub = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 16), rimM, false);
      hub.rotation.x = Math.PI / 2;
      spokes.add(hub);
      spokes.position.z = sz * 0.04;
      w.add(spokes);
      w.position.set(x * S, 0.34, sz * 0.7);
      car.add(w);
      wheels.push(w);
    }
  // trunk interior with presents (visible when the tailgate is up)
  const trunk = new THREE.Group();
  const inner = mesh(
    new THREE.BoxGeometry(0.5, 0.02, 1.4),
    mat('#0f172a', { roughness: 1 }),
    false,
  );
  inner.position.set(3.83, 0.965, 0);
  trunk.add(inner);
  const r = rng(3);
  const cols = [
    ['#dc2626', '#facc15'],
    ['#16a34a', '#f8fafc'],
    ['#2563eb', '#fde047'],
    ['#facc15', '#dc2626'],
    ['#9333ea', '#f8fafc'],
    ['#f97316', '#16a34a'],
  ];
  cols.forEach(([c, rib], i) => {
    const w = 0.22 + r() * 0.1;
    const g = gift(w, 0.18 + r() * 0.14, w, c, rib);
    g.position.set(3.72 + (i % 2) * 0.2, 1.06 + Math.floor(i / 4) * 0.12, -0.48 + (i % 3) * 0.45);
    g.rotation.y = r() * 0.6;
    trunk.add(g);
  });
  shell.add(trunk);
  // tailgate: a solid wedge hinged at the rear end of the roof
  const hx = 780 * S,
    hy = 312 * S;
  const hinge = new THREE.Group();
  hinge.position.set(hx, hy, 0);
  const lidShape = profile([
    [780, 312],
    [835, 312],
    [905, 205],
    [792, 214],
  ]);
  const lidGeo = carGeo(extrude(lidShape, width - 0.01, 0.05));
  lidGeo.translate(-hx, -hy, 0);
  const lid = new THREE.Group();
  lid.add(mesh(lidGeo, paint));
  // rear window on the steep face of the tailgate
  const ang = Math.atan2(-78, 45);
  const rear = mesh(new THREE.BoxGeometry(0.41, 0.014, 1.15), glassM, false);
  rear.rotation.z = ang;
  rear.position.set(866 * S - hx + 0.06 * 0.87, 262 * S - hy + 0.06 * 0.5, 0);
  lid.add(rear);
  const strip = mesh(new THREE.BoxGeometry(0.03, 0.03, 1.2), tailM, false);
  strip.position.set(905 * S - hx + 0.045, 212 * S - hy + 0.02, 0);
  lid.add(strip);
  hinge.add(lid);
  shell.add(hinge);
  // the sticker behind the windscreen (inside, passenger side)
  if (sticker) {
    const st = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.14),
      new THREE.MeshStandardMaterial({ map: sticker, roughness: 0.6 }),
    );
    st.position.set(278 * S, 232 * S, 0.56);
    st.rotation.order = 'YXZ';
    st.rotation.y = -Math.PI / 2;
    st.rotation.x = -0.9;
    shell.add(st);
  }
  // wiper
  const wiper = mesh(new THREE.BoxGeometry(0.02, 0.02, 0.6), black, false);
  wiper.position.set(250 * S, 210 * S, 0.25);
  shell.add(wiper);
  function setTrunk(open) {
    hinge.rotation.z = 1.4 * clamp(open);
    trunk.visible = open > 0.02;
  }
  // distance driven in metres → wheel rotation (driving forward = towards -x)
  function setDrive(dist) {
    for (const w of wheels) w.rotation.z = dist / 0.34;
  }
  // pitch > 0 dips the nose (braking); lift moves the body up/down; lights, brake, blink 0…1;
  // running > 0 shows exhaust puffs (time drives them)
  function setMotion({
    pitch = 0,
    lift = 0,
    lights = 0,
    brake = 0,
    blink = 0,
    running = 0,
    time = 0,
  } = {}) {
    shell.rotation.z = pitch;
    shell.position.y = lift - 2.0 * Math.sin(pitch);
    headM.emissiveIntensity = 1.4 * lights;
    tailM.emissiveIntensity = 1.3 + 2.6 * brake;
    blinkM.emissiveIntensity = 4 * blink;
    blinkM.color.set(blink > 0.1 ? '#fbbf24' : '#b45309');
    puffs.forEach((p, i) => {
      const k = (time * 1.4 + i / puffs.length) % 1;
      p.position.set(CAR_LEN + 0.15 + k * 0.7, 0.28 + k * 0.45, 0.45 + k * 0.1);
      p.scale.setScalar(0.06 + k * 0.22);
      puffM[i].opacity = running * 0.3 * (1 - k);
      p.visible = running > 0.01;
    });
  }
  setMotion();
  setTrunk(1);
  return {
    car,
    setTrunk,
    setDrive,
    setMotion,
    wiperPos: new THREE.Vector3(250 * S, 218 * S, 0.25),
  };
}

// ---------- Christmas market at blue hour
export function makeMarket({ sticker } = {}) {
  const world = new THREE.Group();
  const r = rng(11);
  // ground: road with snowy cobbles, pavement
  const cobble = canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#5b6478';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 42)
      for (let x = (y / 42) % 2 ? 0 : 30; x < w; x += 62) {
        g.fillStyle = `hsl(220, 10%, ${36 + r() * 14}%)`;
        g.beginPath();
        g.ellipse(x, y, 27, 18, 0, 0, Math.PI * 2);
        g.fill();
      }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(241,245,249,${0.35 + r() * 0.5})`;
      g.beginPath();
      g.ellipse(r() * w, r() * h, 10 + r() * 60, 6 + r() * 26, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
  });
  cobble.wrapS = cobble.wrapT = THREE.RepeatWrapping;
  cobble.repeat.set(10, 6);
  const ground = mesh(
    new THREE.PlaneGeometry(80, 50),
    new THREE.MeshStandardMaterial({ map: cobble, roughness: 0.9 }),
    false,
  );
  ground.rotation.x = -Math.PI / 2;
  world.add(ground);
  const snowTex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#e8eef8';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(203,213,225,${r() * 0.5})`;
      g.beginPath();
      g.arc(r() * w, r() * h, 2 + r() * 10, 0, Math.PI * 2);
      g.fill();
    }
  });
  snowTex.wrapS = snowTex.wrapT = THREE.RepeatWrapping;
  snowTex.repeat.set(12, 2);
  const pavement = mesh(
    new THREE.BoxGeometry(80, 0.14, 4),
    new THREE.MeshStandardMaterial({ map: snowTex, roughness: 1 }),
    false,
  );
  pavement.position.set(0, 0.07, 3.0);
  world.add(pavement);
  const curb = mesh(new THREE.BoxGeometry(80, 0.16, 0.18), mat('#94a3b8'), false);
  curb.position.set(0, 0.08, 1.0);
  world.add(curb);

  // half-timbered houses
  function facadeTexture(base, rows) {
    const rr = rng(Math.floor(r() * 1000));
    return canvasTexture(512, 1024, (g, w, h) => {
      g.fillStyle = base;
      g.fillRect(0, 0, w, h);
      const fh = h / rows;
      g.strokeStyle = '#4a2c14';
      g.lineWidth = 16;
      for (let i = 0; i <= rows; i++) {
        g.beginPath();
        g.moveTo(0, i * fh);
        g.lineTo(w, i * fh);
        g.stroke();
      }
      for (const x of [8, w / 2, w - 8]) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
      g.lineWidth = 10;
      for (let i = 0; i < rows; i++) {
        g.beginPath();
        g.moveTo(8, (i + 1) * fh);
        g.lineTo(w / 2, i * fh);
        g.lineTo(w - 8, (i + 1) * fh);
        g.stroke();
      }
    });
  }
  function windowsTexture(rows, lit) {
    const rr = rng(rows * 31 + lit * 7);
    return canvasTexture(512, 1024, (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      const fh = h / rows;
      for (let i = 0; i < rows; i++)
        for (const x of [w * 0.25, w * 0.75]) {
          if (rr() > lit) continue;
          g.fillStyle = rr() > 0.3 ? '#ffcf6e' : '#ffb347';
          g.fillRect(x - 42, i * fh + fh * 0.28, 84, fh * 0.46);
        }
    });
  }
  const houses = [
    [-13, 5, 9, '#f5e6c8'],
    [-8, 4.6, 10.5, '#fde2c4'],
    [-3.4, 5.2, 8.5, '#f1e4d0'],
    [1.8, 4.8, 11, '#fbe8cf'],
    [6.6, 5, 9.5, '#efe0c6'],
    [11.6, 5.2, 10, '#f6dcc0'],
  ];
  for (const [x, w, hgt, base] of houses) {
    const rows = Math.round(hgt / 2.2);
    const f = facadeTexture(base, rows);
    const win = windowsTexture(rows, 0.7);
    const m = new THREE.MeshStandardMaterial({
      map: f,
      emissiveMap: win,
      emissive: '#ffffff',
      emissiveIntensity: 0.9,
      roughness: 0.9,
    });
    const box = mesh(
      new THREE.BoxGeometry(w, hgt, 3),
      [mat(base), mat(base), mat(base), mat(base), m, mat(base)],
      true,
    );
    box.position.set(x, hgt / 2, -16);
    world.add(box);
    const roof = new THREE.Shape();
    roof.moveTo(-w / 2 - 0.3, 0);
    roof.lineTo(0, w * 0.6);
    roof.lineTo(w / 2 + 0.3, 0);
    roof.lineTo(-w / 2 - 0.3, 0);
    const rg = new THREE.ExtrudeGeometry(roof, { depth: 3.4, bevelEnabled: false });
    rg.translate(0, 0, -1.7);
    const rm = mesh(rg, mat('#7f1d1d'));
    rm.position.set(x, hgt, -16);
    world.add(rm);
    const snowCap = mesh(rg.clone(), mat('#f8fafc', { roughness: 1 }));
    snowCap.position.set(x, hgt + 0.12, -16);
    snowCap.scale.set(0.97, 0.94, 1.02);
    world.add(snowCap);
  }

  // Christmas tree
  const tree = new THREE.Group();
  tree.add(mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.8, 12), mat('#5b3a1e')));
  tree.children[0].position.y = 0.4;
  const greens = ['#14532d', '#166534', '#15803d', '#166534'];
  for (let i = 0; i < 4; i++) {
    const cone = mesh(
      new THREE.ConeGeometry(2.4 - i * 0.48, 2.4, 20),
      mat(greens[i], { roughness: 0.9 }),
    );
    cone.position.y = 1.6 + i * 1.35;
    tree.add(cone);
    const snowRing = mesh(
      new THREE.ConeGeometry(2.42 - i * 0.48, 0.35, 20, 1, true),
      mat('#f1f5f9', { roughness: 1 }),
      false,
    );
    snowRing.position.y = 1.6 + i * 1.35 - 0.95;
    tree.add(snowRing);
  }
  const baubleCols = ['#ef4444', '#facc15', '#f59e0b', '#ef4444'];
  for (let i = 0; i < 46; i++) {
    const y = 0.9 + r() * 5.4;
    const rad = 2.4 * (1 - (y - 0.4) / 7.2) * 0.95;
    const a = r() * Math.PI * 2;
    const b = mesh(
      new THREE.SphereGeometry(0.09, 10, 8),
      glow(baubleCols[i % 4], i % 3 ? 0.8 : 3),
      false,
    );
    b.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
    tree.add(b);
  }
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? 0.18 : 0.42;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) star.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else star.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const st = mesh(
    new THREE.ExtrudeGeometry(star, { depth: 0.08, bevelEnabled: false }),
    glow('#fde047', 4),
    false,
  );
  st.position.set(0, 7.4, 0);
  tree.add(st);
  tree.position.set(-1.5, 0, -10);
  world.add(tree);

  // stalls
  function signTexture(text) {
    return canvasTexture(512, 128, (g, w, h) => {
      g.fillStyle = '#14532d';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#facc15';
      g.lineWidth = 8;
      g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = '#fef3c7';
      g.font = '800 72px Jakarta, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2, h / 2 + 4);
    });
  }
  const stalls = {};
  function stall(name, x, z, label) {
    const s = new THREE.Group();
    const wood = mat('#92400e', { roughness: 0.9 });
    const back = mesh(new THREE.BoxGeometry(3, 2.4, 0.1), wood);
    back.position.set(0, 1.2, -1);
    s.add(back);
    for (const sx of [-1, 1]) {
      const side = mesh(new THREE.BoxGeometry(0.1, 2.4, 2), wood);
      side.position.set(1.5 * sx, 1.2, 0);
      s.add(side);
    }
    const counter = mesh(new THREE.BoxGeometry(3, 1.05, 0.5), mat('#78350f'));
    counter.position.set(0, 0.525, 0.8);
    s.add(counter);
    const top = mesh(new THREE.BoxGeometry(3.1, 0.06, 0.6), mat('#b45309'));
    top.position.set(0, 1.08, 0.8);
    s.add(top);
    const inside = mesh(new THREE.PlaneGeometry(2.9, 1.2), glow('#ffb35c', 0.3), false);
    inside.position.set(0, 1.7, -0.94);
    s.add(inside);
    const roof = new THREE.Shape();
    roof.moveTo(-1.8, 0);
    roof.lineTo(0, 0.9);
    roof.lineTo(1.8, 0);
    roof.lineTo(-1.8, 0);
    const rg = new THREE.ExtrudeGeometry(roof, { depth: 2.6, bevelEnabled: false });
    rg.translate(0, 0, -1.3);
    const rf = mesh(rg, mat('#7c2d12'));
    rf.position.y = 2.4;
    s.add(rf);
    const snowR = mesh(rg.clone(), mat('#f8fafc', { roughness: 1 }));
    snowR.position.y = 2.48;
    snowR.scale.set(0.98, 0.92, 1.02);
    s.add(snowR);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.45),
      new THREE.MeshStandardMaterial({
        map: signTexture(label),
        emissive: '#ffffff',
        emissiveMap: signTexture(label),
        emissiveIntensity: 0.4,
      }),
    );
    sign.position.set(0, 2.55, 1.32);
    s.add(sign);
    // garland lights along the front edge
    for (let i = 0; i < 14; i++) {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 6),
        glow(['#fde68a', '#fca5a5', '#86efac', '#93c5fd'][i % 4], 4),
      );
      const k = i / 13;
      b.position.set(-1.5 + k * 3, 2.35 - Math.sin(k * Math.PI) * 0.15, 1.25);
      s.add(b);
    }
    const light = new THREE.PointLight('#ffb35c', 7, 7, 2);
    light.position.set(0, 2, 0.6);
    s.add(light);
    s.position.set(x, 0, z);
    world.add(s);
    stalls[name] = s;
    return s;
  }
  stall('lebkuchen', -5.6, -6, 'Lebkuchen');
  stall('gluehwein', 4.2, -5.2, 'Glühwein');
  stall('crepes', -10.5, -7.5, 'Crêpes');
  stall('bratwurst', 9.8, -8.5, 'Bratwurst');
  stall('maronen', -15, -10, 'Maronen');
  stall('kerzen', 3.5, -13, 'Kerzen');

  // the entrance arch with the big „Weihnachtsmarkt“ sign
  const arch = new THREE.Group();
  const post = mat('#5b2a0e', { roughness: 0.9 });
  const fir = mat('#14532d', { roughness: 1 });
  for (const sx of [-1, 1]) {
    const p = mesh(new THREE.BoxGeometry(0.3, 4.6, 0.3), post);
    p.position.set(sx * 3.6, 2.3, 0);
    arch.add(p);
    const g = mesh(new THREE.CylinderGeometry(0.28, 0.28, 4.4, 10), fir);
    g.position.set(sx * 3.6, 2.2, 0.05);
    arch.add(g);
  }
  const plank = canvasTexture(1024, 200, (g, w, h) => {
    g.fillStyle = '#7f1d1d';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#facc15';
    g.lineWidth = 10;
    g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = '#fde68a';
    g.font = '800 120px Jakarta, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('Weihnachtsmarkt', w / 2, h / 2 + 6);
  });
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 1.5, 0.12),
    new THREE.MeshStandardMaterial({
      map: plank,
      emissive: '#ffffff',
      emissiveMap: plank,
      emissiveIntensity: 0.55,
      roughness: 0.7,
    }),
  );
  board.position.set(0, 4.9, 0);
  arch.add(board);
  const garland = mesh(new THREE.CylinderGeometry(0.16, 0.16, 7.9, 10), fir);
  garland.rotation.z = Math.PI / 2;
  garland.position.set(0, 5.72, 0.02);
  arch.add(garland);
  for (let i = 0; i < 30; i++) {
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 8, 6),
      glow(['#fde68a', '#fca5a5', '#86efac', '#93c5fd'][i % 4], 5),
    );
    b.position.set(-3.85 + (i / 29) * 7.7, 5.8, 0.18);
    arch.add(b);
  }
  const archStar = mesh(new THREE.OctahedronGeometry(0.35, 0), glow('#fde047', 3), false);
  archStar.position.set(0, 6.25, 0);
  archStar.scale.set(1, 1.3, 0.3);
  arch.add(archStar);
  arch.position.set(-8.2, 0, -11.5);
  arch.rotation.y = 0.45;
  world.add(arch);

  // string lights across the square
  const bulbGeo = new THREE.SphereGeometry(0.06, 8, 6);
  const bulbCols = ['#fde68a', '#fca5a5', '#86efac', '#93c5fd'].map((c) => glow(c, 5));
  for (const [z, y0] of [
    [-8, 6.2],
    [-12, 7.2],
  ]) {
    for (let i = 0; i < 40; i++) {
      const k = i / 39;
      const b = new THREE.Mesh(bulbGeo, bulbCols[i % 4]);
      b.position.set(-16 + k * 32, y0 - Math.sin(k * Math.PI * 3) ** 2 * 1.2, z);
      world.add(b);
    }
  }
  // street lamp
  const lamp = new THREE.Group();
  const pole = mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 4.2, 12),
    mat('#1f2937', { metalness: 0.6, roughness: 0.4 }),
  );
  pole.position.y = 2.1;
  lamp.add(pole);
  const head = mesh(new THREE.CylinderGeometry(0.22, 0.12, 0.35, 12), glow('#ffe9a8', 3), false);
  head.position.y = 4.3;
  lamp.add(head);
  const ll = new THREE.PointLight('#ffd68a', 12, 9, 2);
  ll.position.y = 4.1;
  lamp.add(ll);
  lamp.position.set(-2.6, 0, 2.6);
  world.add(lamp);
  return { world, stalls, tree };
}

// ---------- falling snow
export function makeSnow(count = 2600, box = [40, 14, 30], center = [0, 0, 0]) {
  const geo = new THREE.BufferGeometry();
  const base = new Float32Array(count * 3);
  const r = rng(5);
  for (let i = 0; i < count; i++) {
    base[i * 3] = (r() - 0.5) * box[0];
    base[i * 3 + 1] = r() * box[1];
    base[i * 3 + 2] = (r() - 0.5) * box[2];
  }
  const pos = new Float32Array(base);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sprite = canvasTexture(64, 64, (g) => {
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.5, 'rgba(255,255,255,0.8)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
  });
  const pts = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 0.07,
      map: sprite,
      transparent: true,
      depthWrite: false,
      color: '#ffffff',
    }),
  );
  pts.position.set(...center);
  function update(t, wind = 0) {
    for (let i = 0; i < count; i++) {
      const sp = 0.5 + (i % 7) * 0.08;
      let y = base[i * 3 + 1] - t * sp;
      y = ((y % box[1]) + box[1]) % box[1];
      pos[i * 3 + 1] = y;
      pos[i * 3] = base[i * 3] + Math.sin(t * 0.8 + i) * 0.15 + wind;
      pos[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 0.6 + i * 0.7) * 0.1;
    }
    geo.attributes.position.needsUpdate = true;
  }
  update(0);
  return { points: pts, update };
}

// ---------- the windshield close-up set (built away from the market so it gets its own light)
export function makeWindshield(stickerTex) {
  const g = new THREE.Group();
  const r = rng(21);
  const dash = mesh(
    new RoundedBoxGeometry(3, 0.3, 1.2, 3, 0.08),
    mat('#1f2937', { roughness: 0.8 }),
  );
  dash.position.set(0, -0.75, -0.4);
  g.add(dash);
  const interior = mesh(new THREE.PlaneGeometry(6, 4), mat('#0b1020', { roughness: 1 }), false);
  interior.position.set(0, 0, -1.6);
  g.add(interior);
  const st = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.62),
    new THREE.MeshStandardMaterial({
      map: stickerTex,
      roughness: 0.6,
      emissive: '#ffffff',
      emissiveMap: stickerTex,
      emissiveIntensity: 0.25,
    }),
  );
  st.position.set(0.05, 0.05, -0.03);
  g.add(st);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 3),
    new THREE.MeshPhysicalMaterial({
      color: '#9fc3dc',
      roughness: 0.05,
      transmission: 0,
      transparent: true,
      opacity: 0.18,
      clearcoat: 1,
    }),
  );
  g.add(glass);
  // snowflakes stuck on the glass
  const flake = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.4,
    transparent: true,
    opacity: 0.9,
  });
  for (let i = 0; i < 60; i++) {
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.008 + r() * 0.02, 6), flake);
    f.position.set((r() - 0.5) * 2.4, (r() - 0.5) * 1.8, 0.005);
    g.add(f);
  }
  // frame / A-pillar and bonnet edge
  const frameM = mat('#c7ccd4', { roughness: 0.3, metalness: 0.5 });
  const top = mesh(new THREE.BoxGeometry(4, 0.12, 0.1), frameM);
  top.position.set(0, 1.05, 0.02);
  g.add(top);
  const bonnet = mesh(new THREE.BoxGeometry(4, 0.6, 0.6), frameM);
  bonnet.position.set(0, -1.1, 0.3);
  bonnet.rotation.x = -0.4;
  g.add(bonnet);
  const glint = new THREE.Mesh(
    new THREE.PlaneGeometry(0.18, 3),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 }),
  );
  glint.position.z = 0.01;
  glint.rotation.z = 0.35;
  g.add(glint);
  const light = new THREE.PointLight('#ffe4b5', 6, 6, 2);
  light.position.set(0.8, 0.8, 1.6);
  g.add(light);
  return { group: g, glint };
}

export async function loadImageTexture(url, size = 1024) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return canvasTexture(size, size, (g) => g.drawImage(img, 0, 0, size, size));
}

// ---------- Paris: a quai on the Seine at dusk, the Eiffel Tower across the river, a café on the near side
export function baguette() {
  const g = new THREE.Group();
  const b = mesh(new THREE.CapsuleGeometry(0.035, 0.5, 6, 14), mat('#d08a3c', { roughness: 0.8 }));
  b.rotation.x = Math.PI / 2 - 0.5;
  b.position.set(0, 0.02, 0.12);
  g.add(b);
  for (let i = -2; i <= 2; i++) {
    const cut = mesh(new THREE.BoxGeometry(0.05, 0.012, 0.018), mat('#f2c57c'), false);
    cut.position.set(0, 0.055 + i * 0.05 * Math.cos(0.5) * -1, 0.12 + i * 0.1);
    cut.rotation.x = -0.5;
    cut.visible = false;
    g.add(cut);
  }
  const paper = mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.18, 12, 1, true), mat('#f5f0e1'));
  paper.rotation.x = Math.PI / 2 - 0.5;
  paper.position.set(0, -0.06, -0.02);
  g.add(paper);
  return g;
}
export function espresso() {
  const g = new THREE.Group();
  const cup = mesh(
    new THREE.CylinderGeometry(0.035, 0.028, 0.055, 16),
    mat('#f8fafc', { roughness: 0.3 }),
  );
  g.add(cup);
  const coffee = mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.004, 16), mat('#3b2314'), false);
  coffee.position.y = 0.026;
  g.add(coffee);
  const saucer = mesh(
    new THREE.CylinderGeometry(0.06, 0.055, 0.008, 20),
    mat('#f8fafc', { roughness: 0.3 }),
  );
  saucer.position.y = -0.03;
  g.add(saucer);
  return g;
}

function haussmannTexture(lit, seed) {
  const r = rng(seed);
  return canvasTexture(256, 512, (g, w, h) => {
    g.fillStyle = '#e4d6b8';
    g.fillRect(0, 0, w, h);
    // stone joints
    g.strokeStyle = 'rgba(120,100,70,0.25)';
    g.lineWidth = 1;
    for (let y = 0; y < h; y += 12) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    const floors = 6;
    const fh = h / (floors + 0.6);
    for (let f = 0; f < floors; f++) {
      const y = h - (f + 1) * fh + fh * 0.18;
      for (let i = 0; i < 3; i++) {
        const x = 22 + i * 80;
        const on = r() < lit;
        g.fillStyle = on ? (r() < 0.5 ? '#ffd27a' : '#ffb45e') : '#2b3346';
        g.fillRect(x, y, 52, fh * 0.62);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(x + 25, y, 2, fh * 0.62);
        // balcony rails on floors 2 and 5
        if (f === 1 || f === 4) {
          g.fillStyle = '#1f2430';
          g.fillRect(x - 6, y + fh * 0.5, 64, 4);
          for (let k = 0; k < 9; k++) g.fillRect(x - 4 + k * 7.5, y + fh * 0.5, 2, fh * 0.14);
        }
      }
    }
    // ground floor shop
    g.fillStyle = '#4a2a1c';
    g.fillRect(0, h - fh * 0.95, w, fh * 0.95);
    g.fillStyle = r() < 0.7 ? '#ffcf8a' : '#2b3346';
    g.fillRect(18, h - fh * 0.8, w - 36, fh * 0.6);
  });
}
function haussmann(w, hgt, d, lit, seed) {
  const g = new THREE.Group();
  const tex = haussmannTexture(lit, seed);
  const facade = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: '#ffffff',
    emissiveMap: tex,
    emissiveIntensity: 0.22,
    roughness: 0.9,
  });
  const side = mat('#d9c9a8', { roughness: 0.95 });
  const box = mesh(new THREE.BoxGeometry(w, hgt, d), [side, side, side, side, facade, side]);
  box.position.y = hgt / 2;
  g.add(box);
  // grey-blue mansard roof with dormers
  const roof = new THREE.Shape();
  roof.moveTo(-d / 2, 0);
  roof.lineTo(-d / 2 + 0.9, 2.4);
  roof.lineTo(d / 2 - 0.9, 2.4);
  roof.lineTo(d / 2, 0);
  roof.lineTo(-d / 2, 0);
  const rg = new THREE.ExtrudeGeometry(roof, { depth: w, bevelEnabled: false });
  rg.translate(0, 0, -w / 2);
  const rf = mesh(rg, mat('#4b5a6e', { roughness: 0.7, metalness: 0.2 }));
  rf.rotation.y = Math.PI / 2;
  rf.position.y = hgt;
  g.add(rf);
  for (let i = 0; i < Math.floor(w / 2.2); i++) {
    const dm = mesh(new THREE.BoxGeometry(0.7, 0.9, 0.5), mat('#e4d6b8'));
    dm.position.set(-w / 2 + 1.2 + i * 2.2, hgt + 0.9, d / 2 - 0.55);
    g.add(dm);
    const win = mesh(
      new THREE.PlaneGeometry(0.4, 0.5),
      glow(i % 3 ? '#ffcf8a' : '#2b3346', 0.6),
      false,
    );
    win.position.set(-w / 2 + 1.2 + i * 2.2, hgt + 0.85, d / 2 - 0.29);
    g.add(win);
  }
  // chimneys
  for (const x of [-w / 3, w / 4]) {
    const c = mesh(new THREE.BoxGeometry(0.5, 1.2, 0.8), mat('#b8a27f'));
    c.position.set(x, hgt + 2.6, 0);
    g.add(c);
  }
  return g;
}

function eiffelTower(H = 45) {
  const g = new THREE.Group();
  // half-width of the tower at height h (the classic curve: wide feet, first and second floor, slim top)
  const hw = (h) => {
    const k = h / H;
    return 0.62 * H * Math.pow(1 - k, 2.6) * 0.35 + 0.012 * H;
  };
  const iron = new THREE.MeshStandardMaterial({
    color: '#6b4a2b',
    emissive: '#ff9f3a',
    emissiveIntensity: 0.55,
    roughness: 0.6,
    metalness: 0.3,
  });
  const bright = glow('#ffc26b', 1.6);
  // four curved legs
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const h = (i / 24) * H * 0.93;
      const w = hw(h);
      pts.push(new THREE.Vector3(sx * w, h, sz * w));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const r0 = 0.045 * H * 0.35;
    const tube = new THREE.TubeGeometry(curve, 48, r0, 6, false);
    // thinner towards the top
    const pos = tube.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const c = curve.getPoint(Math.min(1, Math.max(0, y / (H * 0.93))));
      const t = 1 - 0.75 * (y / H);
      pos.setX(i, c.x + (pos.getX(i) - c.x) * t);
      pos.setZ(i, c.z + (pos.getZ(i) - c.z) * t);
    }
    tube.computeVertexNormals();
    g.add(mesh(tube, iron, false));
  }
  // lattice rings and diagonal braces between the legs
  const levels = 22;
  for (let i = 1; i < levels; i++) {
    const h = (i / levels) * H * 0.9;
    const w = hw(h);
    const th = 0.006 * H;
    for (let s = 0; s < 4; s++) {
      const bar = mesh(new THREE.BoxGeometry(2 * w, th, th), iron, false);
      bar.position.y = h;
      if (s < 2) bar.position.z = s ? w : -w;
      else {
        bar.rotation.y = Math.PI / 2;
        bar.position.x = s === 2 ? w : -w;
      }
      g.add(bar);
    }
  }
  // platforms
  for (const [hk, ext] of [
    [0.12, 0.1],
    [0.38, 0.06],
    [0.9, 0.03],
  ]) {
    const h = hk * H;
    const w = hw(h) + ext * H * 0.3;
    const p = mesh(new THREE.BoxGeometry(2 * w, 0.03 * H, 2 * w), iron, false);
    p.position.y = h;
    g.add(p);
    const rim = mesh(new THREE.BoxGeometry(2 * w + 0.1, 0.008 * H, 2 * w + 0.1), bright, false);
    rim.position.y = h + 0.018 * H;
    g.add(rim);
  }
  // arches between the feet
  for (let s = 0; s < 4; s++) {
    const w = hw(0.06 * H);
    const arch = mesh(new THREE.TorusGeometry(w * 0.9, 0.012 * H, 6, 24, Math.PI), iron, false);
    arch.position.y = 0.035 * H;
    arch.rotation.y = (s * Math.PI) / 2;
    arch.position.x = s === 1 ? w : s === 3 ? -w : 0;
    arch.position.z = s === 0 ? w : s === 2 ? -w : 0;
    g.add(arch);
  }
  // spire and beacon
  const spire = mesh(new THREE.ConeGeometry(0.02 * H, 0.1 * H, 8), iron, false);
  spire.position.y = H * 0.98;
  g.add(spire);
  const beacon = mesh(new THREE.SphereGeometry(0.02 * H, 12, 10), glow('#fff3c4', 4), false);
  beacon.position.y = H * 1.03;
  g.add(beacon);
  // sparkles: little lights all over the tower, switched on and off in update()
  const N = 420;
  const r = rng(77);
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const h = r() * H * 0.95;
    const w = hw(h);
    const side = Math.floor(r() * 4);
    const u = (r() * 2 - 1) * w;
    const x = side < 2 ? u : side === 2 ? w : -w;
    const z = side >= 2 ? u : side === 0 ? w : -w;
    pos.set([x, h, z], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const alpha = new Float32Array(N);
  geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
  const sparkM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { size: { value: 90 } },
    vertexShader:
      'attribute float alpha; varying float vA; uniform float size; void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader:
      'varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); float a = vA * smoothstep(0.5, 0.0, d); gl_FragColor = vec4(1.0, 0.97, 0.85, a); }',
  });
  const sparks = new THREE.Points(geo, sparkM);
  g.add(sparks);
  function update(t, on = 1) {
    for (let i = 0; i < N; i++) {
      const ph = Math.sin(t * (9 + (i % 7)) + i * 12.9898) * 43758.5453;
      const f = ph - Math.floor(ph);
      alpha[i] = on * (f > 0.72 ? 1 : 0);
    }
    geo.attributes.alpha.needsUpdate = true;
    beacon.material.emissiveIntensity = 3 + 2 * Math.sin(t * 3);
  }
  update(0);
  return { group: g, update };
}

function parisLamp(withLight) {
  const lamp = new THREE.Group();
  const black = mat('#141821', { metalness: 0.5, roughness: 0.4 });
  const base = mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.5, 10), black);
  base.position.y = 0.25;
  lamp.add(base);
  const pole = mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.6, 10), black);
  pole.position.y = 2.2;
  lamp.add(pole);
  const lantern = mesh(new THREE.CylinderGeometry(0.2, 0.12, 0.45, 6), glow('#ffd58a', 2.6), false);
  lantern.position.y = 4.15;
  lamp.add(lantern);
  const cap = mesh(new THREE.ConeGeometry(0.26, 0.25, 6), black);
  cap.position.y = 4.5;
  lamp.add(cap);
  if (withLight) {
    const l = new THREE.PointLight('#ffcf8a', 10, 10, 2);
    l.position.y = 4.0;
    lamp.add(l);
  }
  return lamp;
}
function planeTree(seed) {
  const r = rng(seed);
  const t = new THREE.Group();
  const trunk = mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 3.4, 8),
    mat('#8a7a5c', { roughness: 1 }),
  );
  trunk.position.y = 1.7;
  t.add(trunk);
  const leaves = mat('#3f5f2a', { roughness: 1 });
  for (let i = 0; i < 6; i++) {
    const b = mesh(new THREE.SphereGeometry(0.9 + r() * 0.5, 12, 10), leaves);
    b.position.set((r() - 0.5) * 1.6, 3.6 + r() * 1.2, (r() - 0.5) * 1.6);
    t.add(b);
  }
  return t;
}

export function makeParis() {
  const world = new THREE.Group();
  // street and near sidewalk
  const street = mesh(new THREE.PlaneGeometry(160, 6), mat('#353a45', { roughness: 0.85 }), false);
  street.rotation.x = -Math.PI / 2;
  street.position.set(0, 0, -0.6);
  world.add(street);
  const cobbleTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#7d766c';
    g.fillRect(0, 0, w, h);
    const r = rng(5);
    for (let y = 0; y < h; y += 16)
      for (let x = (y / 16) % 2 ? -8 : 0; x < w; x += 16) {
        const v = 100 + Math.floor(r() * 40);
        g.fillStyle = `rgb(${v + 10},${v + 4},${v - 6})`;
        g.fillRect(x + 1, y + 1, 14, 14);
      }
  });
  cobbleTex.wrapS = cobbleTex.wrapT = THREE.RepeatWrapping;
  cobbleTex.repeat.set(60, 3);
  const walk = mesh(
    new THREE.BoxGeometry(160, 0.14, 6),
    mat('#ffffff', { map: cobbleTex, roughness: 0.9 }),
    false,
  );
  walk.position.set(0, 0.07, 5.0);
  world.add(walk);
  const kerb = mesh(new THREE.BoxGeometry(160, 0.16, 0.25), mat('#b8b2a6'), false);
  kerb.position.set(0, 0.08, 2.0);
  world.add(kerb);
  // quai: parapet behind the parked car, the river below it
  const stone = mat('#cbbd9c', { roughness: 0.95 });
  const parapet = mesh(new THREE.BoxGeometry(160, 0.95, 0.5), stone);
  parapet.position.set(0, 0.47, -3.0);
  world.add(parapet);
  const capStone = mesh(new THREE.BoxGeometry(160, 0.1, 0.62), mat('#ddd0b2'));
  capStone.position.set(0, 0.99, -3.0);
  world.add(capStone);
  const river = mesh(
    new THREE.PlaneGeometry(400, 70),
    new THREE.MeshStandardMaterial({ color: '#0f1d3d', roughness: 0.18, metalness: 0.7 }),
    false,
  );
  river.rotation.x = -Math.PI / 2;
  river.position.set(0, -3, -38);
  world.add(river);
  // shimmering reflections of the far bank's lights on the water
  const reflections = [];
  const rr = rng(13);
  for (let i = 0; i < 26; i++) {
    const m = new THREE.MeshBasicMaterial({
      color: rr() < 0.5 ? '#ffcf7a' : '#ffb45e',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(0.5 + rr() * 0.8, 10 + rr() * 14), m);
    q.rotation.x = -Math.PI / 2;
    q.position.set(-70 + rr() * 140, -2.97, -45 + rr() * 8);
    world.add(q);
    reflections.push({ q, ph: rr() * 6 });
  }
  // the tower's reflection
  const towerRefl = new THREE.Mesh(
    new THREE.PlaneGeometry(3, 34),
    new THREE.MeshBasicMaterial({
      color: '#ffad4a',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  towerRefl.rotation.x = -Math.PI / 2;
  towerRefl.position.set(-12, -2.96, -40);
  world.add(towerRefl);
  // far bank: a row of Haussmann buildings
  const fb = rng(31);
  for (let x = -90; x < 90; ) {
    const w = 7 + fb() * 5;
    const h = 11 + fb() * 6;
    const b = haussmann(w, h, 9, 0.55, Math.floor(fb() * 1000));
    b.position.set(x + w / 2, -3, -64 - fb() * 3);
    world.add(b);
    x += w + 0.4;
  }
  // a pleasure boat with lit windows gliding along the river
  const boat = new THREE.Group();
  const hull = mesh(new THREE.BoxGeometry(14, 1.0, 3), mat('#1e293b'));
  boat.add(hull);
  const cabin = mesh(
    new THREE.BoxGeometry(11, 1.1, 2.6),
    mat('#0f172a', { roughness: 0.2, metalness: 0.4 }),
  );
  cabin.position.y = 1.05;
  boat.add(cabin);
  for (let i = 0; i < 9; i++) {
    const wnd = mesh(new THREE.PlaneGeometry(0.8, 0.55), glow('#ffe1a0', 1.6), false);
    wnd.position.set(-4.6 + i * 1.15, 1.1, 1.31);
    boat.add(wnd);
  }
  const deckLights = mesh(new THREE.BoxGeometry(11.2, 0.06, 2.7), glow('#fff1c2', 2), false);
  deckLights.position.y = 1.62;
  boat.add(deckLights);
  boat.position.set(20, -2.4, -24);
  world.add(boat);
  // the Eiffel Tower across the river
  const tower = eiffelTower(45);
  tower.group.position.set(-14, -3, -112);
  world.add(tower.group);
  // lamps and plane trees along the quai
  for (const x of [-16, -8, 8, 16]) {
    const l = parisLamp(Math.abs(x) <= 8);
    l.position.set(x, 0, -2.4);
    world.add(l);
  }
  for (const [x, s] of [
    [-22, 1],
    [-12, 2],
    [12, 3],
    [21, 4],
  ]) {
    const t = planeTree(s);
    t.position.set(x, 0, -2.2);
    world.add(t);
  }
  // café on the near side (Clara's table)
  const cafe = new THREE.Group();
  const bld = haussmann(9, 16, 7, 0.6, 99);
  bld.rotation.y = Math.PI;
  bld.position.set(0, 0, 3.5);
  cafe.add(bld);
  const awningTex = canvasTexture(512, 128, (g, w, h) => {
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#f8fafc' : '#b91c1c';
      g.fillRect((i * w) / 16, 0, w / 16 + 1, h);
    }
    g.fillStyle = '#7f1d1d';
    g.fillRect(0, h - 46, w, 46);
    g.fillStyle = '#fde68a';
    g.font = '800 34px Jakarta, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('CAFÉ LUMIÈRE', w / 2, h - 22);
  });
  const awning = mesh(new THREE.BoxGeometry(8.6, 0.06, 1.8), [
    mat('#b91c1c'),
    mat('#b91c1c'),
    mat('#ffffff', { map: awningTex }),
    mat('#7f1d1d'),
    mat('#b91c1c'),
    mat('#b91c1c'),
  ]);
  awning.rotation.x = -0.35;
  awning.position.set(0, 3.0, -0.25);
  cafe.add(awning);
  const valance = mesh(
    new THREE.PlaneGeometry(8.6, 0.55),
    new THREE.MeshStandardMaterial({
      map: awningTex,
      emissive: '#ffffff',
      emissiveMap: awningTex,
      emissiveIntensity: 0.3,
    }),
    false,
  );
  valance.rotation.y = Math.PI;
  valance.position.set(0, 2.45, -1.1);
  cafe.add(valance);
  const glowIn = new THREE.PointLight('#ffb866', 4, 8, 2);
  glowIn.position.set(0, 2.2, -0.6);
  cafe.add(glowIn);
  // bistro tables
  const tables = [];
  for (const x of [-2.4, 0.2, 2.6]) {
    const t = new THREE.Group();
    const top = mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.03, 20),
      mat('#d1d5db', { metalness: 0.6, roughness: 0.3 }),
    );
    top.position.y = 1.05;
    t.add(top);
    const leg = mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.05, 8),
      mat('#111827', { metalness: 0.6 }),
    );
    leg.position.y = 0.52;
    t.add(leg);
    const foot = mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 0.03, 16),
      mat('#111827', { metalness: 0.6 }),
    );
    foot.position.y = 0.02;
    t.add(foot);
    t.position.set(x, 0.14, -1.4);
    cafe.add(t);
    tables.push(t);
  }
  // string lights under the awning
  for (let i = 0; i < 18; i++) {
    const k = i / 17;
    const b = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 8, 6),
      glow(['#fde68a', '#fca5a5', '#86efac', '#93c5fd'][i % 4], 4),
    );
    b.position.set(-4.1 + k * 8.2, 2.25 - Math.sin(k * Math.PI * 2) ** 2 * 0.12, -1.18);
    cafe.add(b);
  }
  cafe.position.set(-12, 0, 6.2);
  world.add(cafe);

  function update(t) {
    tower.update(t);
    boat.position.x = 22 - t * 1.1;
    for (const { q, ph } of reflections) q.material.opacity = 0.22 + 0.16 * Math.sin(t * 2.2 + ph);
    towerRefl.material.opacity = 0.35 + 0.1 * Math.sin(t * 1.7);
  }
  update(0);
  return { world, update, cafe, tables, tower };
}
