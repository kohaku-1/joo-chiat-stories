// The living street for the Heritage Lens: houses, people, vehicles and props
// for each era, in the world frame of src/world/units.js (metres; facade on
// z = 0, ground y = 0, road towards +z).
//
// layout 'wall': in front of the real facade (or the card on a wall). The two
//   target houses keep only their ground floor and yard; their upper floor is
//   the real one, repainted by createPaintLayer.
// layout 'table': the card lies flat; four full houses hinge up from a soft
//   diorama base like a pop-up book.
// layout 'walk': both sides of the road for walking on screen.
//
// How things move without walking through each other: every mover is an
// agent following "legs" (a lane along x, a short authored path, a pause to do
// something). Lanes are one-way, walkers keep a gap to whoever is ahead of
// them, people cross the pavement lanes only when they are clear, and they get
// in and out of yards only through gates (the door and gate open for them).
// A person's real speed drives the walk cycle, so feet never slide. The scene
// is cut off at its ends by clipping planes, so movers come and go behind an
// invisible curtain instead of popping.
import * as THREE from 'three';
import { createHouse, createPaintLayer } from '../world/house.js';
import { createPerson } from '../world/people.js';
import { createMarkings } from '../world/markings.js';
import * as V from '../world/vehicles.js';
import * as P from '../world/props.js';
import { ERAS } from '../world/eras.js';
import { toonUnique, flat, clamp01, easeInOut, canvasTexture } from '../world/toon.js';
import { HOUSE_W, YARD_D, KERB_Z, FAR_KERB_Z, FAR_FACADE_Z, PAVE_D, WINDOW_U, TARGET } from '../world/units.js';

const PI = Math.PI;
const F = FAR_FACADE_Z;
const DOOR_X = (WINDOW_U[1] - 0.5) * HOUSE_W; // door and gate axis, relative to the house centre
const GROW_S = 4; // seconds of the grow-in at t = 0..1
// Walk grow-in timing (seconds into GROW_S): when each row starts to rise,
// the stagger between houses in a row, how long one takes, how deep below the
// ground they start (taller than the tallest roof), and when people start.
const WALK_GROW = { near: 0.15, far: 0.75, stagger: 0.1, rise: 1.1, depth: 12.5, people: 2.3 };
const FADE_S = 1.2; // era colour change
const PAINT_KEYS = ['wallL', 'wallR', 'shutL', 'shutR'];

// Lanes (side-local z). The pavement runs from the yard walls (2.87 with the
// pillar caps) to the kerb (4.2): two one-way walking lanes and a strip by the
// kerb for lamps, trees and people standing still. The road lanes leave room
// for a car parked at the near kerb.
const BASE_LANE = {
  a: { z: YARD_D + 0.52, dir: 1, road: false }, // 3.12, walking left to right
  b: { z: YARD_D + 0.97, dir: -1, road: false }, // 3.57, walking right to left
  near: { z: KERB_Z + 2.8, dir: 1, road: true }, // 7.0, traffic keeps left
  far: { z: KERB_Z + 5.2, dir: -1, road: true }, // 9.4
};
// The table diorama is seen from above at arm's length, where a full-width
// road reads as an empty grey slab: its far lane moves in, the road ends at
// T_KERB, and people and vehicles are drawn a little larger (T_SCALE).
const T_KERB = KERB_Z + 5.5; // 9.7
const T_SCALE = 1.2;
const STRIP = KERB_Z - 0.17; // 4.03, people standing at the kerb
const INSIDE = -0.8; // a step inside the open front door
const GATE_IN = YARD_D - 0.3; // just inside the gate
const PARK_Z = KERB_Z + 0.85;
const KERB_HD = 0.09; // the kerb stones are 0.18 deep, centred on the kerb line
const PAVE_Y = 0.12; // pavement, kerb and door-step tops
const ROAD_Y = 0.01;
const YARD_Y = 0.008; // the yard's floor tiles (house.js)
const VERGE_Y = 0.005;
const CROSS_X = -5.6; // the zebra crossing: between gates on both sides of the road
// Parked cars' length and width by era (V.car's L and W), so the paint keeps clear.
const PARK_SIZE = { '1980s': [3.45, 1.52] };

// Pick-only: raycasts hit it, the renderer and the outline pass skip it.
const DOOR_PICK = new THREE.MeshBasicMaterial({ visible: false });

const ROAD = { asphalt: '#5E5C61', worn: '#7A736C', laterite: '#B98A62' };
const PAVE = { asphalt: '#D9D2C6', worn: '#CFC6B6', laterite: '#D8C3A0' };
// Gate openings (house.js GATE_HW), for the grow-in sills and the crossing check.
const GATE_HW = 0.79;
const LAYOUT = {
  wall: { houses: [-2.8, 2.8], clipX: 8.4, zMax: FAR_KERB_Z },
  table: { houses: [-8.4, -2.8, 2.8, 8.4], clipX: 11.2, zMax: T_KERB + 1.6, farKerb: T_KERB },
  walk: { houses: [-14, -8.4, -2.8, 2.8, 8.4, 14], clipX: 26, zMax: Infinity },
};

// ---------------------------------------------------------------- choreography
// Positions are side-local: x along the street, z out from that side's facade.
// c(x) refers to the house centred at x: roles in a house the layout does not
// have are left out. from: 'door' (steps out of the house) or 'edge'.
const dx = (c) => c + DOOR_X;
const sign = (text, opts = {}) => () => P.signBoard({ text, ...opts });
const onWall = (c) => [c + 1.7, YARD_D + 0.11]; // right-hand yard wall, outer face
// In the open gateway, where the yard wall does not hide someone sitting down.
const gateway = (c, off = 0.3) => [dx(c) + off, YARD_D - 0.45];
const lanterns = (houses) => houses.flatMap((c) => [-0.95, 0.95].map((o) => ({ kind: 'prop', make: () => P.redLantern(), at: [dx(c) + o, 0.32], y: 3.15, glow: true, fact: 'firecrackers' })));

