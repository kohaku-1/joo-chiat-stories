// Vehicles for Koon Seng Road, by era. Each factory returns
// { root, update(dt, t, speed), dispose(), length, width, ...slots }.
// root sits on the ground at the footprint centre, facing +z; update spins the
// wheels for a ground speed in m/s (and turns the pedals on pedalled ones).
//
// Slots are empty Object3Ds a person can be parented to or follow, facing +z:
// riderSlot / seatSlot sit at the top of the saddle or cushion (pelvis point),
// pullerSlot / pusherSlot stand on the ground, gripL / gripR are the hand holds
// and footL / footR the pedals or footrests (L = the rider's left = +x).
// footrest is the floor a seated passenger's feet rest on (its userData.pitch
// is the floor's slope, toes up positive).
//
// Era facts: research notes (BiblioAsia 'Wheels of Change', Roots 1433655 for
// the 1980s museum trishaw at 143 x 113 x 194 cm, Remember Singapore).
import * as THREE from 'three';
import { blobShadow, toon, canvasTexture } from './toon.js';
import { kit, steam } from './props.js';

const { box, cyl, ball, ring, lathe, rod, taper, assemble, disposer } = kit;

const PI = Math.PI;
const TYRE = '#2E2A2C';
const CHROME = '#D6D3CB';
const TRIM = '#2B2A2E';
const LAMP = '#FFF2C2';
const TAIL = '#D8473F';
const IRON = '#3A3F44';
const BRASS = '#C9A24A';
const WOOD_D = '#6E4428';
const SADDLE = '#5A3B2B';

const slot = (parent, x, y, z) => {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
};

// Spoked wheel, axle along x. Spokes leave the hub flanges alternately so the
// wheel reads as a shallow cone; spokes skip the ink outline (it would fill
// the wheel black at a distance).
function spokedWheel(R, { tube = 0.022, spokes = 14, rim = '#6B3428', spoke = '#8A6A55', tyre = TYRE, hub = 0.045, ts = 18 } = {}) {
  return assemble(`spoked:${R}:${tube}:${spokes}:${rim}:${spoke}:${tyre}:${ts}`, (add) => {
    add(tyre, ring(R - tube, tube, { rot: [0, PI / 2, 0], rs: 4, ts }));
    add(rim, ring(R - tube * 2.1, tube * 0.45, { rot: [0, PI / 2, 0], rs: 3, ts }), cyl(hub * 0.6, hub * 0.6, hub * 2.2, { rot: [0, 0, PI / 2], seg: 6 }));
    const r1 = R - tube * 2.2;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * PI * 2;
      const x = i % 2 ? hub : -hub;
      add('spoke', rod([x, Math.cos(a) * hub * 0.6, Math.sin(a) * hub * 0.6], [0, Math.cos(a + 0.25) * r1, Math.sin(a + 0.25) * r1], 0.005, { open: true, seg: 3 }));
    }
  }, { spoke: toon(spoke, { outline: false }) });
}

// Car wheel: rounded tyre with a hub disc and a cross so the spin reads.
function carWheel(R, w, hub, { whitewall = false } = {}) {
  return assemble(`carwheel:${R}:${w}:${hub}:${whitewall}`, (add) => {
    const ri = R * 0.62;
    const e = 0.035;
    add(TYRE, lathe([[ri, -w / 2], [R - e, -w / 2], [R, -w / 2 + e], [R, w / 2 - e], [R - e, w / 2], [ri, w / 2]], { seg: 12, rot: [0, 0, PI / 2] }));
    add(hub, cyl(ri, ri, w * 0.8, { seg: 10, rot: [0, 0, PI / 2] }), cyl(ri * 0.35, ri * 0.4, 0.04, { seg: 6, rot: [0, 0, PI / 2], at: [w * 0.42, 0, 0] }));
    add('#8C9093', box(0.02, ri * 1.7, ri * 0.28, { at: [w * 0.4, 0, 0] }), box(0.02, ri * 0.28, ri * 1.7, { at: [w * 0.4, 0, 0] }));
    if (whitewall) add('#F2EFE6', ring(R * 0.8, 0.028, { rot: [0, PI / 2, 0], at: [w * 0.47, 0, 0], rs: 3, ts: 12 }));
  });
}

// Mudguard / fender arc over a wheel at (x, y, z) in the y-z plane, from angle
// a0 (0 = straight back) to a1 (PI = straight forward), widened along x.
function fender(add, role, { x, y, z, R, tube, a0, a1, widen }) {
  const rs = tube < 0.03 ? 4 : 5;
  add(role, ring(R, tube, { arc: a1 - a0, rot: [0, PI / 2, a0], at: [x, y, z], scale: [1, 1, widen], rs, ts: 10 }));
  // End caps only where the tube is thick enough to see the open end.
  if (tube >= 0.03) for (const a of [a0, a1]) add(role, ball(tube, { at: [x, y + R * Math.sin(a), z - R * Math.cos(a)], scale: [widen, 1, 1], ws: rs, hs: 3 }));
}

// A rib of a folding hood: half a unit circle from pivot to pivot, tilted
// back by b, then stretched to the hood's size (scale after the tilt).
function hoodRib(b, [sx, sy, sz], at) {
  return ring(1, 0.03, { arc: PI, rot: [-b, 0, 0], rs: 3, ts: 10 }).scale(sx, sy, sz).translate(...at);
}

// Wheel spin, crank and pedals for an update(dt, t, speed).
function drive(api, wheels, pedalled) {
  api.crankAngle = 0;
  return (dt, t, speed = 0) => {
    for (const [w, r] of wheels) w.rotation.x += (speed / r) * dt;
    if (!pedalled) return;
    const { crank, pedalL, pedalR, C, R } = pedalled;
    api.crankAngle = (api.crankAngle + (speed / R / 2.2) * dt) % (PI * 2);
    crank.rotation.x = api.crankAngle;
    const s = 0.17 * Math.sin(api.crankAngle);
    const c = 0.17 * Math.cos(api.crankAngle);
    pedalR.position.set(C[0] - 0.12, C[1] - s, C[2] + c);
    pedalL.position.set(C[0] + 0.12, C[1] + s, C[2] - c);
  };
}

