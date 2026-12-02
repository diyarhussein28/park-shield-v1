// 3D building blocks for the ad episodes (three.js, rendered in headless Chromium by render-episode.mjs).
// Stylised characters made of rounded primitives, a hatchback car, a Christmas market at blue hour, snow.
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
    sleeve: '#d6c3a0',
    coat: '#d6c3a0',
    pants: '#d8c4a0',
    shoes: '#e5e7eb',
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
  const mSkin = mat(SKIN, { roughness: 0.6 });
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
    // open beige coat over the blue hoodie: two front panels and the back
    const mCoat = mat(look.coat, { roughness: 0.85 });
    const back = mesh(new RoundedBoxGeometry(0.4, 0.62, 0.1, 3, 0.04), mCoat);
    back.position.set(0, 1.08, -0.1);
    body.add(back);
    for (const sx of [1, -1]) {
      const panel = mesh(new RoundedBoxGeometry(0.13, 0.62, 0.26, 3, 0.04), mCoat);
      panel.position.set(0.15 * sx, 1.08, 0.02);
      body.add(panel);
      const lapel = mesh(new RoundedBoxGeometry(0.06, 0.2, 0.03, 2, 0.01), mat('#bfa77f'));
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
  // scarf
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
  const nose = mesh(new THREE.SphereGeometry(0.022, 12, 10), mat('#eab08f'), false);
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
    lL: [s * A, Math.max(0, -Math.cos(phase)) * (run ? 1.2 : 0.6)],
    lR: [-s * A, Math.max(0, Math.cos(phase)) * (run ? 1.2 : 0.6)],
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

// ---------- the car: side profile of the 2D car (art.js), extruded; front at -x, rear (tailgate) at +x
const S = 0.0045; // 2D units → metres (905 units ≈ 4.07 m)
function profile(points) {
  const sh = new THREE.Shape();
  sh.moveTo(points[0][0] * S, points[0][1] * S);
  for (const p of points.slice(1)) {
    if (p.length === 2) sh.lineTo(p[0] * S, p[1] * S);
    else sh.bezierCurveTo(p[0] * S, p[1] * S, p[2] * S, p[3] * S, p[4] * S, p[5] * S);
  }
  return sh;
}
export function makeCar({ color = '#c7ccd4', sticker = null } = {}) {
  const car = new THREE.Group();
  const width = 1.62;
  const body = profile([
    [0, 70],
    [0, 150],
    [0, 175, 20, 185, 60, 190],
    [230, 200],
    [280, 290, 330, 320, 420, 322],
    [620, 322],
    [700, 320, 760, 280, 820, 205],
    [880, 195],
    [900, 190, 905, 170, 905, 150],
    [905, 70],
    [905, 55, 895, 50, 880, 50],
    [25, 50],
    [10, 50, 0, 55, 0, 70],
  ]);
  const geo = new THREE.ExtrudeGeometry(body, {
    depth: width - 0.16,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 6,
    curveSegments: 24,
  });
  geo.translate(0, 0, -(width - 0.16) / 2);
  const paint = mat(color, { roughness: 0.3, metalness: 0.15 });
  car.add(mesh(geo, paint));
  // glass: windshield, side windows (slightly proud of the body)
  const glassM = new THREE.MeshPhysicalMaterial({
    color: '#1e293b',
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1,
    transparent: true,
    opacity: 0.85,
  });
  const windows = profile([
    [250, 205],
    [295, 280, 335, 305, 420, 308],
    [615, 308],
    [690, 305, 740, 270, 790, 205],
  ]);
  const wgeo = new THREE.ExtrudeGeometry(windows, {
    depth: width + 0.005,
    bevelEnabled: false,
    curveSegments: 20,
  });
  wgeo.translate(0, 0, -(width + 0.005) / 2);
  car.add(mesh(wgeo, glassM, false));
  const pillar = mesh(new THREE.BoxGeometry(0.06, 0.48, width + 0.02), paint);
  pillar.position.set(527 * S, 256 * S, 0);
  car.add(pillar);
  // lights
  for (const z of [-0.6, 0.6]) {
    const hl = mesh(new THREE.SphereGeometry(0.09, 16, 12), glow('#fffbe6', 0.4), false);
    hl.position.set(0.04, 150 * S, z);
    hl.scale.set(0.5, 1, 1.3);
    car.add(hl);
    const tl = mesh(new RoundedBoxGeometry(0.06, 0.18, 0.28, 2, 0.02), glow('#dc2626', 1.2), false);
    tl.position.set(905 * S + 0.06, 160 * S, z);
    car.add(tl);
  }
  // wheels
  for (const x of [180, 730])
    for (const z of [-0.72, 0.72]) {
      const w = new THREE.Group();
      const tyre = mesh(
        new THREE.CylinderGeometry(0.33, 0.33, 0.24, 28),
        mat('#111827', { roughness: 0.9 }),
      );
      tyre.rotation.x = Math.PI / 2;
      w.add(tyre);
      const rim = mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.25, 20),
        mat('#9ca3af', { roughness: 0.3, metalness: 0.8 }),
      );
      rim.rotation.x = Math.PI / 2;
      w.add(rim);
      w.position.set(x * S, 0.33, z);
      car.add(w);
    }
  // trunk interior with presents (visible when the tailgate is up)
  const trunk = new THREE.Group();
  const inner = mesh(
    new THREE.BoxGeometry(0.62, 0.45, 1.36),
    mat('#0f172a', { roughness: 1 }),
    false,
  );
  inner.position.set(3.72, 0.92, 0);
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
    const w = 0.24 + r() * 0.12;
    const g = gift(w, 0.18 + r() * 0.14, w, c, rib);
    g.position.set(3.62 + (i % 2) * 0.22, 1.08 + Math.floor(i / 4) * 0.1, -0.48 + (i % 3) * 0.45);
    g.rotation.y = r() * 0.6;
    trunk.add(g);
  });
  car.add(trunk);
  // tailgate: hinged at the rear end of the roof
  const hinge = new THREE.Group();
  hinge.position.set(3.0, 1.43, 0);
  const lid = new THREE.Group();
  const panel = mesh(new RoundedBoxGeometry(0.05, 0.95, 1.5, 3, 0.02), paint);
  panel.position.set(0.47, -0.4, 0);
  panel.rotation.z = 0.78;
  lid.add(panel);
  const rearGlass = mesh(new RoundedBoxGeometry(0.03, 0.5, 1.3, 2, 0.01), glassM, false);
  rearGlass.position.set(0.33, -0.26, 0);
  rearGlass.rotation.z = 0.78;
  rearGlass.position.x += 0.035;
  lid.add(rearGlass);
  hinge.add(lid);
  car.add(hinge);
  // the sticker behind the windshield (inside, passenger side)
  if (sticker) {
    const st = new THREE.Mesh(
      new THREE.PlaneGeometry(0.14, 0.14),
      new THREE.MeshStandardMaterial({ map: sticker, roughness: 0.6 }),
    );
    st.position.set(275 * S, 228 * S, 0.62);
    st.rotation.y = -Math.PI / 2;
    st.rotation.x = 0;
    st.rotation.order = 'YXZ';
    st.rotation.x = -0.9;
    car.add(st);
  }
  // wiper
  const wiper = mesh(new THREE.BoxGeometry(0.02, 0.02, 0.6), mat('#111827'), false);
  wiper.position.set(248 * S, 206 * S, 0.25);
  car.add(wiper);
  function setTrunk(open) {
    hinge.rotation.z = 1.1 * clamp(open);
    trunk.visible = open > 0.02;
  }
  setTrunk(1);
  return { car, setTrunk, wiperPos: new THREE.Vector3(248 * S, 214 * S, 0.25) };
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