const SCENES = {
  '2020s': {
    near: [
      { kind: 'stand', preset: 'tourist2020s', at: [-4.1, STRIP], face: PI, action: 'photo', house: -2.8 },
      { kind: 'stand', preset: 'local2020s', at: [-3.3, STRIP], face: PI, action: 'photo', house: -2.8, fact: 'tourists' },
      { kind: 'walk', preset: 'jogger2020s', lane: 'a', speed: 2.6, x: -5, action: 'run' },
      { kind: 'walk', preset: 'local2020s', lane: 'b', speed: 1.15, x: 6, from: 'door', house: 2.8, extra: true },
      { kind: 'ride', make: () => V.ebike(), lane: 'near', speed: 4.2, x: -6, riders: [{ preset: 'deliveryRider2020s', slot: 'riderSlot', action: 'pedal' }] },
      { kind: 'ride', make: () => V.car({ era: '2020s', seed: 1 }), lane: 'far', speed: 5.5, x: 6 },
      { kind: 'prop', make: sign('Kueh chang workshop\nSat 10am', { w: 1.3, h: 0.55 }), at: onWall(2.8), y: 0.3, fact: 'workshop', house: 2.8 },
    ],
    far: [
      { kind: 'stand', preset: 'tourist2020s', at: [1.5, STRIP], face: PI, action: 'photo', house: 2.8 },
      { kind: 'stand', preset: 'tourist2020s', at: [-9.6, STRIP], face: PI, action: 'photo', house: -8.4, seed: 7 },
      { kind: 'walk', preset: 'local2020s', lane: 'a', speed: 1.2, x: -3 },
      { kind: 'walk', preset: 'jogger2020s', lane: 'b', speed: 2.4, x: 9, action: 'run', extra: true },
      { kind: 'ride', make: () => V.bicycle(), lane: 'far', speed: 3.2, x: -9, riders: [{ preset: 'local2020s', slot: 'riderSlot', action: 'pedal' }], extra: true },
    ],
    trees: () => P.frangipani(),
  },
  '1990s': {
    near: [
      { kind: 'prop', make: () => P.scaffold({ width: 2.6, height: 7.6 }), at: [2.8 + 1.2, 0.75], fact: 'restore', house: 2.8 },
      { kind: 'stand', preset: 'painter1990s', at: [2.8 + 0.57, 1.12], face: PI, action: 'paint', house: 2.8 },
      { kind: 'prop', make: sign('URA Architectural\nHeritage Award 1999', { w: 1.1, h: 0.5, bg: '#2E5E57', fg: '#FFF8EC' }), at: onWall(-2.8), y: 0.35, fact: 'award', house: -2.8 },
      ...porch(-2.8, 'uncle1980s'),
      { kind: 'stand', preset: 'kid1990s', at: gateway(8.4, 0.2), face: 0.3, action: 'wave', house: 8.4, gate: true },
      { kind: 'walk', preset: 'local1990s', lane: 'b', speed: 1.1, x: 4 },
      { kind: 'ride', make: () => V.bicycle(), lane: 'near', speed: 3.2, x: -4, riders: [{ preset: 'local1990s', slot: 'riderSlot', action: 'pedal' }], fact: 'restore' },
      { kind: 'ride', make: () => V.car({ era: '1990s', seed: 0 }), lane: 'far', speed: 5, x: 2 },
    ],
    far: [
      ...porch(2.8, 'uncle1980s'),
      { kind: 'stand', preset: 'kid1990s', at: gateway(-2.8, 0.2), face: -0.2, action: 'wave', house: -2.8, gate: true },
      { kind: 'walk', preset: 'auntie1980s', lane: 'a', speed: 1.0, x: -6 },
      { kind: 'walk', preset: 'uncle1980s', lane: 'b', speed: 1.1, x: 7, extra: true },
    ],
    trees: () => P.frangipani(),
  },
  '1980s': {
    near: [
      { kind: 'park', make: () => V.car({ era: '1980s', seed: 1 }), at: [4.2, PARK_Z], fact: 'moving', house: 2.8 },
      ...movers(2.8, 3.6),
      { kind: 'prop', make: sign('TO LET', { w: 0.9, h: 0.45 }), at: onWall(-2.8), y: 0.4, fact: 'tolet', house: -2.8 },
      ...porch(-2.8, 'uncle1980s'),
      { kind: 'walk', preset: 'auntie1980s', lane: 'b', speed: 1.05, x: 6 },
      { kind: 'ride', make: () => V.motorbike(), lane: 'near', speed: 5, x: -8, riders: [{ preset: 'uncle1980s', slot: 'riderSlot', action: 'pedal' }] },
      { kind: 'ride', make: () => V.car({ era: '1980s', seed: 0 }), lane: 'far', speed: 4.5, x: 4 },
      { kind: 'prop', make: () => P.laundryPole({ seed: 2 }), at: [-2.8 + (WINDOW_U[0] - 0.5) * HOUSE_W, 0.1], y: 4.6, house: -2.8 },
      { kind: 'prop', make: () => P.tvAntenna(), at: [-2.8 + 1.4, -4.4], y: 10.2, roof: true, house: -2.8 },
      { kind: 'prop', make: () => P.tvAntenna(), at: [8.4 - 1.2, -4.4], y: 10.2, roof: true, house: 8.4 },
    ],
    far: [
      { kind: 'stand', preset: 'auntie1980s', at: [-2.8 + 1.2, 1.6], face: PI / 2, action: 'talk', house: -2.8 },
      { kind: 'stand', preset: 'uncle1980s', at: [-2.8 + 2.05, 1.6], face: -PI / 2, action: 'talk', house: -2.8 },
      { kind: 'walk', preset: 'uncle1980s', lane: 'a', speed: 1.1, x: 3 },
      { kind: 'prop', make: () => P.laundryPole({ seed: 5 }), at: [8.4 + (WINDOW_U[2] - 0.5) * HOUSE_W, 0.1], y: 4.6, house: 8.4 },
      { kind: 'prop', make: () => P.tvAntenna(), at: [2.8 + 1.4, -4.4], y: 10.2, roof: true, house: 2.8 },
    ],
  },
  '1960s': {
    near: [
      { kind: 'ride', make: () => V.trishaw(), lane: 'near', speed: 1.9, x: -6, riders: [{ preset: 'trishawRider1960s', slot: 'riderSlot', action: 'pedal' }, { preset: 'nyonya1960s', slot: 'seatSlot', action: 'sit', opts: { seat: 0 } }], fact: 'trishaw' },
      { kind: 'ride', make: () => V.pushcart(), lane: 'far', speed: 0.8, x: 4, riders: [{ preset: 'hawker1960s', slot: 'pusherSlot', action: 'push' }], fact: 'toktok', steam: true, escort: { preset: 'tokTokBoy1960s', fact: 'toktok' } },
      { kind: 'walk', preset: 'kuehSeller', lane: 'b', speed: 0.9, x: 5, action: 'carry-pole', long: 0.95 },
      { kind: 'stand', preset: 'schoolBoy1960s', at: [-2.8 + 1.0, STRIP], face: PI * 0.8, action: 'chapteh' },
      { kind: 'stand', preset: 'schoolGirl1960s', at: [-2.8 - 1.4, STRIP], face: PI * 0.6, action: 'five-stones' },
      { kind: 'stand', preset: 'samfuAuntie1960s', at: [8.4 + 1.3, 1.1], face: 0.2, action: 'sweep', house: 8.4 },
      { kind: 'visit', members: ['nyonya1960s', 'kid1960s'], from: -2.8, to: 2.8, start: 1.5, fact: 'firecrackers' },
      { kind: 'prop', make: () => P.firecrackers(), at: [dx(2.8) - 1.0, YARD_D - 0.25], y: 2.45, burst: 8, fact: 'firecrackers', house: 2.8 },
      ...lanterns([-8.4, -2.8, 2.8, 8.4]),
      { kind: 'prop', make: () => P.laundryPole({ seed: 3 }), at: [-8.4 + (WINDOW_U[2] - 0.5) * HOUSE_W, 0.1], y: 4.6, house: -8.4 },
      // Table: on the strip of far pavement across the road, the stall facing the houses.
      { kind: 'prop', make: () => P.banyan(), at: [-6.4, T_KERB + 1.2], layouts: ['table'], solid: [0.6, 0.6] },
      { kind: 'prop', make: () => P.kuehChangStall(), at: [-7.9, T_KERB + 0.6], rot: PI, layouts: ['table'], fact: 'kuehchang' },
      { kind: 'prop', make: () => P.banyan(), at: [-21.5, 0.6], layouts: ['walk'], solid: [0.6, 0.6] },
      { kind: 'prop', make: () => P.kuehChangStall(), at: [-21.5, 1.7], layouts: ['walk'], fact: 'kuehchang', solid: [0.7, 0.4] },
    ],
    far: [
      { kind: 'stand', preset: 'samfuAuntie1960s', at: [2.8 + 1.3, 1.1], face: -0.3, action: 'sweep', house: 2.8 },
      { kind: 'stand', preset: 'malayUncle1960s', at: gateway(-8.4, 0.25), face: 0, action: 'wave', house: -8.4, gate: true },
      { kind: 'stand', preset: 'schoolGirl1960s', at: [-2.8 - 1.4, STRIP], face: PI * 0.6, action: 'five-stones', seed: 4 },
      { kind: 'walk', preset: 'nyonya1960s', lane: 'a', speed: 0.95, x: -4 },
      { kind: 'walk', preset: 'kid1960s', lane: 'b', speed: 2.0, x: 6, action: 'run', extra: true },
      ...lanterns([-2.8, 2.8]),
    ],
  },
  '1930s': {
    near: [
      { kind: 'ride', make: () => V.rickshaw(), lane: 'near', speed: 1.3, x: -7, riders: [{ preset: 'rickshawPuller1930s', slot: 'pullerSlot', action: 'pull' }, { preset: 'baba1930s', slot: 'seatSlot', action: 'sit', opts: { seat: 0 } }], fact: 'trishaw' },
      { kind: 'ride', make: () => V.bicycle(), lane: 'far', speed: 2.6, x: 4, riders: [{ preset: 'babaLokchuan1930s', slot: 'riderSlot', action: 'pedal' }] },
      { kind: 'stand', preset: 'nyonyaElder1930s', at: gateway(-2.8), face: 0, action: 'pound', with: () => P.mortarPestle({ pestle: false }), withAt: [0, 0.42], fact: 'rempah', house: -2.8, gate: true },
      { kind: 'stand', preset: 'nyonyaElder1930s', at: gateway(2.8, -0.2), face: 0, action: 'fan', with: () => P.charcoalStove(), withAt: [0, 0.42], steam: true, fact: 'steam', house: 2.8, gate: true },
      { kind: 'walk', preset: 'nyonya1930s', lane: 'a', speed: 0.95, x: -3, from: 'door', house: -8.4 },
      { kind: 'walk', preset: 'babaLokchuan1930s', lane: 'b', speed: 1.1, x: 6 },
      { kind: 'walk', preset: 'kuehSeller', lane: 'a', speed: 0.9, x: 5, action: 'carry-pole', long: 0.95, extra: true },
    ],
    far: [
      { kind: 'stand', preset: 'nyonyaElder1930s', at: gateway(8.4), face: 0, action: 'pound', with: () => P.mortarPestle({ pestle: false }), withAt: [0, 0.42], fact: 'rempah', house: 8.4, seed: 3, gate: true },
      { kind: 'walk', preset: 'nyonya1930s', lane: 'b', speed: 0.95, x: 2 },
      { kind: 'walk', preset: 'baba1930s', lane: 'a', speed: 1.05, x: -7, extra: true },
      { kind: 'walk', preset: 'kuehSeller', lane: 'a', speed: 0.9, x: 4, action: 'carry-pole', long: 0.95 },
    ],
    trees: () => P.coconutPalm(),
  },
};

// An uncle on a stool by a kopi table just inside his open gate, reading the
// paper. Deep enough that the open gate leaves (0.7 m long) clear the table.
function porch(c, preset) {
  const x = dx(c);
  const z = YARD_D - 1.15;
  return [
    { kind: 'prop', make: () => P.coffeeTable(), at: [x - 0.3, z], house: c },
    { kind: 'stand', preset, at: [x + 0.32, z], face: -PI / 2, action: 'read', opts: { seat: 0.47 }, house: c, gate: true },
  ];
}

// Two movers carrying boxes from the house to the parked van, half a cycle apart.
function movers(c, stopX) {
  return [0, 5.4].map((delay) => ({ kind: 'shuttle', preset: 'mover1980s', house: c, stopX, delay, fact: 'moving' }));
}

// ---------------------------------------------------------------- small maths

// Damped spring from 0 to 1 over t = 0..1 (damping ratio 0.8: ~1.5% overshoot).
function spring(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const w = 6.25;
  const z = 0.8;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + (z / Math.sqrt(1 - z * z)) * Math.sin(wd * t));
}
const expoOut = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t)));
// The 'enter' motion token, cubic-bezier(.22, 1, .36, 1), solved for x.
function enterEase(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let u = t;
  for (let i = 0; i < 6; i++) {
    const x = 3 * 0.22 * u * (1 - u) ** 2 + 3 * 0.36 * u * u * (1 - u) + u ** 3 - t;
    const d = 3 * 0.22 * (1 - u) * (1 - 3 * u) + 3 * 0.36 * u * (2 - 3 * u) + 3 * u * u;
    u = Math.min(1, Math.max(0, u - x / (d || 1)));
  }
  return 3 * u * (1 - u) ** 2 + 3 * u * u * (1 - u) + u ** 3;
}
const angleTo = (from, to) => {
  let d = (to - from) % (2 * PI);
  if (d > PI) d -= 2 * PI;
  if (d < -PI) d += 2 * PI;
  return d;
};