// Crank arms + chainring at C (crank centre), plus pedals that stay level.
function crankset(root, C, ringColor = CHROME) {
  const crank = assemble(`crank:${ringColor}`, (add) => {
    add(IRON, rod([-0.08, 0, 0], [-0.08, 0, 0.17], 0.013), rod([0.08, 0, 0], [0.08, 0, -0.17], 0.013), cyl(0.022, 0.022, 0.17, { rot: [0, 0, PI / 2], seg: 8 }));
    add(ringColor, ring(0.095, 0.012, { rot: [0, PI / 2, 0], at: [-0.065, 0, 0], ts: 12, rs: 3 }));
  });
  crank.position.set(...C);
  root.add(crank);
  const pedal = () => {
    const p = new THREE.Object3D();
    p.add(assemble('pedal', (add) => add(TRIM, box(0.1, 0.03, 0.075, { r: 0.01 }))));
    root.add(p);
    return p;
  };
  return { crank, pedalL: pedal(), pedalR: pedal(), C };
}

// Roadster bicycle frame at x = x0: wheels r = 0.34 at z = +-0.56, crank at
// (x0, 0.29, -0.08), saddle top 0.96, grips at x0 +- 0.28. The saddle sits
// low enough for a 1.63 m rider's foot to stay on the pedal at the bottom of
// the stroke (with the toes down, as riders pedal).
function roadster(add, x0, frame) {
  const P = {
    RA: [x0, 0.34, -0.56],
    FA: [x0, 0.34, 0.56],
    BB: [x0, 0.29, -0.08],
    ST: [x0, 0.86, -0.26],
    HT: [x0, 0.93, 0.36],
    HB: [x0, 0.74, 0.41],
  };
  const o = (p, dx = 0, dy = 0, dz = 0) => [p[0] + dx, p[1] + dy, p[2] + dz];
  add(frame,
    rod(P.ST, o(P.HT, 0, -0.03), 0.017),
    rod(P.BB, P.HB, 0.019),
    rod(P.BB, o(P.ST, 0, 0.03), 0.018),
    rod(o(P.HT, 0, 0.03), o(P.HB, 0, -0.02), 0.024),
  );
  for (const s of [-1, 1]) {
    add(frame,
      rod(o(P.BB, s * 0.03), o(P.RA, s * 0.05), 0.011),
      rod(o(P.ST, s * 0.02, -0.02), o(P.RA, s * 0.05), 0.011),
      rod(o(P.HB, s * 0.035), o(P.FA, s * 0.05), 0.012),
    );
  }
  // Seat post, saddle with springs, stem and swept-back handlebar.
  add(CHROME, rod(P.ST, o(P.ST, 0, 0.03, -0.02), 0.012), rod(o(P.HT, 0, 0.03), o(P.HT, 0, 0.08, -0.02), 0.013));
  add(CHROME, rod([x0 - 0.27, 0.99, 0.2], [x0 - 0.12, 1.0, 0.33], 0.011), rod([x0 - 0.12, 1.0, 0.33], [x0 + 0.12, 1.0, 0.33], 0.011), rod([x0 + 0.12, 1.0, 0.33], [x0 + 0.27, 0.99, 0.2], 0.011));
  add(TRIM, rod([x0 - 0.275, 0.99, 0.2], [x0 - 0.29, 0.985, 0.12], 0.018), rod([x0 + 0.275, 0.99, 0.2], [x0 + 0.29, 0.985, 0.12], 0.018));
  add(SADDLE, box(0.17, 0.065, 0.26, { at: [x0, 0.925, -0.3], r: 0.03, taper: { x: 0.9, z: 0.95 } }));
  add(IRON, rod([x0 - 0.05, 0.89, -0.38], [x0 - 0.05, 0.85, -0.34], 0.012), rod([x0 + 0.05, 0.89, -0.38], [x0 + 0.05, 0.85, -0.34], 0.012));
  // Mudguards.
  fender(add, frame, { x: x0, y: 0.34, z: -0.56, R: 0.375, tube: 0.012, a0: 0.15, a1: 2.2, widen: 3.2 });
  fender(add, frame, { x: x0, y: 0.34, z: 0.56, R: 0.375, tube: 0.012, a0: 0.9, a1: 2.9, widen: 3.2 });
  // Headlamp.
  add(CHROME, ball(0.04, { at: [x0, 0.88, 0.47], ws: 6, hs: 4 }));
  add(LAMP, cyl(0.03, 0.03, 0.01, { at: [x0, 0.88, 0.505], rot: [PI / 2, 0, 0], seg: 8 }));
}

function wheelAt(root, w, [x, y, z], R, wheels) {
  w.position.set(x, y, z);
  root.add(w);
  wheels.push([w, R]);
  return w;
}

// ---------------------------------------------------------------------------
// Hand-pulled rickshaw (1930s; abolished on 1 May 1947).

export function rickshaw() {
  const root = new THREE.Group();
  const zA = -0.7;
  const R = 0.56;
  const tipZ = zA + 2.08;
  root.add(assemble('rickshaw', (add) => {
    add('lacquer',
      box(0.78, 0.32, 0.56, { at: [0, 0.79, zA], r: 0.05, seg: 2 }),
      box(0.64, 0.3, 0.05, { at: [0, 0.66, zA + 0.3] }),
      box(0.05, 0.2, 0.5, { at: [0.41, 1.04, zA - 0.02], r: 0.02 }),
      box(0.05, 0.2, 0.5, { at: [-0.41, 1.04, zA - 0.02], r: 0.02 }),
      box(0.66, 0.05, 0.46, { at: [0, 0.52, zA + 0.55], rot: [0.12, 0, 0], r: 0.02 }),
    );
    add('#B8433A', box(0.72, 0.09, 0.5, { at: [0, 0.99, zA], r: 0.04 }), box(0.72, 0.44, 0.09, { at: [0, 1.24, zA - 0.27], r: 0.04, rot: [-0.2, 0, 0] }));
    add(IRON, cyl(0.025, 0.025, 1.12, { rot: [0, 0, PI / 2], at: [0, R, zA], seg: 6 }));
    // Leaf springs between axle and seat box.
    for (const s of [-1, 1]) add(IRON, rod([s * 0.3, R + 0.02, zA - 0.25], [s * 0.3, 0.64, zA], 0.015), rod([s * 0.3, 0.64, zA], [s * 0.3, R + 0.02, zA + 0.25], 0.015));
    // Mudguards over the wheels.
    for (const s of [-1, 1]) fender(add, 'lacquer', { x: s * 0.5, y: R, z: zA, R: R + 0.05, tube: 0.03, a0: 0.5, a1: 2.6, widen: 2.4 });
    // Shafts and the crossbar the puller holds.
    for (const s of [-1, 1]) add(WOOD_D, rod([s * 0.36, 0.6, zA - 0.25], [s * 0.3, 0.82, tipZ], 0.028));
    add(WOOD_D, rod([-0.3, 0.82, tipZ], [0.3, 0.82, tipZ], 0.024));
    // Brass side lamps.
    for (const s of [-1, 1]) {
      add(BRASS, box(0.08, 0.12, 0.08, { at: [s * 0.45, 1.18, zA + 0.2], taper: { x: 0.8, z: 0.8 } }), cyl(0.015, 0.03, 0.05, { at: [s * 0.45, 1.27, zA + 0.2], seg: 6 }));
    }
    // Folding hood, like a pram's, with two ribs.
    add('hood', ball(1, { p0: PI, pl: PI, t0: 0, tl: PI / 2, scale: [0.44, 0.66, 0.52], at: [0, 1.0, zA - 0.14], ws: 12, hs: 6 }));
    for (const b of [0, 0.75]) add('lacquer', hoodRib(b, [0.45, 0.67, 0.53], [0, 1.0, zA - 0.14]));
  }, { lacquer: '#2F2B2E', hood: toon('#3B3437', { side: THREE.DoubleSide }) }));

  const wheels = [];
  for (const s of [-1, 1]) wheelAt(root, spokedWheel(R, { spokes: 16, rim: '#7A3B2E', spoke: '#9A5A40' }), [s * 0.5, R, zA], R, wheels);
  const shadow = blobShadow(0.65, 1.05);
  shadow.position.z = zA + 0.35;
  root.add(shadow);
  root.userData.fact = 'trishaw';
  const api = {
    root,
    length: 2.8,
    width: 1.1,
    pullerSlot: slot(root, 0, 0, tipZ - 0.28),
    seatSlot: slot(root, 0, 1.035, zA + 0.02),
    // Top of the sloping footboard, under the passenger's feet.
    footrest: Object.assign(slot(root, 0, 0.545 - 0.032, zA + 0.5), { userData: { pitch: -0.12 } }),
    gripL: slot(root, 0.3, 0.81, tipZ - 0.14),
    gripR: slot(root, -0.3, 0.81, tipZ - 0.14),
    dispose: disposer(root),
  };
  api.update = drive(api, wheels);
  return api;
}