// Colour blend in OKLab (perceptual): straight from one colour to the other,
// without the grey middle of an RGB blend or the rainbow detour of an HSL one.
// three.js colours hold linear sRGB, which is what OKLab starts from.
const cbrt = Math.cbrt;
function toOklab(c, out) {
  const l = cbrt(0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b);
  const m = cbrt(0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b);
  const s = cbrt(0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  out[0] = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  out[1] = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  out[2] = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return out;
}
const _la = [0, 0, 0];
const _lb = [0, 0, 0];
export function lerpOklab(out, from, to, k) {
  toOklab(from, _la);
  toOklab(to, _lb);
  const L = _la[0] + (_lb[0] - _la[0]) * k;
  let A = _la[1] + (_lb[1] - _la[1]) * k;
  let B = _la[2] + (_lb[2] - _la[2]) * k;
  // Keep the chroma on its own straight line, so the middle of the blend is
  // as colourful as the two ends instead of greying out.
  const c = Math.hypot(A, B);
  const want = Math.hypot(_la[1], _la[2]) * (1 - k) + Math.hypot(_lb[1], _lb[2]) * k;
  if (c > 1e-4) {
    A *= want / c;
    B *= want / c;
  }
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  out.r = Math.max(0, 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  out.g = Math.max(0, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  out.b = Math.max(0, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s);
  return out;
}

// Polyline with rounded corners (radius r), as a flat [x0, z0, x1, z1, ...].
function rounded(pts, r = 0.35) {
  const out = [pts[0][0], pts[0][1]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const [cx, cz] = pts[i + 1];
    const l1 = Math.hypot(bx - ax, bz - az);
    const l2 = Math.hypot(cx - bx, cz - bz);
    const k = Math.min(r, l1 / 2, l2 / 2);
    if (k < 0.02) {
      out.push(bx, bz);
      continue;
    }
    const px = bx - ((bx - ax) / l1) * k;
    const pz = bz - ((bz - az) / l1) * k;
    const qx = bx + ((cx - bx) / l2) * k;
    const qz = bz + ((cz - bz) / l2) * k;
    for (let s = 0; s <= 4; s++) {
      const u = s / 4;
      const v = 1 - u;
      out.push(v * v * px + 2 * v * u * bx + u * u * qx, v * v * pz + 2 * v * u * bz + u * u * qz);
    }
  }
  const last = pts[pts.length - 1];
  out.push(last[0], last[1]);
  const lens = [0];
  for (let i = 2; i < out.length; i += 2) lens.push(lens[lens.length - 1] + Math.hypot(out[i] - out[i - 2], out[i + 1] - out[i - 1]));
  return { pts: out, lens, total: lens[lens.length - 1] };
}

// Soft rounded-rectangle alpha mask for the table diorama base.
function baseTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.filter = 'blur(14px)';
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(26, 26, w - 52, h - 52, 60);
    ctx.fill();
  }, 256, 256);
}

// ---------------------------------------------------------------- the street