// ---------------------------------------------------------------------------
// Sidecar trishaw (1940s-70s). Proportions from the 1980s museum trishaw:
// 194 cm long, 113 cm wide, 143 cm to the top of the hood. Which side the
// sidecar sat on is not recorded; here it is on the rider's left (+x).

export function trishaw() {
  const root = new THREE.Group();
  const x0 = -0.3;
  const cx = 0.22;
  root.add(assemble('trishaw', (add) => {
    roadster(add, x0, '#2E3440');
    // Chain on the right.
    add(IRON, rod([x0 - 0.06, 0.39, -0.08], [x0 - 0.06, 0.38, -0.56], 0.008), rod([x0 - 0.06, 0.2, -0.08], [x0 - 0.06, 0.31, -0.56], 0.008));
    // Sidecar chassis to the bike.
    add(IRON, rod([x0, 0.3, -0.45], [cx + 0.25, 0.22, -0.45], 0.018), rod([x0, 0.3, 0.15], [cx, 0.2, 0.1], 0.018), rod([cx + 0.31, 0.26, -0.3], [cx + 0.2, 0.22, -0.3], 0.02));
    add('body',
      box(0.56, 0.24, 0.5, { at: [cx, 0.34, -0.42], r: 0.04 }),
      box(0.56, 0.6, 0.05, { at: [cx, 0.55, -0.7], r: 0.02 }),
      box(0.04, 0.26, 0.74, { at: [cx + 0.28, 0.6, -0.33], r: 0.02 }),
      box(0.04, 0.26, 0.74, { at: [cx - 0.28, 0.6, -0.33], r: 0.02 }),
      box(0.52, 0.04, 0.42, { at: [cx, 0.2, 0.02], r: 0.015 }),
      box(0.54, 0.32, 0.05, { at: [cx, 0.36, 0.25], rot: [0.22, 0, 0], r: 0.02 }),
    );
    add('#B8433A', box(0.5, 0.07, 0.46, { at: [cx, 0.495, -0.42], r: 0.03 }), box(0.5, 0.4, 0.08, { at: [cx, 0.77, -0.64], r: 0.035, rot: [-0.15, 0, 0] }));
    add(BRASS, rod([cx - 0.26, 0.53, 0.28], [cx + 0.26, 0.53, 0.28], 0.012), rod([cx + 0.3, 0.74, -0.7], [cx + 0.3, 0.74, 0.04], 0.012), rod([cx - 0.3, 0.74, -0.7], [cx - 0.3, 0.74, 0.04], 0.012));
    fender(add, 'body', { x: cx + 0.31, y: 0.26, z: -0.3, R: 0.29, tube: 0.015, a0: 0.4, a1: 2.7, widen: 3 });
    add('hood', ball(1, { p0: PI, pl: PI, t0: 0, tl: PI / 2, scale: [0.31, 0.65, 0.5], at: [cx, 0.78, -0.3], ws: 10, hs: 6 }));
    for (const b of [0, 0.75]) add(IRON, hoodRib(b, [0.32, 0.66, 0.51], [cx, 0.78, -0.3]));
  }, { body: '#2F6E5B', hood: toon('#2E4A6B', { side: THREE.DoubleSide }) }));

  const wheels = [];
  const bikeWheel = () => spokedWheel(0.34, { spokes: 14, rim: CHROME, spoke: '#B8B6B0', tube: 0.022, ts: 16 });
  wheelAt(root, bikeWheel(), [x0, 0.34, -0.56], 0.34, wheels);
  wheelAt(root, bikeWheel(), [x0, 0.34, 0.56], 0.34, wheels);
  wheelAt(root, spokedWheel(0.26, { spokes: 12, rim: CHROME, spoke: '#B8B6B0', ts: 14 }), [cx + 0.31, 0.26, -0.3], 0.26, wheels);
  const pedals = { ...crankset(root, [x0, 0.29, -0.08]), R: 0.34 };
  root.add(blobShadow(0.7, 1.0));
  root.userData.fact = 'trishaw';
  const api = {
    root,
    length: 1.94,
    width: 1.13,
    riderSlot: slot(root, x0, 0.96, -0.3),
    seatSlot: slot(root, cx, 0.53, -0.42),
    footrest: slot(root, cx, 0.22, 0.02), // the sidecar's floor
    gripL: slot(root, x0 + 0.28, 0.99, 0.16),
    gripR: slot(root, x0 - 0.28, 0.99, 0.16),
    footL: pedals.pedalL,
    footR: pedals.pedalR,
    dispose: disposer(root),
  };
  api.update = drive(api, wheels, pedals);
  api.update(0, 0, 0);
  return api;
}

// ---------------------------------------------------------------------------
// Roadster bicycle (1950s onward) with a rear carrier and chain guard.

export function bicycle() {
  const root = new THREE.Group();
  const frame = '#2F5D50';
  root.add(assemble('bicycle', (add) => {
    roadster(add, 0, frame);
    add(frame, box(0.03, 0.1, 0.46, { at: [-0.075, 0.33, -0.3], r: 0.012, rot: [0.08, 0, 0] }));
    add(CHROME, box(0.15, 0.015, 0.34, { at: [0, 0.76, -0.62], r: 0.006 }), rod([0.06, 0.76, -0.76], [0.05, 0.36, -0.56], 0.008), rod([-0.06, 0.76, -0.76], [-0.05, 0.36, -0.56], 0.008));
    // Bell.
    add(CHROME, ball(0.025, { at: [0.15, 1.02, 0.31], ws: 8, hs: 5 }));
  }));
  const wheels = [];
  for (const z of [-0.56, 0.56]) wheelAt(root, spokedWheel(0.34, { spokes: 18, rim: CHROME, spoke: '#B8B6B0' }), [0, 0.34, z], 0.34, wheels);
  const pedals = { ...crankset(root, [0, 0.29, -0.08]), R: 0.34 };
  root.add(blobShadow(0.3, 0.95));
  root.userData.fact = 'play';
  const api = {
    root,
    length: 1.8,
    width: 0.6,
    riderSlot: slot(root, 0, 0.96, -0.3),
    gripL: slot(root, 0.28, 0.99, 0.16),
    gripR: slot(root, -0.28, 0.99, 0.16),
    footL: pedals.pedalL,
    footR: pedals.pedalR,
    dispose: disposer(root),
  };
  api.update = drive(api, wheels, pedals);
  api.update(0, 0, 0);
  return api;
}

// ---------------------------------------------------------------------------
// Tok-tok noodle pushcart: wooden cabinet on two wheels, glass case of
// ingredients, charcoal stove with a soup pot, striped awning. Pushed from -z.

let awningTex = null;
function awningTexture() {
  awningTex ||= canvasTexture((ctx, w, h) => {
    const n = 7;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? '#F4E9D2' : '#C8423A';
      ctx.fillRect((i * w) / n, 0, w / n + 1, h);
    }
    ctx.strokeStyle = '#2B2226';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
  }, 128, 64);
  return awningTex;
}

export function pushcart() {
  const root = new THREE.Group();
  root.add(assemble('pushcart', (add) => {
    add('#A8703F', box(0.74, 0.6, 1.3, { at: [0, 0.7, 0.05], r: 0.03 }));
    add('#C98E55',
      box(0.02, 0.4, 0.5, { at: [0.375, 0.7, 0.36] }),
      box(0.02, 0.4, 0.5, { at: [0.375, 0.7, -0.26] }),
      box(0.02, 0.4, 0.5, { at: [-0.375, 0.7, 0.36] }),
      box(0.02, 0.4, 0.5, { at: [-0.375, 0.7, -0.26] }),
      box(0.56, 0.4, 0.02, { at: [0, 0.7, 0.705] }),
    );
    add(WOOD_D, box(0.82, 0.045, 1.38, { at: [0, 1.02, 0.05], r: 0.015 }));
    for (const [x, z] of [[0.3, 0.6], [-0.3, 0.6], [0.3, -0.5], [-0.3, -0.5]]) add(WOOD_D, box(0.05, 0.36, 0.05, { at: [x, 0.23, z], r: 0.01 }));
    add(IRON, cyl(0.02, 0.02, 0.98, { rot: [0, 0, PI / 2], at: [0, 0.33, 0], seg: 6 }));
    for (const s of [-1, 1]) {
      add(WOOD_D, rod([s * 0.3, 0.88, -0.58], [s * 0.3, 0.96, -1.0], 0.025));
      add('#2B2A2E', rod([s * 0.3, 0.955, -0.95], [s * 0.3, 0.965, -1.04], 0.03));
    }
    // Glass case of ingredients at the back.
    for (const [x, z] of [[0.33, 0.04], [-0.33, 0.04], [0.33, -0.54], [-0.33, -0.54]]) add(WOOD_D, box(0.035, 0.4, 0.035, { at: [x, 1.24, z], r: 0.008 }));
    add(WOOD_D, box(0.72, 0.035, 0.64, { at: [0, 1.44, -0.25], r: 0.012 }));
    add('#F2C94C', ...[-0.18, 0, 0.18].map((x) => ball(0.07, { at: [x, 1.08, -0.4], scale: [1, 0.45, 0.8] })));
    add('#5DAA4A', ...[-0.2, -0.08].map((x) => rod([x, 1.07, -0.18], [x + 0.02, 1.07, -0.02], 0.025)));
    add('#A53A2C', ...[0.1, 0.18, 0.26].map((x) => box(0.06, 0.03, 0.14, { at: [x, 1.06, -0.12], r: 0.01 })));
    add('glass', box(0.64, 0.36, 0.56, { at: [0, 1.24, -0.25], r: 0.01 }));
    // Charcoal stove and soup pot at the front.
    add('#B5643C', cyl(0.17, 0.15, 0.2, { at: [0, 1.14, 0.4], seg: 12 }));
    add('#3A2522', box(0.1, 0.07, 0.04, { at: [0, 1.1, 0.565], r: 0.01 }));
    add('#C9CDD0', lathe([[0, 0], [0.15, 0], [0.165, 0.03], [0.17, 0.2], [0.185, 0.215], [0.18, 0.225], [0.155, 0.2], [0, 0.2]], { at: [0, 1.24, 0.4], seg: 14 }));
    add('#D9B98A', cyl(0.155, 0.155, 0.01, { at: [0, 1.43, 0.4], seg: 14 }));
    // Stack of bowls.
    for (let i = 0; i < 3; i++) add('#F4F1E8', lathe([[0, 0], [0.04, 0], [0.075, 0.05], [0.07, 0.052], [0, 0.012]], { at: [0.25, 1.045 + i * 0.022, 0.6], seg: 10 }));
    // Awning on four poles.
    for (const [x, z] of [[0.36, 0.66], [-0.36, 0.66], [0.36, -0.6], [-0.36, -0.6]]) add('#8A6A4C', rod([x, 1.04, z], [x, 1.9, z], 0.014));
    add('awning', cyl(1, 1, 1.5, { open: true, seg: 6, t0: PI - 0.5, tl: 1.0, rot: [PI / 2, 0, 0], at: [0, 1.02, 0.03] }));
  }, {
    glass: toon('#D8EEF2', { transparent: true, opacity: 0.35 }),
    awning: toon('#ffffff', { map: awningTexture(), side: THREE.DoubleSide }),
  }));
  const wheels = [];
  for (const s of [-1, 1]) wheelAt(root, spokedWheel(0.33, { spokes: 12, rim: '#6E4428', spoke: '#8A6040', tube: 0.025 }), [s * 0.46, 0.33, 0], 0.33, wheels);
  root.add(blobShadow(0.6, 1.0));
  root.userData.fact = 'toktok';
  const api = {
    root,
    length: 2.1,
    width: 1.0,
    pusherSlot: slot(root, 0, 0, -1.22),
    gripL: slot(root, 0.3, 0.96, -1.0),
    gripR: slot(root, -0.3, 0.96, -1.0),
    steamAnchor: slot(root, 0, 1.45, 0.4),
    dispose: disposer(root),
  };
  api.update = drive(api, wheels);
  return api;
}