export function createStreet({ layout = 'walk', eraIndex = 0, quality = 'high' } = {}) {
  const L = LAYOUT[layout] || LAYOUT.walk;
  const walk = layout === 'walk';
  const table = layout === 'table';
  const LANE = table ? { ...BASE_LANE, far: { ...BASE_LANE.far, z: T_KERB - 1.0 } } : BASE_LANE;
  const farKerb = L.farKerb || FAR_KERB_Z;
  const clipX = L.clipX;
  const wrapPed = clipX + 1;
  const wrapCar = clipX + 7;
  const root = new THREE.Group();
  root.name = 'street';

  // Clipping: x in [-clipX, clipX] and z <= zMax, kept in world space by syncClip().
  // Walk mode also cuts everything off at the ground (y >= -0.002), so houses
  // can rise up out of it in the grow-in with nothing showing underneath, even
  // over the camera feed.
  const localPlanes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), clipX), new THREE.Plane(new THREE.Vector3(1, 0, 0), clipX)];
  if (Number.isFinite(L.zMax)) localPlanes.push(new THREE.Plane(new THREE.Vector3(0, 0, -1), L.zMax));
  if (walk) localPlanes.push(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.002));
  const clipPlanes = localPlanes.map((p) => p.clone());
  const clipped = new Set();
  function clipTree(obj) {
    obj.traverse((o) => {
      if (o.userData.noClip) return;
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        if (clipped.has(m)) continue;
        clipped.add(m);
        m.clippingPlanes = clipPlanes;
        m.needsUpdate = true;
      }
    });
  }

  const toWorldX = (side, x) => (side > 0 ? x : -x);
  const toWorldZ = (side, z) => (side > 0 ? z : F - z);

  // ---- ground: rolls out from the facade line during the grow-in.
  const groundGroup = new THREE.Group();
  root.add(groundGroup);
  const groundMats = { pave: toonUnique(PAVE.asphalt, { outline: false }), road: toonUnique(ROAD.asphalt, { outline: false }), kerb: toonUnique('#BDB5A8', { outline: false }), verge: toonUnique('#B9C98F', { outline: false }) };
  const half = clipX + 0.5;
  const plane = (x0, x1, z0, z1, mat, y = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    m.rotation.x = -PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    groundGroup.add(m);
    return m;
  };
  const kerbAt = (z) => {
    const k = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.12, 0.18), groundMats.kerb);
    k.position.set(0, 0.06, z);
    groundGroup.add(k);
  };
  plane(-half, half, YARD_D, KERB_Z, groundMats.pave, 0.12);
  plane(-half, half, KERB_Z, farKerb, groundMats.road, 0.01);
  kerbAt(KERB_Z);
  if (layout !== 'wall') {
    plane(-half, half, farKerb, farKerb + (walk ? PAVE_D : 1.8), groundMats.pave, 0.12);
    kerbAt(farKerb);
  }
  if (walk) {
    // Open ground past the ends of the house rows, on both sides.
    for (const s of [-1, 1]) {
      plane(s > 0 ? 16.8 : -half, s > 0 ? half : -16.8, -8, YARD_D, groundMats.verge, 0.005);
      plane(s > 0 ? 16.8 : -half, s > 0 ? half : -16.8, F - YARD_D, F + 8, groundMats.verge, 0.005);
    }
  }
  // Gate sills: the pavement runs on through each gateway to the yard's
  // edge, a step down onto the yard tiles (people step down onto them).
  {
    const sides = walk ? [1, -1] : [1];
    const sill = new THREE.BoxGeometry(GATE_HW * 2, PAVE_Y, 0.16);
    for (const side of sides) {
      for (const cx of L.houses) {
        const m = new THREE.Mesh(sill, groundMats.pave);
        m.position.set(toWorldX(side, dx(cx)), PAVE_Y / 2, toWorldZ(side, YARD_D - 0.07));
        groundGroup.add(m);
      }
    }
  }

  // The surface people stand on, at a side-local point (x, z) of side `side`'s frame.
  function surfaceAt(x, z) {
    if (z >= KERB_Z + KERB_HD) {
      if (z <= farKerb - KERB_HD || layout === 'wall') return ROAD_Y;
      if (z <= farKerb + (walk ? PAVE_D : 1.8)) return PAVE_Y;
      return walk ? VERGE_Y : 0;
    }
    if (z >= YARD_D - 0.15) return PAVE_Y;
    // In a yard, on a door step or in the hall.
    let cx = null;
    for (const c of L.houses) if (Math.abs(x - c) <= HOUSE_W / 2) cx = c;
    if (cx === null) return walk ? VERGE_Y : 0;
    const u = x - dx(cx);
    if (z < -0.2) return Math.abs(u) <= 0.95 ? PAVE_Y + 0.002 : YARD_Y;
    if (z <= 0.4 && Math.abs(u) <= 0.9) return PAVE_Y;
    return YARD_Y;
  }

  // ---- road markings, by era (they fade in with the ground in the grow-in).
  const parkedIn = (id) => {
    const sc = SCENES[id] || {};
    const out = [];
    for (const side of walk ? [1, -1] : [1]) {
      for (const r of (side > 0 ? sc.near : sc.far) || []) {
        if (r.kind !== 'park' || (r.house !== undefined && !L.houses.includes(r.house))) continue;
        const v = PARK_SIZE[id] || [4.0, 1.7];
        const hl = v[0] / 2 + 0.1;
        const hw = v[1] / 2 + 0.1;
        const wx = toWorldX(side, r.at[0]);
        const wz = toWorldZ(side, r.at[1]);
        out.push({ x0: wx - hl, x1: wx + hl, z0: wz - hw, z1: wz + hw });
      }
    }
    return out;
  };
  const markings = createMarkings({ near: KERB_Z + KERB_HD, far: farKerb - KERB_HD, x0: -half, x1: half, crossX: CROSS_X, avoid: parkedIn });
  groundGroup.add(markings.root);

  let base = null;
  if (layout === 'table') {
    const mat = flat('#EFE6D4', { alphaMap: baseTexture(), transparent: true, depthWrite: false });
    // Wider than the clipped street, so its soft edge shows all round.
    const z0 = -10;
    const z1 = L.zMax + 2.5;
    base = new THREE.Mesh(new THREE.PlaneGeometry(clipX * 2 + 6, z1 - z0), mat);
    base.rotation.x = -PI / 2;
    base.position.set(0, -0.03, (z0 + z1) / 2);
    base.renderOrder = -2;
    base.userData.noClip = true;
    root.add(base);
  }

  // ---- houses. body = the building, yard = walls and gate (separate so they animate apart).
  const era0 = ERAS[eraIndex];
  const houses = [];
  let doorBoxGeo = null;
  function addHouse(side, cx, index) {
    const slot = { side, cx, index, doors: { value: 0, out: new Set(), in: new Set(), held: false, nextFree: 0, waiters: [], busy: false }, parts: [] };
    const group = new THREE.Group();
    group.position.set(toWorldX(side, cx), 0, toWorldZ(side, 0));
    group.rotation.y = side > 0 ? 0 : PI;
    group.userData.house = houses.length;
    root.add(group);
    const partsList = walk ? [{ upper: true, ground: true, yard: true, roof: true }] : layout === 'wall' ? [{ ground: true }, { yard: true }] : [{ upper: true, ground: true, roof: true }, { yard: true }];
    for (const parts of partsList) {
      const h = createHouse({ era: era0, index, parts });
      group.add(h.root);
      slot.parts.push(h);
    }
    slot.body = slot.parts[0];
    slot.yard = slot.parts[1] || null;
    slot.group = group;
    // An invisible box over the doorway and the hall behind it, so a tap
    // anywhere in the open door (or, on the small table model, near it) hits
    // the door rather than the hall floor.
    const pad = table ? 0.4 : 0.1;
    const w = 1.5 + 2 * pad;
    const h = 3.0 + pad;
    const front = 0.2 + pad / 2;
    const box = new THREE.Mesh(doorBoxGeo || (doorBoxGeo = new THREE.BoxGeometry(w, h, 2.2 + front)), DOOR_PICK);
    box.position.set(DOOR_X, h / 2, (front - 2.2) / 2);
    box.userData.door = true;
    box.userData.noClip = true;
    group.add(box);
    houses.push(slot);
  }
  L.houses.forEach((cx, k) => addHouse(1, cx, k + 1));
  if (walk) L.houses.forEach((cx, k) => addHouse(-1, cx, k + 4));
  const houseOn = (side, c) => houses.find((h) => h.side === side && Math.abs(h.cx - c) < 0.1) || null;
  const houseAt = (side, x) => houses.find((h) => h.side === side && Math.abs(h.cx - x) <= HOUSE_W / 2) || null;

  let paint = null;
  let flooded = false;
  const paintFrom = PAINT_KEYS.map(() => new THREE.Color());
  if (layout === 'wall') {
    paint = createPaintLayer({ era: era0, index0: 1 });
    flooded = patchFlood(paint);
    root.add(paint.mesh);
  }

  // ---- colour easing between eras (in OKLab: no grey dip, no detour through other hues).
  const fades = [];
  let fadeT = FADE_S;
  function snapshotColours() {
    const snap = new Map();
    for (const h of houses) for (const part of h.parts) part.root.traverse((o) => o.material?.color && snap.set(o, o.material.color.clone()));
    return snap;
  }
  function startFade(snap) {
    for (const f of fades) if (f.mesh) f.mesh.material = f.shared;
    fades.length = 0;
    for (const [mesh, from] of snap) {
      const shared = mesh.material;
      if (!shared?.color || shared.color.equals(from)) continue;
      const m = mesh.userData.fadeMat || (mesh.userData.fadeMat = shared.clone());
      m.copy(shared);
      m.clippingPlanes = clipPlanes;
      m.color.copy(from);
      mesh.material = m;
      fades.push({ mesh, mat: m, from, to: shared.color.clone(), shared });
    }
    for (const g of Object.values(groundMats)) fades.push({ mat: g, from: g.color.clone(), to: g.userData.next.clone() });
    if (paint) {
      PAINT_KEYS.forEach((k, i) => {
        const u = paint.mesh.material.uniforms[k].value;
        fades.push({ mat: { color: u }, from: paintFrom[i].clone(), to: u.clone() });
        u.copy(paintFrom[i]);
      });
    }
    fadeT = 0;
  }
  function stepFade(dt) {
    if (fadeT >= FADE_S) return;
    fadeT = Math.min(FADE_S, fadeT + dt);
    const k = easeInOut(fadeT / FADE_S);
    for (const f of fades) lerpOklab(f.mat.color, f.from, f.to, k);
    if (fadeT >= FADE_S) {
      for (const f of fades) if (f.mesh) f.mesh.material = f.shared;
      fades.length = 0;
    }
  }

  // ---- agents ----------------------------------------------------------
  let clock = 0;
  let era = era0;
  let current = null; // the live scene set
  const leaving = []; // sets on their way out
  const cache = new Map(); // era id -> retired set, reused when the era comes back
  let dusk = 0;
  const viewer = { x: 0, z: 0, on: false };
  const quiet = quality === 'low';
  const tmp = new THREE.Vector3();

  function makePerson(preset, seed, fact) {
    const p = createPerson(preset, { seed });
    if (fact) p.root.userData.fact = fact;
    return p;
  }

  // An agent is anything that moves or stands on the street.
  function agent(set, role, side) {
    const node = new THREE.Group();
    node.visible = false;
    set.group.add(node);
    const a = { set, role, side, node, people: [], vehicle: null, x: 0, z: 0, heading: 0, target: 0, v: 0, legs: [], li: 0, leg: null, state: 'wait', startAt: 0, lane: null, rw: 0.2, rl: 0.25, road: false, blocked: 0, ghost: 0, leavingNow: false };
    set.agents.push(a);
    return a;
  }

  function buildSet(e) {
    const set = { era: e.id, group: new THREE.Group(), agents: [], props: [], t0: clock, state: 'live', lampsStyle: e.lamps };
    root.add(set.group);
    const sc = SCENES[e.id] || { near: [] };
    let seed = 11;
    const sides = walk ? [1, -1] : [1];
    for (const side of sides) {
      // One side of the street shows the whole road, so it takes the other side's traffic too.
      const list = side > 0 ? [...sc.near, ...(walk ? [] : (sc.far || []).filter((r) => r.kind === 'ride'))] : sc.far || [];
      for (const r of list) {
        if (r.layouts && !r.layouts.includes(layout)) continue;
        if (r.extra && quiet) continue;
        if (r.house !== undefined && !houseOn(side, r.house)) continue;
        if (r.roof && layout === 'wall') continue;
        const rs = side < 0 && r.kind === 'ride' ? 1 : side; // road traffic always uses world lanes
        if (r.kind === 'prop' || r.kind === 'park') addProp(set, r, side);
        else if (r.kind === 'stand') {
          const a = agent(set, r, side);
          const p = makePerson(r.preset, r.seed || seed++, r.fact);
          a.people.push(p);
          a.node.add(p.root);
          if (r.with) {
            const w = r.with();
            w.root.position.set(r.withAt[0], 0, r.withAt[1]);
            if (r.fact) w.root.userData.fact = r.fact;
            a.extras = [w];
            a.node.add(w.root);
            if (r.steam) {
              const st = P.steam({ rate: 0.8 });
              st.root.position.set(r.withAt[0], 0.55, r.withAt[1]);
              a.extras.push(st);
              a.node.add(st.root);
            }
          }
        } else if (r.kind === 'walk') {
          const a = agent(set, r, side);
          const p = makePerson(r.preset, r.seed || seed++, r.fact);
          a.people.push(p);
          a.node.add(p.root);
          if (r.long) a.rl = r.long;
        } else if (r.kind === 'ride') {
          const a = agent(set, r, rs);
          const v = r.make();
          if (r.fact) v.root.userData.fact = r.fact;
          a.vehicle = v;
          a.node.add(v.root);
          a.road = true;
          a.rl = (v.length || 2) / 2;
          a.rw = (v.width || 0.8) / 2;
          for (const rd of r.riders || []) {
            const p = makePerson(rd.preset, seed++, r.fact);
            v[rd.slot].add(p.root);
            // floor: where a seated passenger's feet rest (vehicles.js footrest).
            p.setAction(rd.action, { gripL: v.gripL, gripR: v.gripR, footL: v.footL, footR: v.footR, floor: v.footrest, ...(rd.opts || {}) });
            a.people.push(p);
          }
          if (r.steam && v.steamAnchor) {
            const st = P.steam({ rate: 0.8 });
            v.steamAnchor.add(st.root);
            a.extras = [st];
          }
          if (r.escort) {
            const b = agent(set, { kind: 'escort', fact: r.escort.fact }, rs);
            const p = makePerson(r.escort.preset, seed++, r.escort.fact);
            b.people.push(p);
            b.node.add(p.root);
            b.leader = a;
            b.off = 2.6;
            b.walking = true;
            a.escort = b;
          }
        } else if (r.kind === 'shuttle') {
          const a = agent(set, r, side);
          const p = makePerson(r.preset, seed++, r.fact);
          a.people.push(p);
          a.node.add(p.root);
        } else if (r.kind === 'visit') {
          if (!houseOn(side, r.from) || !houseOn(side, r.to)) continue;
          r.members.forEach((preset, k) => {
            const a = agent(set, { ...r, kind: 'visit', k }, side);
            const p = makePerson(preset, seed++, r.fact);
            a.people.push(p);
            a.node.add(p.root);
          });
        }
      }
    }
    // Lamps and trees along the kerb strips: lamps on the party walls, trees between.
    const lampStyle = e.lamps || 'modern';
    for (const side of sides) {
      const lampXs = !walk ? [-5.6, 5.6] : side > 0 ? [-16.8, -5.6, 5.6, 16.8] : [-22.4, -11.2, 0, 11.2, 22.4];
      for (const x of lampXs) addProp(set, { kind: 'prop', make: () => P.streetLamp({ style: lampStyle }), at: [x, STRIP], solid: [0.15, 0.15], lamp: true }, side);
      if (sc.trees) {
        // On the table the camera looks down from the road side, so full-height
        // trees at the ends would hide the houses: they are drawn smaller there.
        const xs = walk ? (side > 0 ? [-22.4, -11.2, 11.2, 22.4] : [-16.8, -5.6, 16.8]) : layout === 'table' ? [-9.8, 9.8] : [-7.4, 7.4];
        for (const x of xs) addProp(set, { kind: 'prop', make: sc.trees, at: [x, STRIP], solid: [0.25, 0.25], rot: x * 1.7, size: layout === 'table' ? 0.6 : 1 }, side);
      }
    }
    set.props.forEach((pr, i) => (pr.order = i));
    if (table) {
      for (const a of set.agents) {
        a.node.scale.setScalar(T_SCALE);
        a.rl *= T_SCALE;
        a.rw *= T_SCALE;
      }
    }
    for (const a of set.agents) if (!a.vehicle) for (const p of a.people) p.setGround(groundFor(a));
    clipTree(set.group);
    return set;
  }

  function addProp(set, r, side) {
    const obj = r.make();
    const [x, z] = r.at;
    const node = new THREE.Group();
    node.position.set(toWorldX(side, x), r.y !== undefined ? r.y : r.kind === 'park' ? ROAD_Y : surfaceAt(x, z), toWorldZ(side, z));
    node.rotation.y = (r.kind === 'park' ? PI / 2 : r.rot || 0) + (side < 0 ? PI : 0);
    if (r.size) obj.root.scale.multiplyScalar(r.size);
    node.add(obj.root);
    if (r.fact) obj.root.userData.fact = r.fact;
    let glow = null;
    if (r.glow) {
      glow = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), flat('#FF7A3A', { transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.position.y = -0.42;
      node.add(glow);
    }
    node.scale.setScalar(0.001);
    node.visible = false;
    set.group.add(node);
    const solid = r.solid || (r.kind === 'park' ? [(obj.length || 4) / 2 + 0.1, (obj.width || 1.7) / 2 + 0.1] : null);
    const pr = { r, obj, node, glow, side, x, z, solid, shown: 0, at: 0, out: -1, burstAt: r.burst };
    set.props.push(pr);
    return pr;
  }

  // ---- legs: what an agent does next.
  const path = (pts, speed, action, extra = {}) => ({ t: 'path', pts, speed, action, ...extra });
  const act = (action, face, time = Infinity, opts) => ({ t: 'act', action, face, time, opts });
  const doIt = (fn) => ({ t: 'do', fn });
  const waitFor = (fn) => ({ t: 'wait', fn });
  const gone = () => ({ t: 'gone' });

  const doorOf = (a, c) => houseOn(a.side, c)?.doors;
  function openFor(a, doors, dir) {
    return doIt(() => {
      doors[dir].add(a);
      a.doorRefs = a.doorRefs || [];
      a.doorRefs.push([doors, dir]);
    });
  }
  function release(a) {
    for (const [doors, dir] of a.doorRefs || []) doors[dir].delete(a);
    a.doorRefs = null;
  }
  // Out of a front door: wait for the doorway, open it, step out.
  function outOfDoor(a, c, to, speed, action = 'walk') {
    const d = doorOf(a, c);
    return [
      waitFor(() => d.in.size === 0 && clock >= d.nextFree && !d.held),
      doIt(() => (d.nextFree = clock + 1.5)),
      openFor(a, d, 'out'),
      doIt(() => {
        a.x = dx(c);
        a.z = INSIDE;
        a.heading = a.target = 0;
      }),
      waitFor(() => d.value > 0.55),
      doIt(() => (a.node.visible = true)),
      path([[dx(c), INSIDE], ...to], speed, action),
      doIt(() => release(a)),
    ];
  }
  // Into a house through its gate and door, then gone.
  // (approachDoor has opened the door before they reach the gate.)
  function intoDoor(a, c, fromLaneZ, speed) {
    const gx = dx(c);
    const pts = [[gx, fromLaneZ], [gx, GATE_IN], [gx, INSIDE]];
    return [path(pts, speed, a.role.kind === 'walk' ? a.role.action || 'walk' : 'walk', { cross: fromLaneZ > LANE.a.z + 0.2 }), doIt(() => release(a)), gone()];
  }
  function approachDoor(a, c) {
    return openFor(a, doorOf(a, c), 'in');
  }

  // Appear at a street end once nobody is standing in the way there.
  function laneFree(lane, x, self) {
    const ln = LANE[lane];
    for (const b of ln.road ? cars : peds) if (b !== self && b.node.visible && b.lane === lane && Math.abs(b.x - x) < (self?.rl || 0) + b.rl + (ln.road ? 4 : 1.2)) return false;
    return true;
  }
  function fromEdge(a, lane, place) {
    const ln = LANE[lane];
    return [waitFor(() => laneFree(lane, -ln.dir * (ln.road ? clipX + 3 : wrapPed), a)), doIt(place)];
  }

  // Legs for an agent's role. mode: 'placed' (already doing it) or 'enter'.
  function plan(a, mode) {
    const r = a.role;
    a.legs = [];
    a.li = 0;
    a.leg = null;
    a.leavingNow = false;
    a.v = 0;
    a.lane = null;
    a.blocked = 0;
    a.ghost = 0;
    release(a);
    const out = a.legs;
    const face = (dir) => (dir > 0 ? PI / 2 : -PI / 2);
    const placeAt = (x, z, heading) => {
      a.x = x;
      a.z = z;
      a.heading = a.target = heading;
      a.node.visible = true;
    };
    if (r.kind === 'stand') {
      const [sx, sz] = r.at;
      if (mode === 'placed') placeAt(sx, sz, r.face || 0);
      else if (sz < YARD_D) out.push(...outOfDoor(a, r.house, [[dx(r.house), 0.4], [sx, sz]], 1.0));
      else {
        // From the nearest edge along a lane, then a step onto the kerb strip.
        const fromLeft = sx < 0;
        const ln = fromLeft ? 'a' : 'b';
        out.push(...fromEdge(a, ln, () => placeAt(fromLeft ? -wrapPed : wrapPed, LANE[ln].z, face(LANE[ln].dir))));
        out.push({ t: 'lane', lane: ln, speed: 1.2, action: 'walk', until: sx - (fromLeft ? 0.5 : -0.5) });
        out.push(path([[sx, sz]], 1.0, 'walk', { cross: fromLeft }));
      }
      // Sitting in the gateway keeps the gate (and the door behind) open.
      if (r.gate) out.push(openFor(a, doorOf(a, r.house), 'out'));
      out.push(act(r.action, r.face || 0, Infinity, r.opts));
    } else if (r.kind === 'walk') {
      const ln = LANE[r.lane];
      if (mode === 'placed') placeAt(r.x, ln.z, face(ln.dir));
      else if (r.from === 'door' && houseOn(a.side, r.house)) out.push(...outOfDoor(a, r.house, [[dx(r.house), GATE_IN], [dx(r.house), ln.z]], 1.1));
      else out.push(...fromEdge(a, r.lane, () => placeAt(-ln.dir * wrapPed, ln.z, face(ln.dir))));
      out.push({ t: 'lane', lane: r.lane, speed: r.speed, action: r.action || 'walk' });
    } else if (r.kind === 'ride') {
      const ln = LANE[r.lane];
      const spawn = () => placeAt(mode === 'placed' ? r.x : -ln.dir * (clipX + a.rl + 0.5), ln.z, face(ln.dir));
      if (mode === 'placed') spawn();
      else out.push(...fromEdge(a, r.lane, spawn));
      out.push({ t: 'lane', lane: r.lane, speed: r.speed });
    } else if (r.kind === 'escort') {
      a.off = 2.6;
      a.walking = true;
      out.push(doIt(() => setAct(a, 'walk')), { t: 'escort' });
    } else if (r.kind === 'shuttle') {
      const g = dx(r.house);
      const outX = g + 0.25; // two tracks through the gate: out on the right, back on the left
      const inX = g - 0.25;
      const d = doorOf(a, r.house);
      if (mode === 'placed' && !r.delay) placeAt(outX, 0.5, 0);
      else out.push(...outOfDoor(a, r.house, [[outX, 0.5]], 1.0));
      // The door and gate stay open while they work, so nobody walks through a shut gate.
      out.push(openFor(a, d, 'in'));
      const loopAt = out.length;
      out.push(
        act('idle', PI, 0.8),
        waitFor(() => !d.held), // someone is looking in at the door: wait inside
        path([[outX, GATE_IN]], 1.0, 'carry'),
        path([[outX, STRIP], [r.stopX, STRIP]], 1.0, 'carry', { cross: true }),
        act('idle', 0, 0.8),
        path([[inX, STRIP], [inX, GATE_IN]], 1.1, 'walk', { cross: true }),
        path([[inX, 0.5], [outX, 0.5]], 1.0, 'walk'),
        { t: 'loop', to: loopAt },
      );
    } else if (r.kind === 'visit') {
      const d0 = dx(r.from);
      const d1 = dx(r.to);
      const ln = d1 > d0 ? 'a' : 'b';
      const lz = LANE[ln].z;
      out.push(waitFor(() => clock - a.set.t0 >= r.start + r.k * 1.4));
      out.push(...outOfDoor(a, r.from, [[d0, GATE_IN], [d0, lz]], 1.15));
      out.push({ t: 'lane', lane: ln, speed: 1.15, action: 'walk', until: d1 - Math.sign(d1 - d0) * 1.8 });
      out.push(approachDoor(a, r.to));
      out.push({ t: 'lane', lane: ln, speed: 1.15, action: 'walk', until: d1 });
      out.push(...intoDoor(a, r.to, lz, 1.0));
    }
  }

  // Legs that take an agent off the street, about 40% quicker than arriving:
  // into the nearest house through its gate and door, or off the nearest edge.
  function planLeave(a) {
    if (a.state !== 'run' || !a.node.visible) {
      hide(a);
      return;
    }
    const r = a.role;
    const laneNow = a.lane && !LANE[a.lane].road ? a.lane : null;
    a.leavingNow = true;
    a.li = 0;
    a.leg = null;
    a.ghost = 0;
    const out = (a.legs = []);
    if (a.road) {
      out.push({ t: 'lane', lane: r.lane, speed: r.speed * 1.4, until: LANE[r.lane].dir * wrapCar }, gone());
      return;
    }
    if (r.kind === 'escort') {
      out.push({ t: 'escort' });
      return;
    }
    const gait = r.kind === 'walk' ? r.action || 'walk' : 'walk';
    const h = a.z < YARD_D - 0.05 ? houseAt(a.side, a.x) : null;
    if (h) {
      // In a yard (or a doorway): straight back indoors.
      const g = dx(h.cx);
      const pts = a.z < 0.4 ? [[g, INSIDE]] : [[g, 0.4], [g, INSIDE]];
      out.push(approachDoor(a, h.cx), path(pts, 1.4, gait), doIt(() => release(a)), gone());
      return;
    }
    const dir = laneNow ? LANE[laneNow].dir : a.x < 0 ? -1 : 1;
    const laneId = laneNow || (dir > 0 ? 'a' : 'b');
    const lz = LANE[laneId].z;
    let best = null;
    for (const hh of houses) {
      if (hh.side !== a.side || hh.doors.busy || hh.doors.out.size) continue;
      const g = dx(hh.cx);
      if ((g - a.x) * dir > 2.0 && (best === null || Math.abs(g - a.x) < Math.abs(best - a.x))) best = g;
    }
    if (!laneNow) out.push(path([[a.x, lz]], 1.4, gait, { cross: true }));
    const speed = Math.max(1.5, r.speed || 0);
    if (best !== null && Math.abs(best - a.x) < 7) {
      const c = best - DOOR_X;
      out.push(approachDoor(a, c), { t: 'lane', lane: laneId, speed, action: gait, until: best }, ...intoDoor(a, c, lz, 1.4));
    } else {
      out.push({ t: 'lane', lane: laneId, speed, action: gait, until: dir * wrapPed }, gone());
    }
  }

  function hide(a) {
    a.state = 'gone';
    a.node.visible = false;
    a.lane = null;
    release(a);
  }

  // ---- per-frame agent motion.
  const peds = [];
  const cars = [];
  function startLeg(a) {
    const leg = a.legs[a.li];
    a.leg = leg;
    if (!leg) return;
    if (leg.t === 'path') {
      leg.poly = rounded([[a.x, a.z], ...leg.pts]);
      leg.s = 0;
      leg.waiting = Boolean(leg.cross);
      leg.waitT = 0;
      if (leg.action) setAct(a, leg.action);
      a.lane = null;
    } else if (leg.t === 'lane') {
      a.lane = leg.lane;
      setAct(a, leg.action || 'walk');
    } else if (leg.t === 'act') {
      leg.left = leg.time;
      a.lane = null;
      setAct(a, leg.action, leg.opts);
      if (leg.face !== undefined) a.target = leg.face;
    }
  }
  function setAct(a, name, opts) {
    if (a.road) return;
    for (const p of a.people) if (p.action !== name || opts) p.setAction(name, opts || {});
  }
  function nextLeg(a) {
    a.li++;
    startLeg(a);
  }

  // Is the stretch of pavement lanes around x clear for someone to cross?
  function lanesClear(a, x) {
    for (const b of peds) {
      if (b === a || b.side !== a.side || !b.node.visible) continue;
      // One crossing at a time in the same stretch.
      if (b.leg?.t === 'path' && b.leg.cross && !b.leg.waiting && b.leg.s < b.leg.poly.total && Math.abs(b.x - x) < 1.4) return false;
      if (!b.lane) continue;
      const ln = LANE[b.lane];
      const ahead = (x - b.x) * ln.dir; // > 0: b is coming towards x
      // Someone standing still a little way off (perhaps waiting for us) is no threat.
      if ((b.speedNow || 0) < 0.1 && Math.abs(x - b.x) > 0.7) continue;
      if (ahead > -1.4 && ahead < 2.6) return false;
    }
    if (viewer.on && sideViewer(a.side) && Math.abs(vx - x) < 1.2 && vz > LANE.a.z - 0.4 && vz < STRIP) return false;
    return true;
  }
  let vx = 0;
  let vz = 0;
  function sideViewer(side) {
    if (!viewer.on) return false;
    vx = side > 0 ? viewer.x : -viewer.x;
    vz = side > 0 ? viewer.z : F - viewer.z;
    return true;
  }

  // How far a can move along heading (hx, hz) before reaching whoever is ahead.
  function room(a, hx, hz, list) {
    let best = Infinity;
    for (const b of list) {
      if (b === a || b.side !== a.side || !b.node.visible || b.state === 'gone' || b === a.escort || b === a.leader) continue;
      const rx = b.x - a.x;
      const rz = b.z - a.z;
      const fwd = rx * hx + rz * hz;
      if (fwd <= 0) continue;
      const lat = Math.abs(rx * hz - rz * hx);
      const bh = Math.abs(Math.sin(b.heading) * hx + Math.cos(b.heading) * hz);
      const bl = bh * b.rl + (1 - bh) * b.rw;
      const bw = bh * b.rw + (1 - bh) * b.rl;
      if (lat >= a.rw + bw) continue;
      const gap = fwd - a.rl - bl - (a.road ? 2.2 : 0.55);
      if (gap < best) best = gap;
    }
    return Math.min(best, viewerRoom(a, hx, hz));
  }
  function viewerRoom(a, hx, hz) {
    let best = Infinity;
    if (sideViewer(a.side)) {
      const rx = vx - a.x;
      const rz = vz - a.z;
      const fwd = rx * hx + rz * hz;
      if (fwd > 0 && Math.abs(rx * hz - rz * hx) < a.rw + 0.3) best = Math.min(best, fwd - a.rl - 0.3 - (a.road ? 2 : 0.5));
    }
    return best;
  }

  function moveBy(a, want, dt, list) {
    const hx = Math.sin(a.target);
    const hz = Math.cos(a.target);
    // Letting two stuck agents pass through each other never applies to the viewer.
    const free = a.ghost > 0 ? viewerRoom(a, hx, hz) : room(a, hx, hz, list);
    // Slow down smoothly inside the last 0.7 m (2.5 m for vehicles).
    const soft = a.road ? 2.5 : 0.7;
    const goal = want * clamp01(free / soft);
    a.v += (goal - a.v) * Math.min(1, dt * (goal < a.v ? 10 : 4));
    let step = Math.max(0, Math.min(a.v * dt, free));
    if (step < 1e-4 && want > 0 && free < viewerRoom(a, hx, hz) - 1e-6) {
      a.blocked += dt;
      // Two people waiting for each other: let one through rather than freeze.
      if (a.blocked > 3) a.ghost = 1.2;
    } else a.blocked = 0;
    if (a.ghost > 0) a.ghost -= dt;
    a.speedNow = step / Math.max(dt, 1e-4);
    return step;
  }

  function stepAgent(a, dt) {
    if (a.state === 'gone') return;
    if (a.state === 'wait') {
      if (clock - a.set.t0 < a.startAt) return;
      a.state = 'run';
      startLeg(a);
    }
    if (!a.leg && a.li < a.legs.length) startLeg(a);
    let leg = a.leg;
    const list = a.road ? cars : peds;
    a.speedNow = 0;
    let guard = 0;
    while (leg && guard++ < 8) {
      if (leg.t === 'do') {
        leg.fn();
        nextLeg(a);
        leg = a.leg;
        continue;
      }
      if (leg.t === 'wait') {
        if (!leg.fn()) break;
        nextLeg(a);
        leg = a.leg;
        continue;
      }
      if (leg.t === 'loop') {
        a.li = leg.to - 1;
        nextLeg(a);
        leg = a.leg;
        continue;
      }
      if (leg.t === 'gone') {
        hide(a);
        return;
      }
      break;
    }
    if (!leg) return;
    if (leg.t === 'path') {
      if (leg.waiting) {
        leg.waitT += dt;
        // Wait for a gap in the pavement traffic (but not for ever).
        if (leg.waitT < 6 && !lanesClear(a, leg.pts[0][0])) {
          a.v = 0;
          turn(a, dt);
          return;
        }
        leg.waiting = false;
      }
      const poly = leg.poly;
      if (poly.total < 0.01) {
        nextLeg(a);
        turn(a, dt);
        return;
      }
      // Aim along the path a little ahead, so the body turns into corners.
      const s0 = leg.s;
      const look = sampleDir(poly, s0 + 0.15);
      a.target = look;
      const step = moveBy(a, leg.speed * (a.leavingNow ? 1.4 : 1), dt, list);
      leg.s = Math.min(poly.total, s0 + step);
      samplePos(poly, leg.s, a);
      if (leg.s >= poly.total - 1e-4) nextLeg(a);
    } else if (leg.t === 'lane') {
      const ln = LANE[leg.lane];
      a.target = ln.dir > 0 ? PI / 2 : -PI / 2;
      const step = moveBy(a, leg.speed, dt, list);
      a.x += ln.dir * step;
      a.z += (ln.z - a.z) * Math.min(1, dt * 4);
      if (leg.until !== undefined) {
        if ((a.x - leg.until) * ln.dir >= 0) nextLeg(a);
      } else {
        // Loop round behind the curtain, once the far end is clear.
        const wrap = a.road ? wrapCar : wrapPed;
        if (a.x * ln.dir > wrap && laneFree(leg.lane, a.x - ln.dir * 2 * wrap, a)) a.x -= ln.dir * 2 * wrap;
      }
    } else if (leg.t === 'act') {
      a.v = 0;
      if (Number.isFinite(leg.left)) {
        leg.left -= dt;
        if (leg.left <= 0) nextLeg(a);
      }
    } else if (leg.t === 'escort') {
      const L0 = a.leader;
      if (L0.state === 'gone') {
        hide(a);
        return;
      }
      // The tok-tok boy runs a few metres ahead, stops to strike the bamboo,
      // and sets off again once the cart has nearly caught up.
      const lv = L0.speedNow || 0;
      if (a.walking) {
        a.off += 0.8 * dt;
        if (a.off >= 5) {
          a.walking = false;
          setAct(a, 'clap-tok');
        }
      } else {
        a.off -= lv * dt;
        if (a.off <= 2.6) {
          a.walking = true;
          setAct(a, 'walk');
        }
      }
      const hx = Math.sin(L0.heading);
      const hz = Math.cos(L0.heading);
      a.x = L0.x + hx * a.off;
      a.z = L0.z + hz * a.off;
      a.target = L0.heading;
      a.speedNow = a.walking ? lv + 0.8 : 0;
      a.node.visible = L0.node.visible;
    }
    turn(a, dt);
  }

  function turn(a, dt) {
    a.heading += angleTo(a.heading, a.target) * Math.min(1, dt / 0.07);
  }

  function samplePos(poly, s, out) {
    const { pts, lens } = poly;
    let i = 1;
    while (i < lens.length - 1 && lens[i] < s) i++;
    const seg = lens[i] - lens[i - 1] || 1;
    const u = clamp01((s - lens[i - 1]) / seg);
    out.x = pts[(i - 1) * 2] + (pts[i * 2] - pts[(i - 1) * 2]) * u;
    out.z = pts[(i - 1) * 2 + 1] + (pts[i * 2 + 1] - pts[(i - 1) * 2 + 1]) * u;
  }
  const _p0 = { x: 0, z: 0 };
  const _p1 = { x: 0, z: 0 };
  function sampleDir(poly, s) {
    const a = Math.max(0, Math.min(poly.total - 0.05, s - 0.1));
    samplePos(poly, a, _p0);
    samplePos(poly, Math.min(poly.total, a + 0.1), _p1);
    const ddx = _p1.x - _p0.x;
    const ddz = _p1.z - _p0.z;
    if (Math.abs(ddx) + Math.abs(ddz) < 1e-5) return 0;
    return Math.atan2(ddx, ddz);
  }

  function placeNode(a) {
    a.node.position.set(toWorldX(a.side, a.x), surfaceAt(a.x, a.z), toWorldZ(a.side, a.z));
    a.node.rotation.y = a.heading + (a.side < 0 ? PI : 0);
  }
  // A person's feet find the pavement, kerb, steps and yard under them: the
  // height of the surface at a point of their root frame, relative to the root.
  function groundFor(a) {
    return (x, z) => {
      const s = a.node.scale.x;
      const c = Math.cos(a.heading);
      const sn = Math.sin(a.heading);
      return (surfaceAt(a.x + s * (c * x + sn * z), a.z + s * (c * z - sn * x)) - a.node.position.y) / s;
    };
  }

  // ---- props: pop in with a slight overshoot, staggered; out faster.
  function stepProps(set, dt, t, leavingSet) {
    const st = clock - set.t0;
    for (const pr of set.props) {
      let k;
      if (leavingSet) {
        if (pr.out < 0) pr.out = clock + pr.order * 0.03;
        k = 1 - easeInOut((clock - pr.out) / 0.35);
      } else {
        k = spring((st - pr.at) / 0.7);
      }
      pr.node.scale.setScalar(Math.max(0.001, k));
      pr.node.visible = k > 0.002;
      if (!pr.node.visible) continue;
      pr.obj.update?.(dt, t);
      if (pr.glow) pr.glow.material.opacity = 0.35 * dusk;
      if (pr.burstAt !== undefined && !leavingSet && st >= pr.burstAt) {
        pr.obj.burst();
        pr.burstAt += 12;
      }
    }
  }

  function startSet(set, mode, offset = 0) {
    // Entrance timing: props first, then people out of doors and gates
    // (staggered), vehicles rolling in last.
    set.t0 = clock;
    set.state = 'live';
    set.group.visible = true;
    set.props.forEach((pr, i) => (pr.at = mode === 'placed' ? -10 : offset + 0.1 + i * 0.08));
    for (const h of houses) h.doors.busy = false;
    let k = 0;
    let v = 0;
    for (const a of set.agents) {
      a.state = 'wait';
      a.node.visible = false;
      plan(a, mode);
      const r = a.role;
      if (r.kind === 'shuttle' || r.gate) houseOn(a.side, r.house).doors.busy = true;
      if (r.kind === 'visit' || r.kind === 'shuttle') a.startAt = (mode === 'placed' ? 0 : offset) + (r.delay || 0);
      else if (mode === 'placed') a.startAt = 0;
      else if (a.road) a.startAt = offset + 0.9 + v++ * 0.9;
      else a.startAt = offset + 0.35 + k++ * 0.3;
    }
    for (const a of set.agents) if (a.role.kind === 'escort') a.startAt = a.leader.startAt;
  }

  function retire(set) {
    set.state = 'retired';
    set.group.visible = false;
    for (const a of set.agents) hide(a);
    if (!cache.has(set.era)) cache.set(set.era, set);
    else disposeSet(set);
  }
  function disposeSet(set) {
    set.group.removeFromParent();
    for (const a of set.agents) {
      a.people.forEach((p) => p.dispose());
      a.vehicle?.dispose?.();
      a.extras?.forEach((x) => x.dispose?.());
    }
    for (const pr of set.props) {
      pr.obj.dispose?.();
      pr.glow?.geometry.dispose();
      pr.glow?.material.dispose();
    }
  }

  function takeSet(e) {
    const cached = cache.get(e.id);
    if (cached) {
      cache.delete(e.id);
      root.add(cached.group);
      for (const pr of cached.props) {
        pr.out = -1;
        if (pr.r.burst !== undefined) pr.burstAt = pr.r.burst;
      }
      return cached;
    }
    return buildSet(e);
  }

  function refreshLists() {
    peds.length = 0;
    cars.length = 0;
    for (const s of [current, ...leaving]) {
      if (!s) continue;
      for (const a of s.agents) if (a.state !== 'gone') (a.road ? cars : peds).push(a);
    }
  }

  // ---- doors -----------------------------------------------------------
  function stepDoors(dt) {
    for (const h of houses) {
      const d = h.doors;
      const open = d.held || d.out.size > 0 || d.in.size > 0;
      const before = d.value;
      d.value = clamp01(d.value + (open ? dt / 0.8 : -dt / 0.5));
      if (d.value !== before) h.body.setDoorOpen(d.value);
      if (h.yard && d.value !== before) h.yard.setDoorOpen(d.value);
      if (d.value >= 1 && d.waiters.length) d.waiters.splice(0).forEach((fn) => fn());
    }
  }

  // ---- era -------------------------------------------------------------
  function applyLook(e) {
    for (const h of houses) for (const part of h.parts) part.setEra(e, h.index);
    groundMats.road.userData.next = new THREE.Color(ROAD[e.road] || ROAD.asphalt);
    groundMats.pave.userData.next = new THREE.Color(PAVE[e.road] || PAVE.asphalt);
    groundMats.kerb.userData.next = groundMats.kerb.color.clone();
    groundMats.verge.userData.next = new THREE.Color(e.road === 'laterite' ? '#A9C27E' : '#B9C98F');
    markings.setEra(e.id, { instant: !fadeOn });
    clipTree(markings.root);
    if (paint) {
      PAINT_KEYS.forEach((k, i) => paintFrom[i].copy(paint.mesh.material.uniforms[k].value));
      paint.setEra(e, 1);
    }
    for (const h of houses) for (const part of h.parts) clipTree(part.root);
  }

  let eraIdx = eraIndex;
  let fadeOn = false;
  function setEra(index, { instant = false } = {}) {
    if (index === eraIdx && !instant) return;
    eraIdx = index;
    const next = ERAS[index];
    const snap = instant ? null : snapshotColours();
    fadeOn = !instant;
    applyLook(next);
    if (snap) startFade(snap);
    else {
      for (const g of Object.values(groundMats)) g.color.copy(g.userData.next);
      fadeT = FADE_S;
    }
    era = next;
    if (current) {
      if (instant) retire(current);
      else {
        current.state = 'leaving';
        for (const a of current.agents) planLeave(a);
        leaving.push(current);
        // Quick era taps (or eras changing while the street is not being
        // updated) would otherwise stack crowds that all walk out at once.
        // Keep the two latest walking out; older ones go now.
        while (leaving.length > 2) retire(leaving.shift());
      }
    }
    if (instant) {
      leaving.splice(0).forEach(retire);
    }
    current = takeSet(next);
    startSet(current, instant ? 'placed' : 'enter');
    refreshLists();
  }

  // ---- grow-in -----------------------------------------------------------
  let growT = 1;
  function restartGrow() {
    leaving.splice(0).forEach(retire);
    if (current) retire(current);
    current = takeSet(era);
    startSet(current, 'enter', walk ? WALK_GROW.people : 1.7);
    // In the grow-in, props pop between 1.6 and 2.6 s and people follow
    // (walk: once the houses are up, at 2.3 s).
    refreshLists();
    for (const h of houses) {
      h.doors.out.clear();
      h.doors.in.clear();
    }
  }
  // Walk: rows of houses rise out of the ground (the side the viewer faces
  // first, each row from the middle outwards); the paint fades in on the road;
  // then people step out and vehicles arrive (restartGrow).
  const growOrder = walk ? houses.map((h, i) => i).sort((i, j) => houses[j].side - houses[i].side || Math.abs(houses[i].cx) - Math.abs(houses[j].cx)) : [];
  const growRank = new Map(growOrder.map((h, k) => [houses[h], houses[h].side > 0 ? k : k - houses.filter((x) => x.side > 0).length]));
  function applyGrow() {
    const s = growT * GROW_S;
    if (walk) {
      markings.opacity = THREE.MathUtils.smoothstep(s, 0.1, 0.9);
      for (const h of houses) {
        const start = (h.side > 0 ? WALK_GROW.near : WALK_GROW.far) + growRank.get(h) * WALK_GROW.stagger;
        // Rigid, so nothing flattens or z-fights; the ground plane hides
        // what is still below it.
        const k = enterEase((s - start) / WALK_GROW.rise);
        h.group.position.y = -(1 - k) * WALK_GROW.depth;
        h.group.visible = k > 0;
      }
      return;
    }
    groundGroup.scale.z = Math.max(0.001, expoOut(s / 1.1));
    if (layout === 'wall') {
      const flood = expoOut((s - 0.15) / 1.8);
      if (flooded) paint.mesh.material.uniforms.flood.value = flood;
      else paint.setAmount(flood);
      houses.forEach((h, i) => {
        h.body.root.scale.y = Math.max(0.001, spring((s - 0.45 - i * 0.12) / 1.1));
        h.yard.root.scale.y = Math.max(0.001, spring((s - 0.85 - i * 0.12) / 0.9));
      });
    } else {
      if (base) base.material.opacity = expoOut(s / 0.6);
      houses.forEach((h, i) => {
        // Hinged at the facade base, lying back towards -z, swinging up.
        h.body.root.rotation.x = -(1 - spring((s - 0.15 - i * 0.12) / 1.3)) * (PI / 2);
        h.yard.root.scale.y = Math.max(0.001, spring((s - 1.0 - i * 0.1) / 0.8));
      });
    }
  }

  // ---- update ------------------------------------------------------------
  function update(dt, t) {
    clock += dt;
    stepFade(dt);
    markings.update(dt);
    stepDoors(dt);
    // 1950s-60s: dusk falls towards the end of the era; lanterns glow.
    const st = current ? clock - current.t0 : 0;
    const duskGoal = era.dusk ? THREE.MathUtils.smoothstep(st, 6, 9) : 0;
    dusk += (duskGoal - dusk) * Math.min(1, dt * 2.5);
    for (const set of [current, ...leaving]) {
      if (!set) continue;
      for (const a of set.agents) {
        stepAgent(a, dt);
        if (a.state === 'gone' || !a.node.visible) continue;
        placeNode(a);
        const speed = a.speedNow || 0;
        // The vehicle first, so riders' feet find this frame's pedals.
        a.vehicle?.update?.(dt, t, speed);
        for (const p of a.people) p.update(dt, t, speed);
        a.extras?.forEach((x) => x.update?.(dt, t));
      }
      stepProps(set, dt, t, set !== current);
    }
    // Leaving sets retire once everyone is gone and their props are out.
    for (let i = leaving.length - 1; i >= 0; i--) {
      const s = leaving[i];
      const busy = s.agents.some((a) => a.state !== 'gone') || s.props.some((p) => p.node.visible);
      if (!busy) {
        leaving.splice(i, 1);
        retire(s);
      }
    }
    refreshLists();
  }

  // ---- picking -----------------------------------------------------------
  const inv = new THREE.Matrix4();
  function pick(raycaster) {
    const hits = raycaster.intersectObject(root, true);
    inv.copy(root.matrixWorld).invert();
    for (const h of hits) {
      if (!chainVisible(h.object)) continue;
      tmp.copy(h.point).applyMatrix4(inv);
      if (Math.abs(tmp.x) > clipX || tmp.z > L.zMax) continue;
      let o = h.object;
      let door = false;
      while (o && o !== root) {
        // Door leaves, gate leaves, or the hall seen through the doorway.
        if (o.userData.door || o.userData.fact === 'inside' || o.name === 'interior') door = true;
        if (door && o.userData.house !== undefined) return { kind: 'door', house: o.userData.house };
        if (!door && o.userData.fact) return { kind: 'fact', key: o.userData.fact };
        o = o.parent;
      }
      // A solid surface (a wall, the road) stops the ray.
      if (h.object.material && !h.object.material.transparent) return null;
    }
    return null;
  }
  function chainVisible(o) {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  }

  // ---- doors API ------------------------------------------------------------
  function openDoor(i) {
    const h = houses[i];
    if (!h) return Promise.resolve();
    h.doors.held = true;
    if (h.doors.value >= 1) return Promise.resolve();
    return new Promise((res) => h.doors.waiters.push(res));
  }
  function closeDoor(i) {
    const h = houses[i];
    if (h) h.doors.held = false;
  }
  // Where to stand to look in at a house's door (world frame): in the open
  // gateway, out of the pavement lanes, beside the gate axis that people use
  // and away from anyone sitting at the gate. People stop for the viewer.
  // back: where to step out to afterwards, on the pavement.
  function doorView(i) {
    const h = houses[i];
    const g = dx(h.cx);
    let off = -0.45;
    for (const a of current?.agents || []) if (a.role.gate && a.side === h.side && a.role.house === h.cx && a.role.at[0] < g) off = 0.45;
    const x = toWorldX(h.side, g + off);
    const z = toWorldZ(h.side, YARD_D + 0.2);
    const fx = toWorldX(h.side, g) - x;
    const fz = toWorldZ(h.side, -0.3) - z;
    return { x, z, yaw: Math.atan2(fx, -fz), pitch: -0.1, back: { x, z: toWorldZ(h.side, YARD_D + 0.45) } };
  }

  // ---- walk-mode collision ------------------------------------------------
  const bounds = { minX: -16.4, maxX: 16.4, minZ: YARD_D + 0.35, maxZ: walk ? F - YARD_D - 0.35 : FAR_KERB_Z };
  const colliders = [];
  function rebuildColliders() {
    colliders.length = 0;
    const row = 16.8;
    colliders.push({ minX: -row, maxX: row, minZ: -40, maxZ: YARD_D + 0.3 });
    if (walk) colliders.push({ minX: -row, maxX: row, minZ: F - YARD_D - 0.3, maxZ: F + 40 });
    if (!current) return;
    for (const pr of current.props) {
      if (!pr.solid) continue;
      const wx = toWorldX(pr.side, pr.x);
      const wz = toWorldZ(pr.side, pr.z);
      const [hx, hz] = pr.r.kind === 'park' ? [pr.solid[0], pr.solid[1]] : pr.solid;
      colliders.push({ minX: wx - hx, maxX: wx + hx, minZ: wz - hz, maxZ: wz + hz });
    }
  }
  const scratch = { x: 0, z: 0 };
  // Push a point (world x, z) of radius r out of colliders and people; slide along them.
  function collide(pos, r = 0.3) {
    pos.x = Math.max(bounds.minX, Math.min(bounds.maxX, pos.x));
    pos.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, pos.z));
    for (const c of colliders) pushOutBox(pos, c.minX - r, c.maxX + r, c.minZ - r, c.maxZ + r);
    for (const list of [peds, cars]) {
      for (const a of list) {
        if (!a.node.visible) continue;
        const ax = toWorldX(a.side, a.x);
        const az = toWorldZ(a.side, a.z);
        const h = a.heading + (a.side < 0 ? PI : 0);
        const s = Math.sin(h);
        const c = Math.cos(h);
        // Into the agent's frame: u across, w along its heading.
        const rx = pos.x - ax;
        const rz = pos.z - az;
        const u = rx * c - rz * s;
        const w = rx * s + rz * c;
        const o = scratch;
        o.x = u;
        o.z = w;
        if (!pushOutBox(o, -a.rw - r, a.rw + r, -a.rl - r, a.rl + r)) continue;
        pos.x = ax + o.x * c + o.z * s;
        pos.z = az - o.x * s + o.z * c;
      }
    }
    return pos;
  }
  function pushOutBox(p, x0, x1, z0, z1) {
    if (p.x <= x0 || p.x >= x1 || p.z <= z0 || p.z >= z1) return false;
    const l = p.x - x0;
    const rr = x1 - p.x;
    const b = p.z - z0;
    const f = z1 - p.z;
    const m = Math.min(l, rr, b, f);
    if (m === l) p.x = x0;
    else if (m === rr) p.x = x1;
    else if (m === b) p.z = z0;
    else p.z = z1;
    return true;
  }

  // ---- start -----------------------------------------------------------------
  applyLook(era0);
  for (const g of Object.values(groundMats)) g.color.copy(g.userData.next);
  current = takeSet(era0);
  startSet(current, 'placed');
  refreshLists();
  rebuildColliders();
  clipTree(root);

  const api = {
    root,
    get era() {
      return era;
    },
    // 0 = day, 1 = dusk (1950s-60s evening); the engine dims its lights with it.
    get dusk() {
      return dusk;
    },
    setEra(index, opts) {
      setEra(index, opts);
      rebuildColliders();
    },
    grow(t) {
      const next = clamp01(t);
      if (next < growT - 0.02) restartGrow();
      growT = next;
      applyGrow();
    },
    update,
    pick,
    openDoor,
    closeDoor,
    doorView,
    houses: houses.length,
    walkable: { ...bounds, colliders },
    collide,
    // Walk mode: where the viewer stands (world x, z), so people stop for them.
    setViewer(x, z) {
      viewer.on = true;
      viewer.x = x;
      viewer.z = z;
    },
    // Shows every hidden part of the live era for the length of fn(), so a
    // renderer can compile its materials up front: fn = () => renderer.compile(scene, camera).
    warm(fn) {
      const shown = [];
      current?.group.traverse((o) => {
        if (!o.visible) {
          o.visible = true;
          shown.push(o);
        }
      });
      try {
        fn();
      } finally {
        for (const o of shown) o.visible = false;
      }
    },
    clipPlanes,
    // Call after root.matrixWorld is current, right before rendering.
    syncClip() {
      for (let i = 0; i < localPlanes.length; i++) clipPlanes[i].copy(localPlanes[i]).applyMatrix4(root.matrixWorld);
    },
    // For checks: a snapshot of the movers.
    debugAgents() {
      return [current, ...leaving].filter(Boolean).flatMap((s) => s.agents.filter((a) => a.state === 'run' && a.node.visible).map((a) => ({ x: a.x, z: a.z, side: a.side, lane: a.leg?.t === 'lane' ? a.leg.lane : null, road: a.road, rl: a.rl, kind: a.role.kind, node: a.node, fact: a.people[0]?.root.userData.fact || a.role.fact })));
    },
    // For checks: the road paint of an era, as world xz boxes ({ kind, colour,
    // x0, x1, z0, z1 }), and the live era's props ({ kind, node }).
    debugMarkings(id) {
      return markings.plan(id);
    },
    debugProps() {
      return (current?.props || []).map((pr) => ({ kind: pr.r.kind, node: pr.node }));
    },
    // For checks: the gate openings (world x ranges) on each side of the road.
    gates: houses.map((h) => ({ side: h.side, x0: toWorldX(h.side, dx(h.cx)) - GATE_HW, x1: toWorldX(h.side, dx(h.cx)) + GATE_HW })),
    dispose() {
      for (const s of [current, ...leaving, ...cache.values()]) if (s) disposeSet(s);
      for (const h of houses) for (const part of h.parts) part.dispose();
      for (const f of fades) if (f.mesh) f.mesh.material = f.shared;
      for (const m of clipped) {
        m.clippingPlanes = null;
        m.needsUpdate = true;
      }
      for (const h of houses) for (const part of h.parts) part.root.traverse((o) => o.userData.fadeMat?.dispose());
      paint?.dispose();
      markings.dispose();
      Object.values(groundMats).forEach((m) => m.dispose());
      base?.geometry.dispose();
      base?.material.dispose();
      doorBoxGeo?.dispose();
      root.removeFromParent();
      if (globalThis.__street === api) globalThis.__street = null;
    },
  };
  // Dev aid: the latest street, for close-ups from the console (stripped from production builds).
  if (import.meta.env?.DEV) globalThis.__street = api;
  return api;
}