// ---------------------------------------------------------------------------
// 1980s step-through motorbike (no badges).

export function motorbike() {
  const root = new THREE.Group();
  root.add(assemble('motorbike', (add) => {
    add('paint',
      rod([0, 0.72, 0.42], [0, 0.4, 0.08], 0.045),
      rod([0, 0.4, 0.08], [0, 0.4, -0.12], 0.045),
      box(0.3, 0.3, 0.72, { at: [0, 0.62, -0.38], r: 0.12, seg: 2, taper: { x: 0.85, z: 0.85 } }),
      box(0.26, 0.13, 0.17, { at: [0, 0.98, 0.42], r: 0.05 }),
    );
    fender(add, 'paint', { x: 0, y: 0.29, z: 0.62, R: 0.31, tube: 0.02, a0: 0.9, a1: 2.7, widen: 3 });
    add('#F1E6CC', box(0.44, 0.56, 0.05, { at: [0, 0.62, 0.3], rot: [-0.2, 0, 0], r: 0.025, seg: 2, taper: { x: 0.7 } }));
    add(TRIM, box(0.26, 0.04, 0.3, { at: [0, 0.37, 0.07], r: 0.012 }), box(0.27, 0.09, 0.56, { at: [0, 0.81, -0.32], r: 0.04, seg: 2 }));
    add('#7D8487', box(0.22, 0.2, 0.28, { at: [0, 0.3, -0.12], r: 0.06 }), cyl(0.06, 0.06, 0.16, { at: [0, 0.32, 0.06], rot: [PI / 2, 0, 0], seg: 8 }));
    add(CHROME,
      rod([0.06, 0.92, 0.41], [0.06, 0.29, 0.62], 0.016),
      rod([-0.06, 0.92, 0.41], [-0.06, 0.29, 0.62], 0.016),
      rod([-0.33, 1.0, 0.37], [0.33, 1.0, 0.37], 0.012),
      rod([-0.1, 0.25, -0.05], [-0.15, 0.33, -0.74], 0.033),
      box(0.24, 0.02, 0.3, { at: [0, 0.79, -0.8], r: 0.008 }),
      rod([0.18, 1.0, 0.42], [0.22, 1.17, 0.44], 0.008),
      rod([-0.18, 1.0, 0.42], [-0.22, 1.17, 0.44], 0.008),
      cyl(0.06, 0.06, 0.03, { at: [0, 0.98, 0.5], rot: [PI / 2, 0, 0], seg: 10 }),
      rod([-0.2, 0.3, -0.02], [0.2, 0.3, -0.02], 0.014),
    );
    add(TRIM, rod([0.29, 1.0, 0.37], [0.36, 1.0, 0.37], 0.02), rod([-0.29, 1.0, 0.37], [-0.36, 1.0, 0.37], 0.02));
    add(IRON, cyl(0.04, 0.04, 0.01, { at: [0.22, 1.2, 0.44], rot: [PI / 2, 0, 0], seg: 8 }), cyl(0.04, 0.04, 0.01, { at: [-0.22, 1.2, 0.44], rot: [PI / 2, 0, 0], seg: 8 }));
    add(LAMP, cyl(0.048, 0.048, 0.02, { at: [0, 0.98, 0.515], rot: [PI / 2, 0, 0], seg: 10 }));
    add(TAIL, box(0.1, 0.06, 0.04, { at: [0, 0.73, -0.76], r: 0.015 }));
  }, { paint: '#C8423A' }));
  const wheels = [];
  for (const z of [-0.58, 0.62]) wheelAt(root, spokedWheel(0.29, { spokes: 18, rim: CHROME, spoke: '#B8B6B0', tube: 0.04, hub: 0.05 }), [0, 0.29, z], 0.29, wheels);
  root.add(blobShadow(0.35, 0.95));
  const api = {
    root,
    length: 1.85,
    width: 0.72,
    riderSlot: slot(root, 0, 0.855, -0.3),
    gripL: slot(root, 0.33, 1.0, 0.37),
    gripR: slot(root, -0.33, 1.0, 0.37),
    footL: slot(root, 0.19, 0.3, -0.02),
    footR: slot(root, -0.19, 0.3, -0.02),
    dispose: disposer(root),
  };
  api.update = drive(api, wheels);
  return api;
}

// ---------------------------------------------------------------------------
// 2020s food-delivery e-bike with an insulated box on the rack (after the 2019
// footpath ban most riders switched from e-scooters to e-bikes, MOT).