// The paint layer floods over the facade from the windows outward: an extra
// uniform in its shader reveals it by distance to the nearest window centre.
function patchFlood(paint) {
  const m = paint.mesh.material;
  const [pw, ph] = TARGET.pixels;
  // Window centres in uv (from the hand-measured openings in house.js).
  const wins = [[78, 300], [240, 330], [405, 300], [652, 300], [816, 330], [977, 300]].map(([x, y]) => `vec2(${(x / pw).toFixed(4)}, ${(1 - y / ph).toFixed(4)})`);
  const fn = `
uniform float flood;
float jcFlood(vec2 uv) {
  vec2 w[6] = vec2[6](${wins.join(', ')});
  float d = 10.0;
  for (int i = 0; i < 6; i++) d = min(d, length((uv - w[i]) * vec2(${(pw / ph).toFixed(3)}, 1.0)));
  float r = flood * 1.25;
  return 1.0 - smoothstep(r - 0.12, r, d);
}
`;
  const src = m.fragmentShader;
  const tail = 'min(d2.x, d2.y)) * amount);';
  if (!src.includes(tail) || !src.includes('void main() {')) return false; // the shader changed: fall back to a plain fade
  m.uniforms.flood = { value: 1 };
  m.fragmentShader = src.replace('void main() {', `${fn}void main() {`).replace(tail, 'min(d2.x, d2.y)) * amount * jcFlood(vUv));');
  m.needsUpdate = true;
  return true;
}