export function ebike() {
  const root = new THREE.Group();
  const frame = '#33373B';
  const RA = [0, 0.3, -0.52];
  const BB = [0, 0.3, -0.06];
  root.add(assemble('ebike', (add) => {
    add(frame,
      rod([0, 0.95, 0.36], [0, 0.78, 0.4], 0.024),
      rod([0, 0.78, 0.4], [0, 0.44, 0.12], 0.026),
      rod([0, 0.44, 0.12], BB, 0.026),
      rod(BB, [0, 0.8, -0.22], 0.022),
    );
    for (const s of [-1, 1]) add(frame, rod([s * 0.03, 0.3, -0.06], [s * 0.05, 0.3, -0.52], 0.012), rod([s * 0.02, 0.76, -0.21], [s * 0.05, 0.3, -0.52], 0.012), rod([s * 0.035, 0.78, 0.4], [s * 0.05, 0.3, 0.56], 0.014));
    add('#55595D', box(0.1, 0.13, 0.34, { at: [0, 0.62, 0.27], rot: [0.95, 0, 0], r: 0.03 }));
    add(CHROME, rod([0, 0.8, -0.22], [0, 0.9, -0.25], 0.013), rod([0, 0.95, 0.36], [0, 1.06, 0.32], 0.014), rod([-0.3, 1.06, 0.3], [0.3, 1.06, 0.3], 0.012));
    add(TRIM, box(0.17, 0.06, 0.25, { at: [0, 0.93, -0.27], r: 0.025 }), rod([0.26, 1.06, 0.3], [0.33, 1.06, 0.3], 0.02), rod([-0.26, 1.06, 0.3], [-0.33, 1.06, 0.3], 0.02));
    add(TRIM, box(0.18, 0.02, 0.42, { at: [0, 0.74, -0.6], r: 0.008 }), rod([0.08, 0.74, -0.78], [0.05, 0.3, -0.52], 0.01), rod([-0.08, 0.74, -0.78], [-0.05, 0.3, -0.52], 0.01));
    add(TRIM, box(0.085, 0.15, 0.015, { at: [0, 1.13, 0.33], rot: [-0.4, 0, 0], r: 0.006 }));
    add('#A9D3F0', box(0.065, 0.12, 0.01, { at: [0, 1.132, 0.338], rot: [-0.4, 0, 0], r: 0.004 }));
    add(LAMP, box(0.07, 0.05, 0.04, { at: [0, 0.9, 0.44], r: 0.015 }));
    fender(add, frame, { x: 0, y: 0.3, z: -0.52, R: 0.35, tube: 0.014, a0: 0.2, a1: 1.9, widen: 4 });
    fender(add, frame, { x: 0, y: 0.3, z: 0.56, R: 0.35, tube: 0.014, a0: 0.9, a1: 2.8, widen: 4 });
    // Insulated delivery box.
    add('box', box(0.44, 0.42, 0.42, { at: [0, 0.96, -0.67], r: 0.04, seg: 2 }));
    add('boxlid', box(0.452, 0.04, 0.432, { at: [0, 1.12, -0.67], r: 0.015 }));
    add('#E6E8EA', box(0.452, 0.03, 0.432, { at: [0, 0.86, -0.67], r: 0.01 }));
  }, { box: '#3FA66B', boxlid: '#2F8455' }));
  const wheels = [];
  const fat = () => spokedWheel(0.3, { spokes: 16, rim: '#55595D', spoke: '#9A9EA2', tube: 0.04, hub: 0.05 });
  wheelAt(root, fat(), RA, 0.3, wheels);
  wheelAt(root, fat(), [0, 0.3, 0.56], 0.3, wheels);
  const pedals = { ...crankset(root, BB, '#55595D'), R: 0.3 };
  root.add(blobShadow(0.32, 0.9));
  const api = {
    root,
    length: 1.75,
    width: 0.66,
    riderSlot: slot(root, 0, 0.96, -0.27),
    gripL: slot(root, 0.3, 1.06, 0.3),
    gripR: slot(root, -0.3, 1.06, 0.3),
    footL: pedals.pedalL,
    footR: pedals.pedalR,
    dispose: disposer(root),
  };
  api.update = drive(api, wheels, pedals);
  api.update(0, 0, 0);
  return api;
}

// ---------------------------------------------------------------------------
// Cars by era.

// Glasshouse: a cabin box in the roof colour with glass panels on every face.
// Panels are built in the cabin's frame and tapered with it, so they follow
// the sloped windscreen and tumblehome.
function glasshouse(add, { w, h, l, r, seg = 2, tp = {}, at, roof = 'body', glass = 'glass', split = 0 }) {
  const y0 = -h / 2;
  const y1 = h / 2;
  const T = (g) => {
    taper(g, { y0, y1, ...tp });
    g.translate(...at);
    return g;
  };
  // Inset from the cabin edges: half the corner radius keeps the panels on the
  // flat of each face without shrinking them to slits on round cabins.
  const m = r * 0.5 + 0.03;
  const ph = h - 2 * m;
  const panel = (pw, pd, x, z) => T(box(pw, ph, pd, { r: 0.008, at: [x, -0.01, z] }));
  add(roof, T(box(w, h, l, { r, seg })));
  for (const s of [-1, 1]) {
    add(glass, panel(0.02, l / 2 - m - 0.04 + split, s * (w / 2 - 0.004), (l / 2 - m + 0.04 + split) / 2));
    add(glass, panel(0.02, l / 2 - m - 0.04 - split, s * (w / 2 - 0.004), -(l / 2 - m + 0.04 - split) / 2));
  }
  add(glass, panel(w - 2 * m, 0.02, 0, l / 2 - 0.004), panel(w - 2 * m, 0.02, 0, -(l / 2 - 0.004)));
}

// Dark half-disc behind each wheel so the body reads as having wheel arches.
function arches(add, { W, R, wz }) {
  for (const z of [wz, -wz]) for (const s of [-1, 1]) add('#1F1C1E', cyl(R + 0.05, R + 0.05, 0.012, { seg: 8, tl: PI, rot: [0, 0, PI / 2], at: [s * (W / 2 + 0.002), R, z] }));
}

let taxiTex = null;
function taxiTexture() {
  taxiTex ||= canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#FFF4C2';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2B2226';
    ctx.font = `bold ${h * 0.62}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAXI', w / 2, h * 0.55);
  }, 128, 32);
  return taxiTex;
}

const CARS = {
  // Small black boxy car with running boards and a spare wheel; the yellow
  // top marks a taxi (Yellow Top Cabs from 1933).
  '1930s': {
    L: 3.45, W: 1.52, R: 0.34, wz: 1.0, glass: '#86AFC6',
    paint: () => '#2C2F38',
    wheel: (R) => spokedWheel(R, { tube: 0.055, spokes: 10, rim: '#3A3A3E', spoke: '#A8A69E', hub: 0.06, ts: 16 }),
    build(add, { R, wz }) {
      add('body', box(0.78, 0.46, 1.0, { at: [0, 0.98, 0.98], r: 0.07 }), box(1.26, 0.6, 1.7, { at: [0, 0.96, -0.36], r: 0.07 }));
      add(CHROME, box(0.7, 0.62, 0.09, { at: [0, 1.03, 1.5], r: 0.04 }), ball(0.035, { at: [0, 1.37, 1.5], ws: 6, hs: 4 }));
      add(TRIM, box(0.54, 0.48, 0.04, { at: [0, 1.02, 1.54], r: 0.01 }));
      glasshouse(add, { w: 1.2, h: 0.52, l: 1.58, r: 0.05, seg: 1, tp: { x: 0.97, z: 0.97 }, at: [0, 1.52, -0.4], roof: 'body' });
      add('roof', box(1.24, 0.08, 1.62, { at: [0, 1.8, -0.4], r: 0.035 }));
      for (const s of [-1, 1]) {
        const x = s * 0.64;
        fender(add, 'body', { x, y: R, z: wz, R: R + 0.06, tube: 0.06, a0: 0.12, a1: 2.6, widen: 2.4 });
        fender(add, 'body', { x, y: R, z: -wz, R: R + 0.06, tube: 0.06, a0: 0.55, a1: PI - 0.12, widen: 2.4 });
        add(TRIM, box(0.26, 0.05, 1.32, { at: [x, 0.43, 0], r: 0.015 }));
        add(CHROME, ball(0.1, { at: [s * 0.5, 1.12, 1.4], scale: [1, 1, 0.8], ws: 7, hs: 4 }), rod([s * 0.5, 1.05, 1.38], [s * 0.4, 0.86, 1.3], 0.02));
        add(LAMP, cyl(0.075, 0.075, 0.03, { at: [s * 0.5, 1.12, 1.475], rot: [PI / 2, 0, 0], seg: 8 }));
        add(TAIL, box(0.07, 0.07, 0.04, { at: [s * 0.5, 0.78, -1.22], r: 0.02 }));
      }
      add(CHROME, box(1.36, 0.07, 0.07, { at: [0, 0.5, 1.68] }), box(1.36, 0.07, 0.07, { at: [0, 0.5, -1.6] }));
      add(TYRE, ring(0.27, 0.06, { at: [0, 0.98, -1.3], rs: 4, ts: 12 }));
      add(CHROME, cyl(0.13, 0.13, 0.07, { at: [0, 0.98, -1.3], rot: [PI / 2, 0, 0], seg: 10 }));
    },
  },
  // Rounded small saloon in cream or pale blue (British cars were advertised
  // through the 1950s; Japanese cars arrived from the late 1950s).
  '1960s': {
    L: 3.8, W: 1.54, R: 0.3, wz: 1.22, glass: '#5F87A3',
    paint: (seed) => ['#EFE3C2', '#A9CBE0'][seed % 2],
    wheel: (R) => carWheel(R, 0.16, CHROME, { whitewall: true }),
    build(add, o) {
      add('body', box(1.54, 0.58, 3.78, { at: [0, 0.6, 0], r: 0.24, seg: 2, taper: { x: 0.94, z: 0.97 } }));
      glasshouse(add, { w: 1.3, h: 0.5, l: 1.85, r: 0.18, tp: { x: 0.84, z: 0.78, shift: -0.05 }, at: [0, 1.12, -0.25] });
      arches(add, o);
      add(CHROME, box(1.5, 0.09, 0.1, { at: [0, 0.42, 1.88], r: 0.04 }), box(1.5, 0.09, 0.1, { at: [0, 0.42, -1.88], r: 0.04 }), box(0.42, 0.2, 0.04, { at: [0, 0.62, 1.875], r: 0.06 }));
      add(TRIM, box(0.34, 0.13, 0.03, { at: [0, 0.62, 1.89], r: 0.04 }), box(0.34, 0.1, 0.02, { at: [0, 0.5, -1.885] }));
      for (const s of [-1, 1]) {
        add(CHROME, cyl(0.1, 0.1, 0.05, { at: [s * 0.5, 0.68, 1.85], rot: [PI / 2, 0, 0], seg: 12 }), box(0.012, 0.025, 2.9, { at: [s * 0.745, 0.6, 0] }));
        add(LAMP, cyl(0.08, 0.08, 0.03, { at: [s * 0.5, 0.68, 1.875], rot: [PI / 2, 0, 0], seg: 12 }));
        add(TAIL, box(0.08, 0.16, 0.04, { at: [s * 0.6, 0.66, -1.865], r: 0.02 }));
      }
    },
  },
  // Boxy 1980s saloon, red or white, black bumpers.
  '1980s': {
    L: 4.2, W: 1.62, R: 0.3, wz: 1.3, glass: '#5F87A3',
    paint: (seed) => ['#C8443C', '#F1EEE6'][seed % 2],
    wheel: (R) => carWheel(R, 0.18, '#B9BCBE'),
    build(add, o) {
      add('body', box(1.62, 0.56, 4.18, { at: [0, 0.62, 0], r: 0.06, seg: 2 }));
      glasshouse(add, { w: 1.5, h: 0.48, l: 2.05, r: 0.05, tp: { x: 0.9, z: 0.68 }, at: [0, 1.13, -0.2] });
      arches(add, o);
      add(TRIM, box(1.66, 0.13, 0.12, { at: [0, 0.44, 2.1], r: 0.03 }), box(1.66, 0.13, 0.12, { at: [0, 0.44, -2.1], r: 0.03 }), box(0.66, 0.14, 0.03, { at: [0, 0.74, 2.095], r: 0.01 }));
      add('#ECEBE6', box(0.34, 0.1, 0.02, { at: [0, 0.44, 2.165] }), box(0.34, 0.1, 0.02, { at: [0, 0.44, -2.165] }));
      for (const s of [-1, 1]) {
        add(LAMP, box(0.3, 0.13, 0.03, { at: [s * 0.52, 0.74, 2.095], r: 0.01 }));
        add('#F2A33A', box(0.1, 0.13, 0.03, { at: [s * 0.74, 0.74, 2.093], r: 0.01 }));
        add(TAIL, box(0.42, 0.14, 0.03, { at: [s * 0.55, 0.74, -2.095], r: 0.01 }));
        add(TRIM, box(0.02, 0.05, 3.5, { at: [s * 0.815, 0.6, 0] }), box(0.05, 0.08, 0.12, { at: [s * 0.8, 0.98, 0.72], r: 0.02 }));
      }
    },
  },
  // Rounded 1990s saloon in silver, or a taxi with a roof sign.
  '1990s': {
    L: 4.3, W: 1.68, R: 0.31, wz: 1.3, glass: '#7CA3BA',
    paint: (seed, taxi) => (taxi ? '#F2C744' : '#BFC4C9'),
    wheel: (R) => carWheel(R, 0.19, '#C9CCCE'),
    build(add, o) {
      add('body', box(1.68, 0.6, 4.3, { at: [0, 0.62, 0], r: 0.22, seg: 2, taper: { x: 0.95, z: 0.97 } }));
      glasshouse(add, { w: 1.48, h: 0.5, l: 2.25, r: 0.16, tp: { x: 0.82, z: 0.62, shift: -0.04 }, at: [0, 1.15, -0.2] });
      arches(add, o);
      add(TRIM, box(0.5, 0.08, 0.03, { at: [0, 0.6, 2.105], r: 0.02 }), box(1.5, 0.08, 0.05, { at: [0, 0.38, 2.09], r: 0.02 }), box(1.5, 0.08, 0.05, { at: [0, 0.38, -2.09], r: 0.02 }));
      add('#ECEBE6', box(0.34, 0.1, 0.02, { at: [0, 0.5, 2.12] }), box(0.34, 0.1, 0.02, { at: [0, 0.52, -2.11] }));
      for (const s of [-1, 1]) {
        add(LAMP, box(0.36, 0.11, 0.06, { at: [s * 0.52, 0.66, 2.08], r: 0.03, rot: [0, s * 0.18, 0] }));
        add(TAIL, box(0.4, 0.13, 0.05, { at: [s * 0.52, 0.72, -2.08], r: 0.03, rot: [0, -s * 0.12, 0] }));
        add('body', box(0.05, 0.08, 0.13, { at: [s * 0.8, 0.98, 0.72], r: 0.02 }));
      }
      if (o.taxi) {
        add('sign', box(0.62, 0.15, 0.22, { at: [0, 1.47, -0.3], r: 0.05 }));
        add(TRIM, box(0.5, 0.04, 0.14, { at: [0, 1.4, -0.3], r: 0.01 }));
      }
    },
  },
  // Modern hatchback, white or grey, black roof and cladding, LED strips.
  '2020s': {
    L: 4.0, W: 1.76, R: 0.33, wz: 1.28, glass: '#5A7890',
    paint: (seed) => ['#F3F3EF', '#8E959B'][seed % 2],
    wheel: (R) => carWheel(R, 0.21, '#6F767B'),
    build(add, o) {
      add('body', box(1.76, 0.66, 4.0, { at: [0, 0.66, 0], r: 0.24, seg: 2, taper: { x: 0.95, z: 0.96 } }));
      glasshouse(add, { w: 1.58, h: 0.52, l: 2.6, r: 0.18, tp: { x: 0.8, z: 0.72, shift: -0.26 }, at: [0, 1.22, -0.3] });
      arches(add, o);
      add(TRIM, box(1.78, 0.14, 4.02, { at: [0, 0.4, 0], r: 0.06 }), box(0.9, 0.02, 1.45, { at: [0, 1.485, -0.56], r: 0.008 }), box(0.7, 0.1, 0.03, { at: [0, 0.62, 1.95], r: 0.03 }));
      add('#ECEBE6', box(0.34, 0.1, 0.02, { at: [0, 0.5, 1.995] }), box(0.34, 0.1, 0.02, { at: [0, 0.72, -1.99] }));
      add('led', box(1.3, 0.045, 0.04, { at: [0, 0.92, -1.93], r: 0.015 }));
      for (const s of [-1, 1]) {
        add('led', box(0.4, 0.05, 0.04, { at: [s * 0.55, 0.85, 1.93], r: 0.02, rot: [0, s * 0.22, 0] }));
        add('body', box(0.06, 0.08, 0.13, { at: [s * 0.84, 1.06, 0.66], r: 0.02 }));
      }
    },
  },
};

// car({ era, seed, taxi }) - taxi defaults from the seed for the eras that
// had them on this street (1930s yellow-top, 1990s roof sign).
export function car({ era = '2020s', seed = 0, taxi } = {}) {
  const spec = CARS[era] || CARS['2020s'];
  const s = Math.abs(Math.floor(seed));
  const isTaxi = taxi ?? ((era === '1930s' || era === '1990s') && s % 3 === 2);
  const root = new THREE.Group();
  const paint = spec.paint(s, isTaxi);
  root.add(assemble(`car:${era}:${isTaxi && era === '1990s'}`, (add) => spec.build(add, { ...spec, taxi: isTaxi }), {
    body: paint,
    roof: isTaxi && era === '1930s' ? '#F2C744' : paint,
    glass: spec.glass,
    led: '#F7F4EA',
    sign: toon('#ffffff', { map: taxiTexture() }),
  }));
  const wheels = [];
  const tw = era === '1930s' ? 0.11 : era === '2020s' ? 0.21 : 0.18;
  for (const z of [spec.wz, -spec.wz]) {
    for (const side of [-1, 1]) {
      const w = wheelAt(root, spec.wheel(spec.R), [side * (era === '1930s' ? 0.64 : spec.W / 2 - tw / 2 + 0.015), spec.R, z], spec.R, wheels);
      if (side < 0) w.scale.x = -1;
    }
  }
  root.add(blobShadow(spec.W * 0.62, spec.L * 0.56));
  const api = { root, length: spec.L, width: spec.W, era, taxi: isTaxi, dispose: disposer(root) };
  api.update = drive(api, wheels);
  return api;
}

// ---------------------------------------------------------------------------

// Dev aid for ?only=: blow one item up to about 8 m so the gallery frames it
// closely, and turn it by ?yaw=degrees to see other sides.
function inspect(group) {
  const q = new URLSearchParams(globalThis.location?.search || '');
  const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
  group.scale.setScalar(8 / Math.max(size.x, size.y, size.z, 0.01));
  group.rotation.y = ((Number(q.get('yaw')) || 0) * Math.PI) / 180;
}

// ?only=name shows one vehicle (dev aid for close inspection in the gallery),
// e.g. ?only=trishaw or ?only=car-1990s-2.
export function showcase() {
  const group = new THREE.Group();
  const small = [['rickshaw', rickshaw(), 1.4], ['trishaw', trishaw(), 2.2], ['bicycle', bicycle(), 3], ['pushcart', pushcart(), 0.8], ['motorbike', motorbike(), 5], ['ebike', ebike(), 4]];
  const cars = [];
  for (const era of ['1930s', '1960s', '1980s', '1990s', '2020s']) for (const seed of era === '1930s' || era === '1990s' ? [0, 2] : [0, 1]) cars.push([`car-${era}-${seed}`, car({ era, seed }), 5]);
  const only = new URLSearchParams(globalThis.location?.search || '').get('only');
  const shown = [];
  const place = (list, at) => list.filter(([name]) => !only || name === only).forEach(([name, v, speed], i) => {
    v.root.position.set(...(only ? [0, 0, 0] : at(i)));
    v.root.rotation.y = 0.5;
    v.root.name = name;
    group.add(v.root);
    shown.push([v, speed]);
  });
  place(small, (i) => [i * 2.4 - 6, 0, 2.5]);
  place(cars, (i) => [(i % 5) * 2.6 - 5.2, 0, -2.5 - Math.floor(i / 5) * 5]);
  const puff = steam();
  small[3][1].steamAnchor.add(puff.root);
  if (only) inspect(group);
  group.userData.update = (dt, t) => {
    for (const [v, speed] of shown) v.update(dt, t, speed);
    puff.update(dt, t);
  };
  return group;
}
