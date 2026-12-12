// Inside a Peranakan family home of the early 1900s: one continuous ground
// floor from the street (z > 0) to the rear court (z = -22.5), 5.6 m wide.
// Layout follows the NUS Baba House floor plan and museum collections:
// entrance with pintu pagar, front hall (thia besar) with the deity altar,
// the air well hall with the ancestral altar, stair and tok panjang, then the
// kitchen (dapur). Not a model of any one Koon Seng Road house.
//
// The camera stands at eye height and glides along one smooth route between
// four stops, so it never passes through furniture (interior.check.mjs walks
// the route against the furniture footprints in OBSTACLES).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, toonUnique, flat, blobShadow, createRenderer, canvasTexture, disposeTree, easeInOut, clamp01, lerp } from './toon.js';
import { createPerson, PRESETS } from './people.js';
import { kit, steam, redLantern, birdcage, pottedPlant, charcoalStove, tingkat, kamcheng, blackwoodChair, altarTable, rattanBasket } from './props.js';
// Imported as tr: createInterior keeps its loop clock in a local `t`.
import { t as tr } from '../i18n/core.js';

const { box, cyl, ball, ring, lathe, rod } = kit;
const PI = Math.PI;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const HW = 2.8; // half width
const CEIL = 3.6;
const EYE = 1.55;
const PITCH = -0.1;
const Z_SCREEN = -7.5;
const Z_BACK = -17;
const Z_END = -22.5;
const WELL = { x0: -1.2, x1: 1.2, z0: -11.6, z1: -9.0, dip: 0.12 };
const STAIR = { x0: -2.8, x1: -1.9, zFoot: -14.6, n: 14, run: 0.26 };
const STAIR_TOP = STAIR.zFoot + STAIR.n * STAIR.run; // -10.96

// ---------------------------------------------------------------------------
// Data shown in the UI. Labels, titles, texts and the family captions are getters
// that read the current language (room.<id>, interior.<id>.title / .text and
// family.<id>.who in src/i18n/content/*.js). Sources stay untranslated.

export const ROOMS = [
  { id: 'entrance', get label() { return tr('room.entrance'); }, at: [0, 3.0], yaw: 0 },
  { id: 'hall', get label() { return tr('room.hall'); }, at: [0, -1.6], yaw: 0 },
  { id: 'airwell', get label() { return tr('room.airwell'); }, at: [1.6, -8.3], yaw: 0.55 },
  { id: 'kitchen', get label() { return tr('room.kitchen'); }, at: [0.5, -17.65], yaw: 0.2, pitch: -0.24 },
];

export const HOTSPOTS = [
  { id: 'pintu-pagar', room: 'entrance', get title() { return tr('interior.pintu-pagar.title'); }, get text() { return tr('interior.pintu-pagar.text'); }, source: 'Asian Civilisations Museum collection (roots.gov.sg)' },
  { id: 'blackwood', room: 'hall', get title() { return tr('interior.blackwood.title'); }, get text() { return tr('interior.blackwood.text'); }, source: 'Peranakan Museum collection (roots.gov.sg)' },
  { id: 'deity-altar', room: 'hall', get title() { return tr('interior.deity-altar.title'); }, get text() { return tr('interior.deity-altar.text'); }, source: 'Peranakan Museum collection (roots.gov.sg)' },
  { id: 'ancestral-altar', room: 'airwell', get title() { return tr('interior.ancestral-altar.title'); }, get text() { return tr('interior.ancestral-altar.text'); }, source: 'Asian Civilisations Museum collection (roots.gov.sg)' },
  { id: 'air-well', room: 'airwell', get title() { return tr('interior.air-well.title'); }, get text() { return tr('interior.air-well.text'); }, source: 'URA, Understanding the Shophouse; Baba Nyonya Heritage Museum' },
  { id: 'majolica', room: 'airwell', get title() { return tr('interior.majolica.title'); }, get text() { return tr('interior.majolica.text'); }, source: 'NUS Baba House tour brochure' },
  { id: 'tok-panjang', room: 'airwell', get title() { return tr('interior.tok-panjang.title'); }, get text() { return tr('interior.tok-panjang.text'); }, source: 'Peranakan Museum; Roots, Peranakan Cuisine in Singapore' },
  { id: 'kamcheng', room: 'airwell', get title() { return tr('interior.kamcheng.title'); }, get text() { return tr('interior.kamcheng.text'); }, source: 'Peranakan Museum collection (roots.gov.sg)' },
  { id: 'batu-lesong', room: 'kitchen', get title() { return tr('interior.batu-lesong.title'); }, get text() { return tr('interior.batu-lesong.text'); }, source: 'Peranakan Museum collection (roots.gov.sg)' },
  { id: 'charcoal-stove', room: 'kitchen', get title() { return tr('interior.charcoal-stove.title'); }, get text() { return tr('interior.charcoal-stove.text'); }, source: 'The Peranakan Association, "The Dapur"' },
  { id: 'beadwork', room: 'airwell', get title() { return tr('interior.beadwork.title'); }, get text() { return tr('interior.beadwork.text'); }, source: 'National Museum of Singapore collection; Roots, Nyonya Beadwork' },
  { id: 'tingkat', room: 'kitchen', get title() { return tr('interior.tingkat.title'); }, get text() { return tr('interior.tingkat.text'); }, source: 'Peranakan Museum collection (roots.gov.sg)' },
];
const HOT = Object.fromEntries(HOTSPOTS.map((h) => [h.id, h]));

// ---------------------------------------------------------------------------
// Layout shared by the builder and the route check. [x, z, yaw].

const P = {
  hallChairsL: [-2.0, -3.5, -5.0].map((z) => [-2.4, z, PI / 2]),
  hallChairsR: [-2.0, -3.5].map((z) => [2.4, z, -PI / 2]),
  hallTablesL: [-2.75, -4.25].map((z) => [-2.45, z]),
  hallTablesR: [-2.75].map((z) => [2.45, z]),
  deityAltar: [0, Z_SCREEN + 0.75],
  ancestralAltar: [0, Z_BACK + 0.75],
  tok: { x0: -0.45, x1: 0.45, z0: -14.8, z1: -12.2 },
  tokChairsL: [-12.6, -13.5, -14.4].map((z) => [-0.74, z, PI / 2]),
  tokChairsR: [-12.6, -13.5].map((z) => [0.74, z, -PI / 2]),
  stove: [-0.75, -19.6],
  // Family: where each one sits or stands and which way they face.
  baba: [2.4, -3.5, -PI / 2],
  girl: [-2.05, -10.1, PI / 2],
  nyonya: [-0.3, -15.1, 0], // at the head of the tok panjang, clear of the chairs
  boy: [-0.75, -20.25, 0],
  grandma: [1.0, -20.2, -0.35],
};

// What each stop must keep in frame, as [x, y, z, radius] spheres. `must`
// always fits (the fov widens or, on a portrait phone, the camera steps to
// `narrow`); `nice` ones join in order while they still fit without going
// fish-eye. The stop looks at the middle of whatever fits. `up` lets the
// view tilt further up than usual (the air well's sky).
export const FRAMES = {
  entrance: { must: [[0, 1.0, 0.06, 0.75]] },
  hall: { must: [[P.baba[0] - 0.25, 0.95, P.baba[1], 0.55], [P.hallTablesR[0][0], 0.85, P.hallTablesR[0][1], 0.3]], nice: [[0, 1.35, P.deityAltar[1], 0.7]] },
  airwell: { up: 1.0, must: [[P.girl[0] + 0.1, 0.75, P.girl[1] - 0.2, 0.55]], nice: [[0, 0.9, (WELL.z0 + WELL.z1) / 2, 0.5], [P.nyonya[0], 1.0, P.nyonya[1], 0.4]] },
  kitchen: { must: [[P.boy[0], 0.6, P.boy[1], 0.42], [P.grandma[0], 0.62, P.grandma[1] + 0.1, 0.48]], narrow: [0.15, -17.45] },
};

// Camera route (x, z). ROOMS stops sit on it at the indices in STOP_AT.
export const ROUTE = [
  [0, 3.0], [0, 0.4], [0, -1.6], [0.75, -4.4], [1.85, -6.5], [2.0, -7.5],
  [1.6, -8.3], [1.75, -10.0], [1.8, -12.0], [1.95, -14.6], [2.0, -17.0], [0.5, -17.65],
];
const STOP_AT = { entrance: 0, hall: 2, airwell: 6, kitchen: 11 };

// Footprints the camera must keep clear of: [x0, z0, x1, z1].
const foot = (x, z, rx, rz) => [x - rx, z - rz, x + rx, z + rz];
export const OBSTACLES = [
  ...P.hallChairsL.map(([x, z]) => foot(x, z, 0.3, 0.33)),
  ...P.hallChairsR.map(([x, z]) => foot(x, z, 0.3, 0.33)),
  ...P.hallTablesL.map(([x, z]) => foot(x, z, 0.26, 0.26)),
  ...P.hallTablesR.map(([x, z]) => foot(x, z, 0.26, 0.26)),
  foot(P.baba[0] - 0.35, P.baba[1], 0.35, 0.25), // the Baba's knees and paper
  [-1.1, Z_SCREEN, 1.1, Z_SCREEN + 1.55], // deity altar
  [-1.1, Z_BACK, 1.1, Z_BACK + 1.55], // ancestral altar
  [WELL.x0 - 0.05, WELL.z0 - 0.05, WELL.x1 + 0.05, WELL.z1 + 0.05], // air well kerb and plants
  [P.tok.x0 - 0.55, P.tok.z0, P.tok.x1 + 0.55, P.tok.z1], // tok panjang with its chairs
  foot(P.nyonya[0], P.nyonya[1], 0.3, 0.3),
  [STAIR.x0, STAIR.zFoot, STAIR.x1, STAIR_TOP],
  foot(P.girl[0] + 0.15, P.girl[1] - 0.2, 0.45, 0.55),
  foot(P.stove[0], P.stove[1] - 0.3, 0.45, 0.65), // stove and the boy
  foot(P.grandma[0], P.grandma[1] + 0.2, 0.45, 0.5),
];
// Walls with their doorways: [z, gaps as [x0, x1]].
export const WALLS = [
  [0, [[-0.7, 0.7]]],
  [Z_SCREEN, [[-2.6, -1.4], [1.4, 2.6]]],
  [Z_BACK, [[1.35, 2.6]]],
];

// ---------------------------------------------------------------------------
// Geometry helpers.

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const ONE = V(1, 1, 1);
function put(g, x, y, z, yaw = 0) {
  return g.applyMatrix4(_m.compose(V(x, y, z), _q.setFromEuler(_e.set(0, yaw, 0)), ONE));
}

// Collects geometries per material and merges them into one mesh each.
function builder() {
  const parts = new Map();
  return {
    add(mat, ...gs) {
      if (!parts.has(mat)) parts.set(mat, []);
      parts.get(mat).push(...gs);
    },
    // A local-space set [[mat, geo], ...] placed at x, z turned by yaw.
    place(list, x, z, yaw = 0, y = 0) {
      for (const [mat, g] of list) this.add(mat, put(g, x, y, z, yaw));
    },
    build(parent) {
      for (const [mat, gs] of parts) {
        const list = gs.map((g) => (g.index ? g.toNonIndexed() : g));
        const geo = mergeGeometries(list);
        new Set([...gs, ...list]).forEach((g) => g.dispose());
        parent.add(new THREE.Mesh(geo, typeof mat === 'string' ? toon(mat) : mat));
      }
      parts.clear();
    },
  };
}

// Horizontal plane with UVs in tiles of `tile` metres.
function floorGeo(x0, z0, x1, z1, y, tile) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
  g.rotateX(-PI / 2);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0)) / tile, (uv.getY(i) * (z1 - z0)) / tile);
  return g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
}

// Vertical plane facing +z (or turned by yaw), UVs in tiles.
function panelGeo(w, h, tile = 0) {
  const g = new THREE.PlaneGeometry(w, h);
  if (tile) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tile);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Procedural textures (built once, reused on every visit).

const TEX = new Map();
const tex = (k, draw, w, h, o) => {
  if (!TEX.has(k)) TEX.set(k, canvasTexture(draw, w, h, o));
  return TEX.get(k);
};
const circle = (ctx, x, y, r) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, PI * 2);
  ctx.fill();
};

// Encaustic floor tiles, two by two per texture.
const floorTex = (k, base, a, b, c) =>
  tex(`floor:${k}`, (ctx, w) => {
    const s = w / 2;
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        const x = i * s;
        const y = j * s;
        ctx.fillStyle = base;
        ctx.fillRect(x, y, s, s);
        ctx.fillStyle = a;
        for (const [cx, cy] of [[x, y], [x + s, y], [x, y + s], [x + s, y + s]]) circle(ctx, cx, cy, s * 0.27);
        ctx.fillStyle = b;
        for (let q = 0; q < 4; q++) {
          const an = (q * PI) / 2 + PI / 4;
          ctx.beginPath();
          ctx.ellipse(x + s / 2 + Math.cos(an) * s * 0.15, y + s / 2 + Math.sin(an) * s * 0.15, s * 0.14, s * 0.065, an, 0, PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = c;
        circle(ctx, x + s / 2, y + s / 2, s * 0.065);
        ctx.strokeStyle = 'rgba(60,40,30,0.3)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
      }
    }
  }, 256, 256, { repeat: [1, 1] });

// Plain square tiles (kitchen, yard).
const plainTex = (k, a, b) =>
  tex(`plain:${k}`, (ctx, w) => {
    const s = w / 2;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i === 0 || i === 3 ? a : b;
      ctx.fillRect((i % 2) * s, Math.floor(i / 2) * s, s, s);
    }
    ctx.strokeStyle = 'rgba(40,25,20,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * s, 0);
      ctx.lineTo(i * s, w);
      ctx.moveTo(0, i * s);
      ctx.lineTo(w, i * s);
      ctx.stroke();
    }
  }, 128, 128, { repeat: [1, 1] });

// Majolica tiles: four raised-relief designs in pastel glazes.
const majolicaTex = () =>
  tex('majolica', (ctx, w) => {
    const s = w / 2;
    const designs = [
      ['#F7F1E3', '#E0739A', '#5FA77F', '#3D7FB8'],
      ['#EAF4EE', '#F2C14E', '#4E9E6E', '#D9468F'],
      ['#F7F1E3', '#4E8FC9', '#6CB37F', '#E0739A'],
      ['#FBEFF3', '#E58A3A', '#4E9E6E', '#3D7FB8'],
    ];
    designs.forEach(([bg, flower, leaf, corner], i) => {
      const x = (i % 2) * s;
      const y = Math.floor(i / 2) * s;
      const cx = x + s / 2;
      const cy = y + s / 2;
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, s, s);
      ctx.fillStyle = corner;
      for (const [px, py] of [[x, y], [x + s, y], [x, y + s], [x + s, y + s]]) circle(ctx, px, py, s * 0.2);
      ctx.fillStyle = leaf;
      for (let q = 0; q < 4; q++) {
        const an = (q * PI) / 2;
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(an) * s * 0.25, cy + Math.sin(an) * s * 0.25, s * 0.12, s * 0.05, an, 0, PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = flower;
      for (let q = 0; q < 6; q++) {
        const an = (q * PI) / 3;
        circle(ctx, cx + Math.cos(an) * s * 0.1, cy + Math.sin(an) * s * 0.1, s * 0.085);
      }
      ctx.fillStyle = '#F2D27A';
      circle(ctx, cx, cy, s * 0.06);
      ctx.strokeStyle = corner;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 4, y + 4, s - 8, s - 8);
      ctx.strokeStyle = 'rgba(40,30,30,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
    });
  }, 256, 256, { repeat: [1, 1] });

// Blackwood top inlaid with mother-of-pearl: pale dots in a flower and border.
const inlayTex = () =>
  tex('inlay', (ctx, w) => {
    ctx.fillStyle = '#2E1F1B';
    ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#EDE6DA';
    for (let i = 0; i < 16; i++) {
      const t = (i + 0.5) / 16;
      for (const [x, y] of [[t * w, 8], [t * w, w - 8], [8, t * w], [w - 8, t * w]]) circle(ctx, x, y, 2.5);
    }
    for (let ringN = 1; ringN <= 3; ringN++) {
      const n = ringN * 6;
      for (let i = 0; i < n; i++) {
        const an = (i / n) * PI * 2;
        circle(ctx, w / 2 + Math.cos(an) * ringN * 12, w / 2 + Math.sin(an) * ringN * 12, ringN === 3 ? 3.5 : 2.5);
      }
    }
    circle(ctx, w / 2, w / 2, 5);
  }, 128, 128);

// Gilded openwork carving for the pintu pagar (transparent between the gold).
const carvingTex = () =>
  tex('carving', (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#D9A944';
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.lineWidth = 5;
    for (let i = -h; i < w + h; i += 22) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.moveTo(i + h, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
    }
    ctx.fillStyle = '#B8323A';
    circle(ctx, w / 2, h / 2, w * 0.24);
    ctx.fillStyle = '#E3B14A';
    circle(ctx, w / 2, h / 2, w * 0.19);
    ctx.fillStyle = '#2F6E5B';
    for (let q = 0; q < 5; q++) {
      const an = (q / 5) * PI * 2 - PI / 2;
      circle(ctx, w / 2 + Math.cos(an) * w * 0.1, h / 2 + Math.sin(an) * w * 0.1, w * 0.05);
    }
    ctx.fillStyle = '#F2D27A';
    circle(ctx, w / 2, h / 2, w * 0.05);
  }, 128, 160);

// Lower door panel: teak with a gilded flower.
const doorPanelTex = () =>
  tex('doorPanel', (ctx, w, h) => {
    ctx.fillStyle = '#6B3B22';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#D9A944';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#D9A944';
    for (let q = 0; q < 8; q++) {
      const an = (q / 8) * PI * 2;
      ctx.beginPath();
      ctx.ellipse(w / 2 + Math.cos(an) * 14, h / 2 + Math.sin(an) * 14, 10, 5, an, 0, PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#B8323A';
    circle(ctx, w / 2, h / 2, 7);
  }, 128, 96);

// Carved gilt fascia for the screen wall.
const fasciaTex = () =>
  tex('fascia', (ctx, w, h) => {
    ctx.fillStyle = '#5A2A1E';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#D9A944';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.lineWidth = 5;
    for (let x = 30; x < w; x += 60) {
      ctx.beginPath();
      ctx.arc(x, h / 2, h * 0.26, PI * 0.15, PI * 1.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 30, h / 2, h * 0.14, 0, PI * 2);
      ctx.stroke();
    }
  }, 512, 64, { repeat: [1, 1] });

// Daylight seen through the front and back doors: soft, over-bright washes
// of colour (the street's pastel fronts, or the court's greenery) instead of a
// literal picture, the way a sunny doorway looks from a dim house.
// bands: [centre x 0..1, half width 0..1, top y, bottom y, colour].
const daylightTex = (k, sky, ground, bands) =>
  tex(`daylight:${k}`, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, sky);
    g.addColorStop(0.6, '#FFFBF2');
    g.addColorStop(0.72, ground);
    g.addColorStop(1, ground);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (const [cx, hw, y0, y1, c] of bands) {
      const x0 = (cx - hw) * w;
      const x1 = (cx + hw) * w;
      const lg = ctx.createLinearGradient(x0, 0, x1, 0);
      lg.addColorStop(0, `${c}00`);
      lg.addColorStop(0.3, `${c}cc`);
      lg.addColorStop(0.7, `${c}cc`);
      lg.addColorStop(1, `${c}00`);
      ctx.fillStyle = lg;
      ctx.fillRect(x0, y0 * h, x1 - x0, (y1 - y0) * h);
    }
    // Soft vertical fade top and bottom of the bands, then the glare.
    const fade = ctx.createLinearGradient(0, 0, 0, h);
    fade.addColorStop(0, 'rgba(255,251,242,0.85)');
    fade.addColorStop(0.25, 'rgba(255,251,242,0)');
    fade.addColorStop(0.62, 'rgba(255,251,242,0)');
    fade.addColorStop(0.7, 'rgba(255,251,242,0.6)');
    fade.addColorStop(1, 'rgba(255,251,242,0.2)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
    const glare = ctx.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, w * 0.45);
    glare.addColorStop(0, 'rgba(255,255,250,0.5)');
    glare.addColorStop(1, 'rgba(255,255,250,0)');
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, w, h);
  }, 512, 256);

const streetTex = () =>
  daylightTex('street', '#CFE8F6', '#E6DFD2', [
    [0.12, 0.12, 0.2, 0.66, '#A8D5C2'],
    [0.32, 0.11, 0.18, 0.66, '#F2B8C6'],
    [0.52, 0.11, 0.2, 0.66, '#F6D98E'],
    [0.72, 0.11, 0.18, 0.66, '#BFD4F2'],
    [0.9, 0.11, 0.2, 0.66, '#C9E3B4'],
    [0.5, 0.5, 0.18, 0.23, '#E7A27C'],
  ]);

const courtTex = () =>
  daylightTex('court', '#CFE8F6', '#DCD5C6', [
    [0.5, 0.2, 0.15, 0.6, '#8CC48A'],
    [0.38, 0.1, 0.45, 0.66, '#E8B7C3'],
    [0.62, 0.1, 0.42, 0.66, '#BFD4F2'],
    [0.5, 0.5, 0.5, 0.7, '#E9E2D2'],
  ]);

// Old family portraits in warm sepia (photographs of the time had no colour).
const portraitTex = (k) =>
  tex(`portrait:${k}`, (ctx, w, h) => {
    ctx.fillStyle = '#E9D8B8';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h * 0.45, 10, w / 2, h * 0.45, w * 0.7);
    g.addColorStop(0, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(90,60,40,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#6E5440';
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.95, w * 0.36, h * 0.33, 0, PI, 0);
    ctx.fill();
    ctx.fillStyle = '#9C7E62';
    circle(ctx, w / 2, h * 0.42, w * 0.17);
    ctx.fillStyle = '#4A3628';
    if (k === 'f') {
      circle(ctx, w / 2, h * 0.27, w * 0.12);
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.34, w * 0.19, h * 0.08, 0, PI, 0);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.32, w * 0.18, h * 0.07, 0, PI, 0);
      ctx.fill();
    }
  }, 96, 128);

// Painted scroll of the household deity above the altar.
const scrollTex = () =>
  tex('scroll', (ctx, w, h) => {
    ctx.fillStyle = '#B8323A';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#E3B14A';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#F2D27A';
    circle(ctx, w / 2, h * 0.3, w * 0.2);
    ctx.fillStyle = '#F1C7A5';
    circle(ctx, w / 2, h * 0.3, w * 0.11);
    ctx.fillStyle = '#2F6E5B';
    ctx.beginPath();
    ctx.moveTo(w * 0.22, h * 0.85);
    ctx.quadraticCurveTo(w / 2, h * 0.3, w * 0.78, h * 0.85);
    ctx.fill();
    ctx.fillStyle = '#E3B14A';
    ctx.fillRect(w * 0.3, h * 0.6, w * 0.4, 6);
  }, 128, 256);

const graniteTex = () =>
  tex('granite', (ctx, w, h) => {
    ctx.fillStyle = '#9A9590';
    ctx.fillRect(0, 0, w, h);
    const rand = kit.rng(5);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#7E7974' : '#B8B3AC';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
  }, 64, 64, { repeat: [1, 1] });

const glowTex = () =>
  tex('glow', (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  }, 64, 64);

const shaftTex = () =>
  tex('shaft', (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0.05)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, 8, 64);

const markerTex = () =>
  tex('marker', (ctx, w) => {
    const c = w / 2;
    const g = ctx.createRadialGradient(c, c, c * 0.3, c, c, c);
    g.addColorStop(0, 'rgba(255,214,120,0.7)');
    g.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#FFFFFF';
    circle(ctx, c, c, c * 0.46);
    ctx.fillStyle = '#E1B24C';
    circle(ctx, c, c, c * 0.34);
    ctx.fillStyle = '#FFFFFF';
    circle(ctx, c, c, c * 0.12);
  }, 64, 64);

// ---------------------------------------------------------------------------
// Small pieces of furniture, as local [[material, geometry], ...] sets.

const DW = '#3A2420'; // dark timber
const BW = '#2E1F1B'; // blackwood
const TEAK = '#7A4A2A';

function teaTable() {
  const m = toon('#ffffff', { map: inlayTex() });
  const out = [[m, box(0.5, 0.035, 0.5, { at: [0, 0.76, 0], r: 0.008 })]];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) out.push([BW, box(0.04, 0.74, 0.04, { at: [x * 0.21, 0.37, z * 0.21], r: 0.008 })]);
  out.push([BW, box(0.46, 0.06, 0.46, { at: [0, 0.71, 0], r: 0.01 })], [BW, box(0.44, 0.02, 0.44, { at: [0, 0.12, 0], r: 0.006 })]);
  return out;
}

function diningChair() {
  const out = [[DW, box(0.44, 0.04, 0.42, { at: [0, 0.46, 0], r: 0.01 })]];
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) out.push([DW, box(0.035, 0.44, 0.035, { at: [x * 0.19, 0.22, z * 0.18], r: 0.008 })]);
  for (const s of [-1, 1]) out.push([DW, box(0.035, 0.5, 0.035, { at: [s * 0.19, 0.72, -0.18], r: 0.008 })]);
  out.push([DW, box(0.42, 0.06, 0.03, { at: [0, 0.95, -0.18], r: 0.01 })], ['#C99A5B', box(0.2, 0.32, 0.02, { at: [0, 0.72, -0.185], r: 0.006 })]);
  return out;
}

function stool(h, r = 0.15) {
  const out = [[TEAK, cyl(r, r, 0.04, { at: [0, h - 0.02, 0], seg: 12 })]];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    out.push(['#5A3420', cyl(0.014, 0.018, h - 0.04, { at: [Math.cos(a) * r * 0.7, (h - 0.04) / 2, Math.sin(a) * r * 0.7], seg: 5 })]);
  }
  return out;
}

// Nyonyaware bowl: pink glaze, a teal band, and the dish inside.
function bowl(x, z, r, food, y = 0.76) {
  return [
    ['#F2A7C3', lathe([[r * 0.5, 0], [r * 0.85, r * 0.15], [r, r * 0.55], [r * 0.96, r * 0.6]], { seg: 12, at: [x, y, z] })],
    ['#3FA3A0', ring(r * 0.98, 0.006, { rot: [PI / 2, 0, 0], at: [x, y + r * 0.58, z], rs: 3, ts: 14 })],
    [food, ball(r * 0.86, { ws: 10, hs: 4, scale: [1, 0.28, 1], at: [x, y + r * 0.45, z] })],
  ];
}

function frame(w, h, map) {
  return [
    [DW, box(w + 0.08, h + 0.08, 0.04, { r: 0.012 })],
    [toon('#ffffff', { map }), put(new THREE.PlaneGeometry(w, h), 0, 0, 0.021)],
  ];
}

// ---------------------------------------------------------------------------
// Scene.

function buildHouse(scene, B, add) {
  const cream = '#F1E3C6';
  const dado = '#7FAE9C';
  const ceiling = '#6B4429';
  const joist = '#4E2F1C';
  const facade = '#A8D5C2';

  // Floors.
  const hallFloor = toon('#ffffff', { map: floorTex('hall', '#EFE3CC', '#B5583A', '#2E7D74', '#E1B24C') });
  const wellFloor = toon('#ffffff', { map: floorTex('well', '#F2E8D6', '#3D6F9E', '#B5583A', '#E1B24C') });
  B.add(hallFloor, floorGeo(-HW, Z_SCREEN, HW, 0, 0, 0.6), floorGeo(-HW, 0, HW, 2.2, 0, 0.6));
  B.add(wellFloor, floorGeo(-HW, WELL.z1, HW, Z_SCREEN, 0, 0.5), floorGeo(-HW, Z_BACK, HW, WELL.z0, 0, 0.5), floorGeo(-HW, WELL.z0, WELL.x0, WELL.z1, 0, 0.5), floorGeo(WELL.x1, WELL.z0, HW, WELL.z1, 0, 0.5));
  B.add(toon('#ffffff', { map: graniteTex() }), floorGeo(WELL.x0, WELL.z0, WELL.x1, WELL.z1, -WELL.dip, 0.6));
  B.add(toon('#ffffff', { map: plainTex('kitchen', '#B9694A', '#A65A3E') }), floorGeo(-HW, Z_END, HW, Z_BACK, 0, 0.5));
  B.add(toon('#ffffff', { map: plainTex('yard', '#D9D2C4', '#CFC7B8') }), floorGeo(-HW - 1, 2.2, HW + 1, 6, -0.05, 0.8));
  // Air well kerb.
  const kw = WELL.x1 - WELL.x0;
  const kd = WELL.z1 - WELL.z0;
  const kz = (WELL.z0 + WELL.z1) / 2;
  B.add('#8C8780', box(kw + 0.1, WELL.dip, 0.05, { at: [0, -WELL.dip / 2, WELL.z1], r: 0.01 }), box(kw + 0.1, WELL.dip, 0.05, { at: [0, -WELL.dip / 2, WELL.z0], r: 0.01 }), box(0.05, WELL.dip, kd, { at: [WELL.x0, -WELL.dip / 2, kz], r: 0.01 }), box(0.05, WELL.dip, kd, { at: [WELL.x1, -WELL.dip / 2, kz], r: 0.01 }));

  // Side (party) walls, porch to rear court, with a painted dado.
  for (const s of [-1, 1]) {
    const x = s * (HW + 0.1);
    B.add(cream, box(0.2, CEIL, -Z_END, { at: [x, CEIL / 2, Z_END / 2], r: 0.02 }));
    B.add(dado, box(0.02, 1.0, -Z_BACK - 0.1, { at: [s * (HW - 0.005), 0.5, Z_BACK / 2], r: 0.005 }));
    B.add('#B8323A', box(0.025, 0.04, -Z_BACK - 0.1, { at: [s * (HW - 0.008), 1.0, Z_BACK / 2], r: 0.008 }));
    B.add(facade, box(0.2, CEIL, 2.2, { at: [x, CEIL / 2, 1.1], r: 0.02 }));
    B.add('#F7F1E3', box(0.3, CEIL, 0.3, { at: [s * (HW - 0.05), CEIL / 2, 2.15], r: 0.04 }));
  }

  // Wall across the house at z with doorways (gaps); thickness d.
  const crossWall = (z, gaps, { d = 0.2, h = CEIL, door = 2.6, mat = cream } = {}) => {
    const edges = [-HW];
    for (const [a, b] of gaps) edges.push(a, b);
    edges.push(HW);
    for (let i = 0; i < edges.length; i += 2) {
      const [a, b] = [edges[i], edges[i + 1]];
      if (b - a > 0.01) B.add(mat, box(b - a, h, d, { at: [(a + b) / 2, h / 2, z], r: 0.015 }));
    }
    for (const [a, b] of gaps) {
      B.add(mat, box(b - a, h - door, d, { at: [(a + b) / 2, door + (h - door) / 2, z], r: 0.015 }));
      B.add(TEAK, box(0.07, door, d + 0.04, { at: [a + 0.035, door / 2, z], r: 0.012 }), box(0.07, door, d + 0.04, { at: [b - 0.035, door / 2, z], r: 0.012 }), box(b - a, 0.08, d + 0.04, { at: [(a + b) / 2, door, z], r: 0.012 }));
    }
  };

  // Front wall: door and two barred windows; painted outside, tiled dado.
  {
    const z = -0.12;
    const segs = [[-HW, -2.45], [-1.35, -0.7], [0.7, 1.35], [2.45, HW]];
    for (const [a, b] of segs) {
      B.add(cream, box(b - a, CEIL, 0.2, { at: [(a + b) / 2, CEIL / 2, z - 0.02], r: 0.015 }));
      B.add(facade, box(b - a, CEIL, 0.03, { at: [(a + b) / 2, CEIL / 2, 0.0], r: 0.008 }));
    }
    for (const s of [-1, 1]) {
      const cx = s * 1.9;
      B.add(cream, box(1.1, 0.9, 0.2, { at: [cx, 0.45, z - 0.02], r: 0.015 }), box(1.1, 1.1, 0.2, { at: [cx, 2.5 + 0.55, z - 0.02], r: 0.015 }));
      B.add(facade, box(1.1, 0.9, 0.03, { at: [cx, 0.45, 0], r: 0.008 }), box(1.1, 1.1, 0.03, { at: [cx, 3.05, 0], r: 0.008 }));
      B.add(TEAK, box(1.18, 0.07, 0.26, { at: [cx, 0.9, z], r: 0.012 }), box(1.18, 0.07, 0.26, { at: [cx, 2.5, z], r: 0.012 }));
      for (let i = 0; i < 6; i++) B.add('#3D4447', cyl(0.012, 0.012, 1.6, { at: [cx - 0.45 + i * 0.18, 1.7, z], seg: 5 }));
      // Tiles on the outside below the windows and beside the door.
      B.add(toon('#ffffff', { map: majolicaTex() }), put(panelGeo(1.0, 0.75, 0.3), cx, 0.45, 0.02), put(panelGeo(0.5, 0.75, 0.3), s * 1.03, 0.45, 0.02));
    }
    B.add(cream, box(1.4, CEIL - 2.7, 0.2, { at: [0, 2.7 + (CEIL - 2.7) / 2, z - 0.02], r: 0.015 }));
    B.add(facade, box(1.4, CEIL - 2.7, 0.03, { at: [0, 2.7 + (CEIL - 2.7) / 2, 0], r: 0.008 }));
    B.add(DW, box(0.1, 2.7, 0.28, { at: [-0.75, 1.35, z], r: 0.015 }), box(0.1, 2.7, 0.28, { at: [0.75, 1.35, z], r: 0.015 }), box(1.6, 0.12, 0.28, { at: [0, 2.72, z], r: 0.015 }));
    B.add('#8C8780', box(1.4, 0.06, 0.3, { at: [0, 0.03, z], r: 0.01 }));
    B.add(toon('#ffffff', { map: fasciaTex() }), put(panelGeo(1.5, 0.3), 0, 2.98, 0.025));
  }

  // Screen wall behind the deity altar: dark timber, carved gilt fascia.
  crossWall(Z_SCREEN, WALLS[1][1], { mat: '#4A2C1E', door: 2.4 });
  B.add(toon('#ffffff', { map: fasciaTex() }), put(panelGeo(5.6, 0.35), 0, 2.85, Z_SCREEN + 0.105));
  B.add(toon('#ffffff', { map: scrollTex() }), put(panelGeo(0.7, 1.1), 0, 2.05, Z_SCREEN + 0.11));
  B.add('#D9A944', box(0.8, 0.05, 0.05, { at: [0, 2.62, Z_SCREEN + 0.13], r: 0.015 }), box(0.8, 0.05, 0.05, { at: [0, 1.48, Z_SCREEN + 0.13], r: 0.015 }));

  // Wall between the air well hall and the kitchen.
  crossWall(Z_BACK, WALLS[2][1]);
  // Kitchen back wall with the door to the rear court and a window.
  crossWall(Z_END, [[-0.55, 0.55]], { door: 2.3 });
  add(new THREE.Mesh(put(new THREE.PlaneGeometry(6, 4), 0, 1.8, Z_END - 1.2), flat('#ffffff', { map: courtTex() })), { noPick: true });

  // Bright daylight beyond the five-foot way (no literal street picture).
  add(new THREE.Mesh(put(new THREE.PlaneGeometry(16, 8), 0, 2.6, 6.4, PI), flat('#ffffff', { map: streetTex(), side: THREE.DoubleSide })), { noPick: true });

  // Ceilings: timber boards and joists, open over the air well and the stair.
  const ceil = (x0, z0, x1, z1) => {
    B.add(ceiling, box(x1 - x0, 0.06, z1 - z0, { at: [(x0 + x1) / 2, CEIL + 0.03, (z0 + z1) / 2], r: 0.01 }));
    for (let z = z1 - 0.4; z > z0 + 0.1; z -= 0.8) B.add(joist, box(x1 - x0, 0.14, 0.1, { at: [(x0 + x1) / 2, CEIL - 0.07, z], r: 0.015 }));
  };
  ceil(-HW, WELL.z1, HW, 2.2);
  ceil(-HW, Z_END, HW, WELL.z0 - 1.4); // back part, stair opening above x0..x1 handled below
  B.add(ceiling, box(HW - STAIR.x1, 0.06, 1.4, { at: [(STAIR.x1 + HW) / 2, CEIL + 0.03, WELL.z0 - 0.7], r: 0.01 }));
  ceil(WELL.x1, WELL.z0, HW, WELL.z1);
  ceil(STAIR.x1, WELL.z0, WELL.x0, WELL.z1);
  ceil(-HW, STAIR_TOP, STAIR.x1, WELL.z1);

  // The air well shaft up to the roof, and the sky.
  const sh = 4.0;
  const shY = CEIL + 0.06 + sh / 2; // sits on the ceiling boards (no coplanar faces)
  B.add('#EFE0C2', box(kw, sh, 0.15, { at: [0, shY, WELL.z1 + 0.075], r: 0.02 }), box(kw, sh, 0.15, { at: [0, shY, WELL.z0 - 0.075], r: 0.02 }), box(0.15, sh, kd, { at: [WELL.x0 - 0.075, shY, kz], r: 0.02 }), box(0.15, sh, kd, { at: [WELL.x1 + 0.075, shY, kz], r: 0.02 }));
  for (const s of [-1, 1]) B.add('#3E7F6A', box(0.04, 1.3, 0.7, { at: [s * (WELL.x1 - 0.005), CEIL + 1.6, kz], r: 0.01 }));
  B.add('#C4673E', box(kw + 0.6, 0.08, 0.5, { at: [0, CEIL + sh, WELL.z1 + 0.2], r: 0.02 }), box(kw + 0.6, 0.08, 0.5, { at: [0, CEIL + sh, WELL.z0 - 0.2], r: 0.02 }));
  const sky = new THREE.Mesh(put(new THREE.PlaneGeometry(kw + 0.4, kd + 0.4).rotateX(PI / 2), 0, CEIL + sh + 0.2, kz), flat('#D6EEFF'));
  sky.userData.pick = { type: 'sky' };
  add(sky);
}

function buildStair(B) {
  const rise = CEIL / STAIR.n;
  const cx = (STAIR.x0 + STAIR.x1) / 2;
  const w = STAIR.x1 - STAIR.x0;
  const tile = toon('#ffffff', { map: majolicaTex() });
  for (let i = 0; i < STAIR.n; i++) {
    const top = (i + 1) * rise;
    const z = STAIR.zFoot + (i + 0.5) * STAIR.run;
    B.add(TEAK, box(w, 0.05, STAIR.run + 0.03, { at: [cx, top - 0.025, z], r: 0.01 }));
    B.add('#5A3420', box(w - 0.04, top - 0.05, STAIR.run, { at: [cx, (top - 0.05) / 2, z], r: 0.01 }));
    // Tiled risers on the first steps.
    if (i < 3) B.add(tile, put(panelGeo(w - 0.06, rise - 0.05, 0.3), cx, i * rise + rise / 2 - 0.02, z - STAIR.run / 2 - 0.006, PI));
  }
  // Handrail and balusters on the open side.
  const y0 = 0.9;
  B.add(TEAK, rod([STAIR.x1, y0, STAIR.zFoot], [STAIR.x1, y0 + CEIL, STAIR_TOP], 0.03, { seg: 6 }));
  for (let i = 0; i <= STAIR.n; i += 2) {
    const z = STAIR.zFoot + i * STAIR.run;
    B.add('#5A3420', rod([STAIR.x1, i * rise, z], [STAIR.x1, i * rise + y0, z], 0.015, { seg: 5 }));
  }
  B.add(DW, box(0.12, 1.2, 0.12, { at: [STAIR.x1, 0.6, STAIR.zFoot - 0.06], r: 0.02 }), ball(0.08, { at: [STAIR.x1, 1.25, STAIR.zFoot - 0.06] }));
  // Majolica dado on the wall at the foot of the stair.
  B.add(tile, put(panelGeo(2.2, 1.2, 0.3), -HW + 0.012, 0.65, -15.75, PI / 2));
  B.add('#3FA3A0', box(0.02, 0.05, 2.2, { at: [-HW + 0.012, 1.27, -15.75], r: 0.006 }));
}

export const FAMILY = [
  { id: 'baba', hotspot: 'blackwood', get who() { return tr('family.baba.who'); }, spec: { ...PRESETS.baba1930s, headwear: undefined }, action: 'read', opts: { seat: 0.48 } },
  { id: 'girl', hotspot: 'beadwork', get who() { return tr('family.girl.who'); }, spec: { name: 'Nyonya girl', height: 1.3, build: 'f', skin: '#F1C7A5', hair: 'pigtails', outfit: 'kebaya', colours: { top: '#FBE9EF', bottom: '#2F6E5B', accent: '#E58FA8', pattern: '#F2C14E' } }, action: 'sit' },
  { id: 'nyonya', hotspot: 'tok-panjang', get who() { return tr('family.nyonya.who'); }, spec: { ...PRESETS.nyonya1930s, props: [] }, action: 'stir' },
  { id: 'boy', hotspot: 'charcoal-stove', get who() { return tr('family.boy.who'); }, spec: { ...PRESETS.kid1960s, name: 'Boy', colours: { top: '#F4F1EA', bottom: '#3E5C8C', accent: '#F4F1EA' } }, action: 'fan' },
  { id: 'grandma', hotspot: 'batu-lesong', get who() { return tr('family.grandma.who'); }, spec: PRESETS.nyonyaElder1930s, action: 'pound', opts: { strike: 0.17 } },
];

// Furniture the family sits at, works at or reaches over, as world boxes
// { name, box: [x0, y0, z0, x1, y1, z1], seat } or upright cylinders
// { name, cyl: [x, z, r, y0, y1], seat } (seat: whose seat it is, so their
// pelvis and thighs may rest on it), and the batu lesong's bowl, for
// interior.check.mjs. heights: { id: height in m } of the sitters.
export function familyFurniture(heights) {
  const out = [];
  const place = (name, [x, z, yaw = 0], parts, seat) => {
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    for (const [x0, y0, z0, x1, y1, z1] of parts) {
      const xs = [];
      const zs = [];
      for (const lx of [x0, x1]) {
        for (const lz of [z0, z1]) {
          xs.push(x + c * lx + sn * lz);
          zs.push(z - sn * lx + c * lz);
        }
      }
      out.push({ name, box: [Math.min(...xs), y0, Math.min(...zs), Math.max(...xs), y1, Math.max(...zs)], seat });
    }
  };
  // The Baba's blackwood chair (props.js blackwoodChair): seat, arms, arm posts, back.
  place('chair', P.baba, [[-0.3, 0.425, -0.24, 0.3, 0.484, 0.24]], 'baba');
  place('chair arms', P.baba, [-1, 1].flatMap((s) => [[s * 0.27 - 0.018, 0.672, -0.23, s * 0.27 + 0.018, 0.708, 0.21], [s * 0.27 - 0.018, 0.46, 0.182, s * 0.27 + 0.018, 0.68, 0.218]]));
  place('chair back', P.baba, [[-0.33, 0.47, -0.235, 0.33, 1.085, -0.185]]);
  for (const t of P.hallTablesR) place('tea table', t, [[-0.25, 0.0, -0.25, 0.25, 0.78, 0.25]]);
  const seatH = (id, k) => (heights[id] * k) / 1.65;
  const cylAt = (name, x, z, r, y1, seat, y0 = 0) => out.push({ name, cyl: [x, z, r, y0, y1], seat });
  cylAt('stool', P.girl[0], P.girl[1], 0.16, seatH('girl', 0.45), 'girl');
  const [yx, yz] = [P.girl[0] + Math.cos(P.girl[2]) * 0.42 + Math.sin(P.girl[2]) * 0.05, P.girl[1] - Math.sin(P.girl[2]) * 0.42 + Math.cos(P.girl[2]) * 0.05];
  place('bead table', [yx, yz], [[-0.2, 0, -0.2, 0.2, 0.54, 0.2]]);
  cylAt('stool', P.boy[0], P.boy[1] - 0.03, 0.12, seatH('boy', 0.3), 'boy');
  // The stove (props.js charcoalStove, about 0.22 across the body) and its pot.
  cylAt('stove', P.stove[0], P.stove[1], 0.22, 0.31);
  cylAt('pot', P.stove[0], P.stove[1], 0.17, 0.52, undefined, 0.29);
  cylAt('stool', P.grandma[0] - Math.sin(P.grandma[2]) * 0.03, P.grandma[1] - Math.cos(P.grandma[2]) * 0.03, 0.15, seatH('grandma', 0.3), 'grandma');
  place('tok panjang', [0, 0], [[P.tok.x0, 0.71, P.tok.z0, P.tok.x1, 0.766, P.tok.z1]]);
  const [mx, mz] = lesongAt();
  // The lesong's outside, for limbs (the pestle is checked against its mouth).
  out.push({ name: 'lesong', cyl: [mx, mz, 0.152, 0, 0.205], noProp: true });
  return { boxes: out, lesong: { x: mx, z: mz, mouth: 0.126, rim: 0.205, floor: 0.14 } };
}
// The batu lesong, LESONG m in front of the grandmother.
const LESONG = 0.5;
function lesongAt() {
  return [P.grandma[0] + Math.sin(P.grandma[2]) * LESONG, P.grandma[1] + Math.cos(P.grandma[2]) * LESONG];
}

// The family at home, posed and animated (also built headless by
// interior.check.mjs, which samples their feet and props against the
// furniture). update(dt, t) runs their poses and the touches added after them.
export function createFamily() {
  const ups = [];
  const people = {};
  FAMILY.forEach((f, i) => {
    const p = createPerson(f.spec, { seed: 40 + i });
    const [x, z, yaw] = P[f.id];
    p.root.position.set(x, 0, z);
    p.root.rotation.y = yaw;
    p.setAction(f.action, f.opts || {});
    people[f.id] = { ...f, p };
  });
  // The girl's beadwork: a small frame on her lap, the needle hand pulling
  // thread up and back down, head bowed over the work.
  {
    const g = people.girl.p;
    g.update(0, 0, 0);
    g.root.updateMatrixWorld(true);
    const handL = g.root.getObjectByName('handL');
    const handR = g.root.getObjectByName('handR');
    const neck = g.root.getObjectByName('neck');
    const foreR = handR.parent;
    const mid = handL.getWorldPosition(V()).add(handR.getWorldPosition(V())).multiplyScalar(0.5);
    const local = g.root.worldToLocal(mid.clone());
    const work = new THREE.Group();
    work.position.set(local.x, local.y - 0.03, local.z + 0.03);
    work.rotation.x = -0.35;
    const WB = builder();
    // Narrow side across, so it fits between her hands.
    WB.add('#D9A944', box(0.12, 0.015, 0.2, { r: 0.006 }));
    WB.add('#F7F4EA', box(0.09, 0.017, 0.16, { r: 0.004 }));
    const beads = ['#E25C7A', '#3B6FB6', '#F2C14E', '#2E8C7E'];
    for (let i = 0; i < 12; i++) WB.add(beads[i % 4], ball(0.008, { at: [-0.015 + Math.floor(i / 6) * 0.03, 0.012, -0.06 + (i % 6) * 0.024], ws: 5, hs: 3 }));
    WB.build(work);
    g.root.add(work);
    const thread = new THREE.Mesh(cyl(0.0025, 0.0025, 1, { seg: 3 }).translate(0, 0.5, 0), toon('#E25C7A', { outline: false }));
    thread.raycast = () => {};
    g.root.add(thread);
    const a = V();
    const b = V();
    const d = V();
    const up = V(0, 1, 0);
    ups.push((dt, t) => {
      // Pull up quickly, lower slowly, pause: about one stitch every 2.4 s.
      const u = (t % 2.4) / 2.4;
      const k = u < 0.25 ? Math.sin((u / 0.25) * PI * 0.5) : u < 0.75 ? Math.cos(((u - 0.25) / 0.5) * PI * 0.5) : 0;
      foreR.rotation.x -= 0.55 * k;
      neck.rotation.x += 0.45;
      g.root.updateMatrixWorld(true);
      g.root.worldToLocal(handR.getWorldPosition(a));
      b.set(work.position.x, work.position.y + 0.02, work.position.z + 0.02);
      d.subVectors(a, b);
      thread.position.copy(b);
      thread.scale.set(1, Math.max(0.01, d.length()), 1);
      thread.quaternion.setFromUnitVectors(up, d.normalize());
    });
  }
  // Grandmother: tuck her feet back under the stool so her shins and hem
  // clear the batu lesong. A two-bone fit in the hips' side plane, applied
  // after her pose every frame; the sarong follows the new thigh and knee.
  {
    const g = people.grandma.p;
    g.update(0, 0, 0);
    g.root.updateMatrixWorld(true);
    const hips = g.root.getObjectByName('hips');
    const skirt = g.root.getObjectByName('skirt');
    const skirtLow = g.root.getObjectByName('skirtLow');
    const legs = ['thighL', 'thighR'].map((n) => {
      const thigh = g.root.getObjectByName(n);
      const shin = thigh.getObjectByName('shin');
      const foot = shin.getObjectByName('foot');
      return { thigh, shin, foot, L1: shin.position.length(), L2: foot.position.length() };
    });
    const smooth = (x) => {
      const k = clamp01(x);
      return k * k * (3 - 2 * k);
    };
    const pestle = g.root.getObjectByName('pestle');
    // A slimmer lower hem so the lap clears the mortar's back rim.
    skirtLow?.scale.set(0.8, 1, 0.8);
    const T = V();
    ups.push(() => {
      if (pestle) pestle.rotation.x = -0.25;
      g.root.updateMatrixWorld(true);
      let A2 = 0;
      let K2 = 0;
      for (const l of legs) {
        const { thigh, shin, foot, L1, L2 } = l;
        const footNow = foot.getWorldPosition(V());
        T.set(g.root.worldToLocal(footNow).x, 0.065, 0.13);
        hips.worldToLocal(g.root.localToWorld(T));
        const ty = T.y - thigh.position.y;
        const tz = T.z - thigh.position.z;
        const D = Math.min(L1 + L2 - 0.005, Math.hypot(ty, tz));
        const aT = Math.atan2(-tz, -ty);
        const A = aT - Math.acos(Math.min(1, (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D)));
        const K = PI - Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2))));
        foot.rotation.x += thigh.rotation.x + shin.rotation.x - A - K;
        thigh.rotation.x = A;
        shin.rotation.x = K;
        A2 += A / 2;
        K2 += K / 2;
      }
      if (skirt) skirt.rotation.x = A2;
      if (skirtLow) skirtLow.rotation.x = K2 * smooth((K2 - 0.25) / 0.7);
    });
  }

  // The young Nyonya serves for a while, then turns to chat, and back.
  {
    const n = people.nyonya.p;
    let next = 7;
    ups.push((dt, t) => {
      if (t < next) return;
      const serving = n.action === 'stir';
      n.setAction(serving ? 'talk' : 'stir');
      next = t + (serving ? 3.2 : 7.5);
    });
  }
  return {
    people,
    update(dt, t) {
      for (const f of Object.values(people)) f.p.update(dt, t, 0);
      for (const u of ups) u(dt, t);
    },
    dispose() {
      for (const f of Object.values(people)) f.p.dispose();
    },
  };
}

export async function createInterior({ canvas, container, onSelect = () => {}, onRoom = () => {}, autoEnter = true }) {
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const { renderer, effect } = createRenderer(canvas, { thickness: 0.0028 });
  renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1C1411');
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 60);
  camera.rotation.order = 'YXZ';

  const updaters = [];
  const billboards = [];
  const disposers = [];
  const add = (obj, { noPick = false } = {}) => {
    if (noPick) obj.raycast = () => {};
    scene.add(obj);
    return obj;
  };
  const prop = (p, x, z, yaw = 0, y = 0) => {
    p.root.position.set(x, y, z);
    p.root.rotation.y = yaw;
    scene.add(p.root);
    if (p.update) updaters.push(p.update);
    disposers.push(() => p.dispose());
    return p.root;
  };
  const glow = (size, color, x, y, z, opacity = 1) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), flat(color, { map: glowTex(), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(x, y, z);
    m.raycast = () => {};
    billboards.push(m);
    return add(m);
  };

  // Lights: warm room light, daylight from the door, the air well and the back.
  scene.add(new THREE.HemisphereLight('#FFE7C4', '#6E4A30', 1.7));
  const sun = new THREE.DirectionalLight('#FFE6BE', 1.5);
  sun.position.set(-3, 9, 12);
  scene.add(sun);
  const wellLight = new THREE.PointLight('#F2F8FF', 9, 9, 1.6);
  wellLight.position.set(0, 3.2, (WELL.z0 + WELL.z1) / 2);
  const lampLight = new THREE.PointLight('#FFB45A', 3, 5, 1.8);
  lampLight.position.set(0, 2.1, -6.3);
  const backLight = new THREE.PointLight('#FFEFD2', 3, 7, 1.6);
  backLight.position.set(0.3, 2.6, Z_END + 1.8);
  const doorLight = new THREE.PointLight('#FFF1D8', 5, 7, 1.6);
  doorLight.position.set(0, 2.2, -0.8);
  scene.add(wellLight, lampLight, backLight, doorLight);

  const B = builder();
  buildHouse(scene, B, add);
  buildStair(B);

  // --- Entrance: pintu pagar (half doors, swing out) and open main doors.
  const pintu = [];
  {
    const carve = toonUnique('#ffffff', { map: carvingTex(), side: THREE.DoubleSide, outline: false });
    carve.alphaTest = 0.5;
    const panel = toon('#ffffff', { map: doorPanelTex() });
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 0.7, 0, 0.06);
      const leaf = new THREE.Group();
      leaf.scale.x = -s; // leaf runs from the hinge towards the middle
      const LB = builder();
      const w = 0.69;
      LB.add('#5A3420', box(0.06, 1.3, 0.05, { at: [0.03, 0.9, 0], r: 0.012 }), box(0.06, 1.3, 0.05, { at: [w - 0.03, 0.9, 0], r: 0.012 }), box(w, 0.07, 0.05, { at: [w / 2, 1.52, 0], r: 0.012 }), box(w, 0.06, 0.05, { at: [w / 2, 0.83, 0], r: 0.012 }), box(w, 0.07, 0.05, { at: [w / 2, 0.28, 0], r: 0.012 }));
      LB.add('#D9A944', ball(0.035, { at: [w / 2, 1.58, 0], ws: 8, hs: 6 }));
      LB.add(panel, box(w - 0.1, 0.48, 0.03, { at: [w / 2, 0.555, 0], r: 0.006 }));
      LB.build(leaf);
      const lattice = new THREE.Mesh(put(new THREE.PlaneGeometry(w - 0.1, 0.62), w / 2, 1.175, 0), carve);
      leaf.add(lattice);
      leaf.userData.pick = { type: 'goto', room: 'hall' };
      pivot.add(leaf);
      scene.add(pivot);
      pintu.push({ pivot, s });
    }
    disposers.push(() => carve.dispose());
    // Main doors, open inwards against the reveal.
    for (const s of [-1, 1]) {
      const d = new THREE.Group();
      d.position.set(s * 0.7, 0, -0.24);
      d.add(new THREE.Mesh(box(0.7, 2.6, 0.06, { at: [-s * 0.35, 1.32, 0], r: 0.015 }), toon('#4A2A1A')), new THREE.Mesh(box(0.5, 0.9, 0.02, { at: [-s * 0.35, 1.8, 0.035], r: 0.006 }), toon('#B8323A')));
      d.rotation.y = -s * 1.62;
      scene.add(d);
    }
  }

  // --- Front hall: blackwood sets, photographs, lanterns, deity altar.
  for (const [x, z, yaw] of P.hallChairsL.concat(P.hallChairsR)) prop(blackwoodChair(), x, z, yaw);
  for (const [x, z] of P.hallTablesL.concat(P.hallTablesR)) B.place(teaTable(), x, z);
  [[-HW + 0.03, -2.4, 'm'], [-HW + 0.03, -3.6, 'f'], [-HW + 0.03, -4.8, 'm'], [HW - 0.03, -2.6, 'f'], [HW - 0.03, -4.0, 'm']].forEach(([x, z, k]) => B.place(frame(0.34, 0.46, portraitTex(k)), x, z, x < 0 ? PI / 2 : -PI / 2, 1.95));
  prop(redLantern(), 0, -2.8, 0, CEIL - 0.08);
  prop(redLantern(), 0, -5.2, 0, CEIL - 0.08);
  const deity = prop(altarTable(), P.deityAltar[0], P.deityAltar[1]);
  {
    // Household deity on a stand at the back of the tall table.
    const z = P.deityAltar[1] - 0.68;
    B.add('#5A2A1E', box(0.3, 0.26, 0.14, { at: [0, 1.33, z], r: 0.02 }));
    B.add('#D9A944', lathe([[0, 0], [0.09, 0], [0.1, 0.08], [0.07, 0.2], [0.05, 0.24], [0, 0.25]], { seg: 10, at: [0, 1.46, z] }), ball(0.07, { at: [0, 1.78, z], ws: 8, hs: 6, scale: [1, 0.35, 1] }));
    B.add('#B8323A', lathe([[0, 0], [0.075, 0.01], [0.08, 0.1], [0.04, 0.16], [0, 0.17]], { seg: 10, at: [0, 1.46, z + 0.01] }));
    B.add('#F1C7A5', ball(0.045, { at: [0, 1.74, z], ws: 8, hs: 6 }));
    // Hanging oil lamp in front of the altar.
    const ly = 2.15;
    const lz = P.deityAltar[1] + 0.05;
    for (const s of [-1, 1]) B.add('#8A6A3A', rod([s * 0.08, ly + 0.08, lz], [0, CEIL, lz], 0.004, { open: true, seg: 3 }));
    B.add('#C9A24A', lathe([[0, -0.04], [0.06, -0.03], [0.09, 0.03], [0.1, 0.08], [0.09, 0.09]], { seg: 12, at: [0, ly, lz] }));
    const glass = new THREE.Mesh(lathe([[0.03, 0.08], [0.07, 0.14], [0.06, 0.24], [0.03, 0.27]], { seg: 12, at: [0, ly, lz] }), toon('#FFE7A3', { transparent: true, opacity: 0.55, outline: false }));
    add(glass, { noPick: true });
    const flame = new THREE.Mesh(ball(0.018, { ws: 6, hs: 4, scale: [1, 2, 1] }), flat('#FFC44D'));
    flame.position.set(0, ly + 0.15, lz);
    add(flame, { noPick: true });
    glow(0.7, '#FFB45A', 0, ly + 0.15, lz, 0.75);
    updaters.push((dt, t) => (flame.scale.y = 1 + 0.12 * Math.sin(t * 11) + 0.07 * Math.sin(t * 23)));
  }
  B.add('#3FA3A0', box(0.5, 0.012, 0.3, { at: [P.deityAltar[0], 0.88, P.deityAltar[1] + 0.3], r: 0.004 }));

  // --- Air well hall: plants, rain, light shaft, ancestral altar, tok panjang.
  const wz = (WELL.z0 + WELL.z1) / 2;
  [[0.85, WELL.z1 - 0.35, 1], [-0.85, WELL.z0 + 0.35, 2], [0.85, WELL.z0 + 0.35, 0]].forEach(([x, z, seed]) => prop(pottedPlant({ seed }), x, z, seed, -WELL.dip));
  B.add('#5E6B4A', lathe([[0, 0], [0.16, 0], [0.24, 0.18], [0.25, 0.36], [0.18, 0.5], [0.16, 0.52], [0.15, 0.48], [0, 0.46]], { seg: 14, at: [0, -WELL.dip, WELL.z0 + 0.35] }));
  prop(birdcage(), WELL.x1 + 0.45, WELL.z1 - 0.3, 0, CEIL - 0.05);
  {
    const shaftMat = flat('#FFF6E0', { map: shaftTex(), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const gs = [];
    const w = WELL.x1 - WELL.x0 - 0.1;
    const d = WELL.z1 - WELL.z0 - 0.1;
    gs.push(put(new THREE.PlaneGeometry(w, CEIL), 0, CEIL / 2, WELL.z1 - 0.05), put(new THREE.PlaneGeometry(w, CEIL), 0, CEIL / 2, WELL.z0 + 0.05), put(new THREE.PlaneGeometry(d, CEIL), WELL.x0 + 0.05, CEIL / 2, wz, PI / 2), put(new THREE.PlaneGeometry(d, CEIL), WELL.x1 - 0.05, CEIL / 2, wz, PI / 2));
    const shaft = new THREE.Mesh(mergeGeometries(gs), shaftMat);
    gs.forEach((g) => g.dispose());
    shaft.renderOrder = 3;
    add(shaft, { noPick: true });
  }
  const rain = (() => {
    const N = 170;
    const H = 8;
    const rand = kit.rng(11);
    const gs = [];
    for (let i = 0; i < N; i++) {
      const g = new THREE.PlaneGeometry(0.014, 0.3 + rand() * 0.25);
      g.rotateY(rand() * PI);
      g.translate(lerp(WELL.x0 + 0.08, WELL.x1 - 0.08, rand()), rand() * H, lerp(WELL.z0 + 0.08, WELL.z1 - 0.08, rand()));
      gs.push(g);
    }
    const geo = mergeGeometries(gs);
    gs.forEach((g) => g.dispose());
    const mat = flat('#E6F2FF', { transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const group = new THREE.Group();
    const a = new THREE.Mesh(geo, mat);
    const b = new THREE.Mesh(geo, mat);
    b.position.y = H;
    a.raycast = b.raycast = () => {};
    group.add(a, b);
    group.visible = false;
    scene.add(group);
    let on = false;
    let y = 0;
    updaters.push((dt) => {
      const target = on ? 0.6 : 0;
      mat.opacity += Math.sign(target - mat.opacity) * Math.min(Math.abs(target - mat.opacity), dt / 0.8);
      group.visible = mat.opacity > 0.001;
      if (!group.visible) return;
      y = (y + dt * 7.5) % H;
      group.position.y = -y - WELL.dip;
    });
    return {
      toggle() {
        on = !on;
      },
    };
  })();

  const ancestral = prop(altarTable(), P.ancestralAltar[0], P.ancestralAltar[1]);
  {
    // Spirit house with the ancestral tablets, at the back of the tall table.
    const z = Z_BACK + 0.1;
    B.add('#B8323A', box(0.7, 0.55, 0.13, { at: [0, 1.48, z], r: 0.015 }));
    B.add('#2A1D1A', box(0.56, 0.4, 0.02, { at: [0, 1.47, z + 0.066], r: 0.004 }));
    for (let i = 0; i < 3; i++) B.add('#D9A944', box(0.09, 0.28 + (i === 1 ? 0.05 : 0), 0.02, { at: [(i - 1) * 0.15, 1.43 + (i === 1 ? 0.025 : 0), z + 0.075], r: 0.008 }));
    B.add('#D9A944', box(0.86, 0.06, 0.2, { at: [0, 1.79, z + 0.01], r: 0.02 }), box(0.6, 0.08, 0.16, { at: [0, 1.86, z + 0.01], r: 0.02 }));
    [[-1.5, 'm'], [1.5, 'f']].forEach(([x, k]) => B.place(frame(0.4, 0.55, portraitTex(k)), x, Z_BACK + 0.13, 0, 2.2));
  }
  prop(redLantern(), 0, (P.tok.z0 + P.tok.z1) / 2, 0, CEIL - 0.08);
  {
    // Tok panjang laid for a feast.
    const { x0, x1, z0, z1 } = P.tok;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    B.add(DW, box(x1 - x0, 0.05, z1 - z0, { at: [cx, 0.735, cz], r: 0.012 }), box(x1 - x0 - 0.1, 0.08, z1 - z0 - 0.1, { at: [cx, 0.68, cz], r: 0.01 }));
    for (const [x, z] of [[x0 + 0.06, z0 + 0.06], [x1 - 0.06, z0 + 0.06], [x0 + 0.06, z1 - 0.06], [x1 - 0.06, z1 - 0.06], [x0 + 0.06, cz], [x1 - 0.06, cz]]) B.add(DW, box(0.06, 0.72, 0.06, { at: [x, 0.36, z], r: 0.012 }));
    B.add('#F7F4EA', box(0.24, 0.006, z1 - z0 - 0.2, { at: [cx, 0.763, cz], r: 0.002 }));
    for (const [x, z, yaw] of P.tokChairsL.concat(P.tokChairsR)) {
      B.place(diningChair(), x, z, yaw);
      // A plate of rice at every place.
      const px = x < 0 ? x0 + 0.17 : x1 - 0.17;
      B.add('#F7F4EA', cyl(0.1, 0.08, 0.015, { at: [px, 0.768, z], seg: 12 }), ball(0.055, { ws: 8, hs: 4, scale: [1, 0.45, 1], at: [px, 0.78, z] }));
      B.add('#3FA3A0', ring(0.095, 0.004, { rot: [PI / 2, 0, 0], at: [px, 0.777, z], rs: 3, ts: 14 }));
    }
    // Dishes: ayam buah keluak, babi pongteh, chap chye, sambal; the serving bowl
    // of chap chye sits right where the young Nyonya serves.
    const dishes = [bowl(-0.1, -12.9, 0.11, '#3A2620'), bowl(0.12, -13.35, 0.1, '#8A5530'), bowl(-0.12, -13.8, 0.1, '#C9B57A'), bowl(0.08, -14.5, 0.06, '#C8302A')];
    for (const [m, g] of dishes.flat()) B.add(m, g);
    for (let i = 0; i < 3; i++) B.add('#2A1A14', ball(0.025, { at: [-0.1 + (i - 1) * 0.04, 0.83, -12.9 + (i % 2) * 0.03], ws: 6, hs: 4 }));
    const sp = [P.nyonya[0] + 0.06, P.nyonya[1] + 0.42]; // just in front of her
    for (const [m, g] of bowl(sp[0], sp[1], 0.09, '#C9B57A')) B.add(m, g);
    B.add('#5DAA4A', ball(0.02, { at: [sp[0] + 0.02, 0.81, sp[1]], ws: 5, hs: 3 }), ball(0.018, { at: [sp[0] - 0.03, 0.81, sp[1] + 0.02], ws: 5, hs: 3 }));
  }
  const kamTable = prop(kamcheng({ seed: 0 }), 0, P.tok.z1 - 0.15, 0, 0.76);

  // Beadwork corner: the girl's stool, a side table with a bead tray.
  const girlLocal = (lx, lz) => {
    const [x, z, yaw] = P.girl;
    return [x + Math.cos(yaw) * lx + Math.sin(yaw) * lz, z - Math.sin(yaw) * lx + Math.cos(yaw) * lz];
  };
  {
    const [tx, tz] = girlLocal(0.42, 0.05);
    B.add(TEAK, box(0.4, 0.035, 0.4, { at: [tx, 0.5, tz], r: 0.008 }));
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) B.add('#5A3420', box(0.03, 0.48, 0.03, { at: [tx + x * 0.16, 0.24, tz + z * 0.16], r: 0.006 }));
    B.add('#B8323A', cyl(0.12, 0.1, 0.02, { at: [tx, 0.53, tz], seg: 14 }));
    const rand = kit.rng(3);
    const beads = ['#E25C7A', '#F2C14E', '#3B6FB6', '#2E8C7E', '#F7F4EA'];
    for (let i = 0; i < 16; i++) B.add(beads[i % 5], ball(0.011, { at: [tx + (rand() - 0.5) * 0.16, 0.545, tz + (rand() - 0.5) * 0.16], ws: 5, hs: 3 }));
  }

  // --- Kitchen: stove with a pot, batu lesong, batu giling, shelves, jar.
  const stove = prop(charcoalStove(), P.stove[0], P.stove[1], PI);
  B.add('#4A3A34', lathe([[0, 0], [0.13, 0.0], [0.17, 0.06], [0.17, 0.17], [0.15, 0.2], [0.14, 0.2]], { seg: 14, at: [P.stove[0], 0.29, P.stove[1]] }), cyl(0.15, 0.15, 0.015, { at: [P.stove[0], 0.495, P.stove[1]], seg: 14 }));
  B.add('#2A1D1A', ball(0.02, { at: [P.stove[0], 0.515, P.stove[1]] }));
  prop(steam({ rate: 0.8 }), P.stove[0] + 0.05, P.stove[1], 0, 0.52);
  glow(0.5, '#FF8A3D', P.stove[0], 0.12, P.stove[1] - 0.2, 0.55);
  // Batu lesong out in front of her shins and lap (her feet are tucked back
  // under the stool and the pestle tips forward a little, below), low and
  // wide-mouthed so the pestle lands in the rempah.
  const [mx, mz] = lesongAt();
  const granite = toon('#ffffff', { map: graniteTex() });
  B.add(granite, lathe([[0.1, 0], [0.14, 0.03], [0.152, 0.11], [0.148, 0.19], [0.14, 0.205], [0.126, 0.2], [0.08, 0.15], [0, 0.14]], { seg: 18, at: [mx, 0, mz] }));
  B.add('#C9792E', ball(0.085, { ws: 12, hs: 6, scale: [1, 0.3, 1], at: [mx, 0.158, mz] })); // rempah
  B.add('#D33A2A', rod([mx + 0.24, 0.012, mz - 0.05], [mx + 0.28, 0.012, mz + 0.04], 0.011, { seg: 5 }), rod([mx + 0.27, 0.012, mz - 0.03], [mx + 0.31, 0.012, mz + 0.05], 0.011, { seg: 5 }));
  B.add('#E0C48A', ball(0.022, { at: [mx - 0.24, 0.02, mz + 0.05] }), ball(0.022, { at: [mx - 0.28, 0.02, mz + 0.02] }));
  const lesongShadow = blobShadow(0.22, 0.2);
  lesongShadow.position.set(mx, 0.01, mz);
  add(lesongShadow, { noPick: true });
  // Batu giling: a granite slab with its roller, by the back wall.
  B.add(granite, box(0.62, 0.12, 0.36, { at: [2.25, 0.06, Z_END + 0.45], r: 0.02 }), cyl(0.05, 0.05, 0.42, { rot: [PI / 2, 0, 0], at: [2.25, 0.17, Z_END + 0.45], seg: 10 }));
  // Shelves on the back wall with kamcheng, plates and a tingkat.
  for (const y of [1.2, 1.65]) {
    B.add(TEAK, box(1.6, 0.04, 0.32, { at: [1.75, y, Z_END + 0.26], r: 0.008 }));
    for (const x of [1.05, 2.45]) B.add('#5A3420', box(0.04, 0.12, 0.28, { at: [x, y - 0.08, Z_END + 0.24], r: 0.006 }));
  }
  prop(kamcheng({ seed: 1 }), 1.2, Z_END + 0.27, 0, 1.22);
  prop(kamcheng({ seed: 0 }), 1.55, Z_END + 0.27, 0, 1.22);
  const ting = prop(tingkat(), 2.25, Z_END + 0.27, 0, 1.22);
  prop(rattanBasket(), 1.6, Z_END + 0.27, 0, 1.67);
  for (let i = 0; i < 4; i++) B.add('#F7F4EA', cyl(0.11, 0.09, 0.015, { rot: [PI / 2 - 0.25, 0, 0], at: [2.0 + i * 0.13, 1.79, Z_END + 0.2], seg: 12 }));
  B.add('#3E5C4A', lathe([[0, 0], [0.2, 0], [0.3, 0.25], [0.31, 0.5], [0.22, 0.7], [0.2, 0.74], [0, 0.72]], { seg: 14, at: [-2.25, 0, Z_END + 0.45] }));
  const jarShadow = blobShadow(0.36, 0.36);
  jarShadow.position.set(-2.25, 0.01, Z_END + 0.45);
  add(jarShadow, { noPick: true });
  // Kitchen God's small altar high on the side wall.
  B.add('#B8323A', box(0.5, 0.04, 0.28, { at: [-HW + 0.15, 1.85, -18.7], r: 0.008 }), box(0.02, 0.5, 0.46, { at: [-HW + 0.02, 2.1, -18.7], r: 0.006 }));
  B.add('#C9A24A', lathe([[0, 0], [0.05, 0], [0.06, 0.05], [0.05, 0.07], [0, 0.07]], { seg: 10, at: [-HW + 0.15, 1.87, -18.7] }));

  // --- The family.
  const fam = createFamily();
  const people = fam.people;
  for (const f of Object.values(people)) {
    f.p.root.userData.pick = { type: 'person', id: f.id };
    scene.add(f.p.root);
  }
  disposers.push(() => fam.dispose());
  // Seats sized to each sitter (actions put the seat bones at 0.3 or 0.45 x height/1.65).
  const seat = (id, k) => people[id].p.height * k / 1.65;
  B.place(stool(seat('girl', 0.45), 0.16), P.girl[0], P.girl[1]);
  B.place(stool(seat('boy', 0.3), 0.12), P.boy[0], P.boy[1] - 0.03);
  B.place(stool(seat('grandma', 0.3), 0.15), P.grandma[0] - Math.sin(P.grandma[2]) * 0.03, P.grandma[1] - Math.cos(P.grandma[2]) * 0.03);

  B.build(scene);

  // --- Hotspot markers and next-room chevrons.
  const markerMat = flat('#ffffff', { map: markerTex(), transparent: true, depthWrite: false });
  const hitMat = flat('#ffffff');
  hitMat.visible = false;
  const markerGeo = new THREE.PlaneGeometry(0.2, 0.2);
  const hitGeo = new THREE.CircleGeometry(0.2, 10);
  const markers = [];
  const marker = (id, parent, x, y, z) => {
    const m = new THREE.Group();
    m.position.set(x, y, z);
    const vis = new THREE.Mesh(markerGeo, markerMat);
    vis.renderOrder = 4;
    m.add(vis, new THREE.Mesh(hitGeo, hitMat));
    m.userData.pick = { type: 'hotspot', id };
    parent.add(m);
    markers.push(m);
  };
  marker('pintu-pagar', pintu[1].pivot.children[0], 0.35, 1.18, 0.07);
  marker('blackwood', scene, P.hallTablesL[0][0], 1.08, P.hallTablesL[0][1]);
  marker('deity-altar', deity, 0.25, 1.9, -0.3);
  marker('ancestral-altar', ancestral, 0, 2.12, -0.62);
  marker('air-well', scene, 0, 2.5, wz);
  marker('majolica', scene, -HW + 0.15, 1.0, -15.3);
  marker('tok-panjang', scene, -0.15, 1.05, -13.35);
  marker('kamcheng', kamTable, 0, 0.42, 0);
  // Beside the mortar's rim on the viewer's side, clear of her hands.
  marker('batu-lesong', scene, mx - Math.cos(P.grandma[2]) * 0.2 + Math.sin(P.grandma[2]) * 0.08, 0.22, mz + Math.sin(P.grandma[2]) * 0.2 + Math.cos(P.grandma[2]) * 0.08);
  marker('charcoal-stove', stove, -0.32, 0.55, 0);
  marker('beadwork', people.girl.p.root, 0.15, 0.78, 0.42);
  marker('tingkat', ting, 0, 0.2, 0.22);

  const chevronGeo = (() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.28);
    s.lineTo(0.26, 0.02);
    s.lineTo(0.15, 0.02);
    s.lineTo(0, 0.16);
    s.lineTo(-0.15, 0.02);
    s.lineTo(-0.26, 0.02);
    s.closePath();
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(-PI / 2);
    return g;
  })();
  const chevronMat = flat('#F6D27A', { transparent: true, opacity: 0.85, depthWrite: false });
  const chevrons = [];
  [[0, 0.75, 'hall', 0], [1.2, -5.2, 'airwell', -0.6], [1.75, -10.8, 'kitchen', 0]].forEach(([x, z, room, yaw]) => {
    const c = new THREE.Group();
    c.position.set(x, 0.015, z);
    c.rotation.y = yaw;
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(chevronGeo, chevronMat);
      m.position.z = -i * 0.22;
      c.add(m);
    }
    c.add(new THREE.Mesh(put(new THREE.CircleGeometry(0.42, 12).rotateX(-PI / 2), 0, 0, -0.1), hitMat));
    c.userData.pick = { type: 'goto', room };
    scene.add(c);
    chevrons.push(c);
  });

  // ---------------------------------------------------------------------------
  // Camera: stops on a smooth route, drag to look with inertia, keys.

  const curve = new THREE.CatmullRomCurve3(ROUTE.map(([x, z]) => V(x, EYE, z)), false, 'centripetal');
  const DIV = 800;
  const lengths = curve.getLengths(DIV);
  const total = lengths[DIV];
  const stopU = Object.fromEntries(Object.entries(STOP_AT).map(([id, i]) => [id, lengths[Math.round((i / (ROUTE.length - 1)) * DIV)] / total]));
  const roomById = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const angLerp = (a, b, k) => a + wrap(b - a) * k;

  // home: the stop's framed view (yaw, pitch, fov, offset from the route
  // point), refitted on resize. Looking around stays within LOOK of it and
  // drifts back after a few seconds alone, unless a card is open (held).
  const cam = { u: stopU.entrance, yaw: 0, pitch: PITCH, vyaw: 0, vpitch: 0, room: 'entrance', glide: null, home: null, off: V(), idle: 0, held: false };
  const LOOK = 1.05; // about 60 degrees either side
  const OFF_RUN = 0.8;
  const PITCH_UP = 0.3;
  const PITCH_DOWN = 0.35;
  const RETURN_AFTER = 4;
  // Arrival: start a little further out in the yard and step up to the doors,
  // then the pintu pagar swings open and the view walks into the front hall.
  const startPos = V(0, EYE, 4.3);
  let intro = reduce ? null : { t: 0, dur: 1.4 };
  let auto = autoEnter && !reduce ? { t: 0 } : null;
  curve.getPointAt(cam.u, camera.position);
  if (intro) camera.position.copy(startPos);

  let doorOpen = 0;
  let doorTarget = 0;

  // Default fov: at least ~58 degrees across on a narrow phone, 60-80 tall.
  const baseFov = () => Math.min(80, Math.max(60, (2 * Math.atan(Math.tan((58 * PI) / 360) / camera.aspect) * 180) / PI));
  // Fit a stop's key people in frame for the current aspect ratio.
  function fitStop(id) {
    const r = roomById[id];
    const f = FRAMES[id];
    const a = camera.aspect;
    const [px, pz] = f?.narrow && a < 0.75 ? f.narrow : r.at;
    const out = { yaw: r.yaw, pitch: r.pitch ?? PITCH, fov: baseFov(), off: V(px - r.at[0], 0, pz - r.at[1]), up: f?.up ?? PITCH_UP };
    if (!f) return out;
    const solve = (pts) => {
      const ref = Math.atan2(-(pts[0][0] - px), -(pts[0][2] - pz));
      let y0 = Infinity;
      let y1 = -Infinity;
      let p0 = Infinity;
      let p1 = -Infinity;
      for (const [x, y, z, rad] of pts) {
        const d = Math.hypot(x - px, z - pz);
        const s = Math.asin(Math.min(1, rad / d));
        const yaw = ref + wrap(Math.atan2(-(x - px), -(z - pz)) - ref);
        const el = Math.atan2(y - EYE, d);
        y0 = Math.min(y0, yaw - s);
        y1 = Math.max(y1, yaw + s);
        p0 = Math.min(p0, el - s);
        p1 = Math.max(p1, el + s);
      }
      const tanV = Math.max(Math.tan((y1 - y0) / 2 + 0.06) / a, Math.tan((p1 - p0) / 2 + 0.06));
      return { yaw: (y0 + y1) / 2, pitch: Math.max(-0.42, Math.min(0.05, (p0 + p1) / 2)), fov: Math.max(out.fov, (2 * Math.atan(tanV) * 180) / PI) };
    };
    const soft = a < 1 ? 86 : 72; // extras never push the view wider than this
    const pts = [...f.must];
    let best = solve(pts);
    for (const n of f.nice || []) {
      const t = solve([...pts, n]);
      if (t.fov <= soft) {
        pts.push(n);
        best = t;
      }
    }
    return { ...out, ...best, fov: Math.min(a < 1 ? 92 : 80, best.fov) };
  }

  function goTo(id) {
    const r = roomById[id];
    if (!r) return;
    onRoom(id);
    auto = null;
    const u1 = stopU[id];
    const h = fitStop(id);
    cam.home = h;
    cam.idle = 0;
    cam.held = false;
    if (id !== 'entrance') doorTarget = 1;
    intro = null;
    if (reduce || Math.abs(u1 - cam.u) < 1e-4) {
      cam.u = u1;
      cam.yaw = h.yaw;
      cam.pitch = h.pitch;
      cam.off.copy(h.off);
      camera.fov = h.fov;
      cam.vyaw = cam.vpitch = 0;
      cam.glide = null;
      cam.room = id;
      if (id === 'entrance') doorTarget = 0;
      if (reduce) doorOpen = doorTarget;
      return;
    }
    const dist = Math.abs(u1 - cam.u) * total;
    cam.glide = { u0: cam.u, u1, t: 0, dur: Math.min(3, Math.max(1.2, 0.55 + dist * 0.085)), yaw0: cam.yaw, pitch0: cam.pitch, fov0: camera.fov, off0: cam.off.clone(), free: false, id, dist };
    cam.room = id;
  }

  const tan = V();
  let pinned = null; // dev close-ups only
  function stepCamera(dt) {
    if (pinned) {
      camera.position.set(pinned[0], pinned[1], pinned[2]);
      camera.rotation.set(pinned[4], pinned[3], 0);
      return;
    }
    if (intro) {
      intro.t += dt;
      const k = easeInOut(intro.t / intro.dur);
      curve.getPointAt(cam.u, tan);
      camera.position.lerpVectors(startPos, tan, k);
      if (intro.t >= intro.dur) intro = null;
    } else if (auto) {
      // Pause on the doorstep, swing the pintu pagar open, then walk in.
      auto.t += dt;
      if (auto.t > 0.25) doorTarget = 1;
      if (doorOpen > 0.8) goTo('hall');
    }
    const h = cam.home;
    const g = cam.glide;
    if (g) {
      g.t += dt;
      const k = easeInOut(g.t / g.dur);
      cam.u = lerp(g.u0, g.u1, k);
      // Offsets fade out over the first and in over the last OFF_RUN metres
      // of a glide, so the camera keeps to the checked route through doors.
      const run = Math.abs(cam.u - g.u0) * total;
      const left = Math.abs(g.u1 - cam.u) * total;
      cam.off.copy(g.off0).multiplyScalar(1 - easeInOut(run / OFF_RUN)).addScaledVector(h.off, easeInOut(1 - left / OFF_RUN));
      camera.fov = lerp(g.fov0, h.fov, k);
      curve.getPointAt(cam.u, camera.position).add(cam.off);
      if (!g.free) {
        // Look along the way while moving, then settle on the room's view.
        curve.getTangentAt(cam.u, tan);
        if (g.u1 < g.u0) tan.negate();
        const along = Math.atan2(-tan.x, -tan.z);
        const w = g.dist > 1.5 ? 0.75 * Math.sin(PI * clamp01(g.t / g.dur)) : 0;
        cam.yaw = angLerp(angLerp(g.yaw0, h.yaw, k), along, w);
        cam.pitch = lerp(g.pitch0, h.pitch, k);
      }
      if (g.t >= g.dur) {
        cam.glide = null;
        cam.idle = 0;
        if (g.id === 'entrance') doorTarget = 0;
      }
    } else if (!intro) {
      // Settled: ease the fov and offset after a resize.
      const e = 1 - Math.exp(-dt * 4);
      cam.off.lerp(h.off, e);
      camera.fov += (h.fov - camera.fov) * e;
      curve.getPointAt(cam.u, camera.position).add(cam.off);
    }
    camera.updateProjectionMatrix();
    if (!dragging) {
      cam.yaw += cam.vyaw * dt;
      cam.pitch += cam.vpitch * dt;
      const decay = Math.exp(-dt * 7);
      cam.vyaw *= decay;
      cam.vpitch *= decay;
    }
    const turn = (keys.has('ArrowLeft') || keys.has('a') ? 1 : 0) - (keys.has('ArrowRight') || keys.has('d') ? 1 : 0);
    if (turn) {
      cam.idle = 0;
      const out = g || intro ? 0 : wrap(cam.yaw - h.yaw) * turn;
      if (out < LOOK) cam.yaw += turn * 0.9 * dt;
    }
    if (!g && !intro) {
      cam.idle += dt;
      let dy = wrap(cam.yaw - h.yaw);
      let dp = cam.pitch - h.pitch;
      // Back inside the arc (after looking around mid-glide or a flick).
      if (Math.abs(dy) > LOOK) {
        dy = Math.sign(dy) * (LOOK + (Math.abs(dy) - LOOK) * Math.exp(-dt * 6));
        cam.vyaw = 0;
      }
      if (!dragging && !cam.held && cam.idle > RETURN_AFTER) {
        const e = Math.exp(-dt * 0.9);
        dy *= e;
        dp *= e;
      }
      cam.yaw = h.yaw + dy;
      cam.pitch = h.pitch + Math.max(-PITCH_DOWN, Math.min(h.up, dp));
    }
    cam.pitch = Math.max(-0.61, Math.min(0.85, cam.pitch));
    camera.rotation.set(cam.pitch, cam.yaw, 0);

    // Pintu pagar: open over 0.8 s, close over 0.5 s.
    if (doorOpen !== doorTarget) {
      doorOpen = doorTarget > doorOpen ? Math.min(1, doorOpen + dt / 0.8) : Math.max(0, doorOpen - dt / 0.5);
    }
    const a = easeInOut(doorOpen) * 1.75;
    for (const { pivot, s } of pintu) pivot.rotation.y = s * a;
  }

  // Input.
  const keys = new Set();
  let dragging = false;
  let down = null;
  let lastMove = null;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const lookSpeed = () => (camera.fov / 62) * 0.0018;

  function hitAt(x, y) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(scene.children, true);
    for (const h of hits) {
      let o = h.object;
      let shown = true;
      let pick = null;
      while (o) {
        if (!o.visible) shown = false;
        pick ||= o.userData.pick;
        o = o.parent;
      }
      if (!shown) continue;
      if (h.object.material === hitMat && !pick) continue;
      return pick;
    }
    return null;
  }

  function onPick(pick) {
    if (!pick) return onSelect(null);
    if (pick.type === 'hotspot') return onSelect(HOT[pick.id]);
    if (pick.type === 'person') {
      const f = people[pick.id];
      return onSelect({ ...HOT[f.hotspot], who: f.who });
    }
    if (pick.type === 'goto') {
      if (pick.room === 'hall' && cam.room !== 'entrance') return onSelect(null);
      onSelect(null);
      return goTo(pick.room);
    }
    if (pick.type === 'sky') rain.toggle();
  }

  const onDown = (e) => {
    if (e.button > 0) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or already-ended pointers cannot be captured; dragging still works.
    }
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    lastMove = { x: e.clientX, y: e.clientY, t: performance.now() };
    dragging = true;
    cam.vyaw = cam.vpitch = 0;
    cam.idle = 0;
  };
  let hoverAt = 0;
  const onMove = (e) => {
    if (!dragging) {
      // Pointer cursor over tappable things (mouse only, at most 10 times a second).
      if (e.pointerType === 'mouse' && e.timeStamp - hoverAt > 100) {
        hoverAt = e.timeStamp;
        canvas.style.cursor = hitAt(e.clientX, e.clientY) ? 'pointer' : 'grab';
      }
      return;
    }
    const now = performance.now();
    const dx = e.clientX - lastMove.x;
    const dy = e.clientY - lastMove.y;
    const s = lookSpeed();
    // Turning further out than the stop's arc is refused; turning back is not.
    const h = cam.home;
    const was = Math.abs(wrap(cam.yaw - h.yaw));
    const next = Math.abs(wrap(cam.yaw + dx * s - h.yaw));
    const ddx = next > LOOK && next > was ? 0 : dx;
    cam.yaw += ddx * s;
    cam.pitch = Math.max(h.pitch - PITCH_DOWN, Math.min(h.pitch + h.up, cam.pitch + dy * s));
    cam.idle = 0;
    if (cam.glide) cam.glide.free = true;
    const dt = Math.max(1, now - lastMove.t) / 1000;
    const cap = (v) => Math.max(-1.5, Math.min(1.5, v));
    cam.vyaw = cap(lerp(cam.vyaw, (ddx * s) / dt, 0.5));
    cam.vpitch = cap(lerp(cam.vpitch, (dy * s) / dt, 0.5));
    lastMove = { x: e.clientX, y: e.clientY, t: now };
  };
  const onUp = (e) => {
    if (!dragging) return;
    dragging = false;
    // Inertia only from a recent flick.
    if (performance.now() - lastMove.t > 80) cam.vyaw = cam.vpitch = 0;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8 && performance.now() - down.t < 600) {
      cam.vyaw = cam.vpitch = 0;
      onPick(hitAt(e.clientX, e.clientY));
    }
    down = null;
  };
  const order = ROOMS.map((r) => r.id);
  const onKey = (e) => {
    if (e.target?.closest?.('input, textarea, select')) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (e.type === 'keyup') return keys.delete(k);
    if (['ArrowLeft', 'ArrowRight', 'a', 'd'].includes(k)) {
      keys.add(k);
      if (cam.glide) cam.glide.free = true;
    }
    const i = order.indexOf(cam.room);
    if ((k === 'ArrowUp' || k === 'w') && i < order.length - 1) goTo(order[i + 1]);
    if ((k === 'ArrowDown' || k === 's') && i > 0) goTo(order[i - 1]);
  };
  const onBlur = () => keys.clear();
  canvas.style.touchAction = 'none';
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', onBlur);

  // Size: refit the current stop to the new aspect ratio (eased in by stepCamera).
  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const first = !cam.home;
    cam.home = fitStop(cam.room);
    if (first) {
      cam.yaw = cam.home.yaw;
      cam.pitch = cam.home.pitch;
      camera.fov = cam.home.fov;
    }
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // Loop.
  let raf = 0;
  let last = 0;
  let t = 0;
  const tmp = V();
  const tq = new THREE.Quaternion();
  const family = Object.values(people);
  function frameLoop(now) {
    raf = requestAnimationFrame(frameLoop);
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    t += dt;
    stepCamera(dt);
    fam.update(dt, t);
    for (const u of updaters) u(dt, t);
    for (const b of billboards) b.quaternion.copy(camera.quaternion);
    const pulse = 1 + 0.06 * (1 - Math.cos((t / 1.5) * PI * 2));
    for (const m of markers) {
      m.getWorldPosition(tmp);
      const d = tmp.distanceTo(camera.position);
      m.visible = d < 9;
      m.quaternion.copy(camera.quaternion);
      if (m.parent !== scene) m.quaternion.premultiply(m.parent.getWorldQuaternion(tq).invert());
      m.scale.setScalar(pulse * Math.max(1, d / 3.2));
    }
    for (const c of chevrons) c.children.forEach((m, i) => i < 2 && m.scale.setScalar(pulse));
    chevrons.forEach((c) => (c.visible = c.userData.pick.room !== cam.room && c.position.distanceTo(camera.position) < 7));
    effect.render(scene, camera);
  }

  // Dev aid: lets the dev page frame close-ups (stripped from production builds).
  if (import.meta.env?.DEV) globalThis.__inside = { view: (...v) => (pinned = v.length ? v : null), hit: (x, y) => JSON.stringify(hitAt(x, y)), scene, people, cam, camera,
      // Stand 1.4 m from each dot, towards its room's stop, and tap it.
      probe() {
        const out = {};
        for (const m of markers) {
          const id = m.userData.pick.id;
          const r = roomById[HOT[id].room].at;
          const w = m.getWorldPosition(V());
          const d = V(r[0] - w.x, 0, r[1] - w.z).setLength(1.4);
          pinned = [w.x + d.x, EYE, w.z + d.z, Math.atan2(d.x, d.z), Math.atan2(w.y - EYE, 1.4)];
          stepCamera(0);
          camera.updateMatrixWorld();
          m.visible = true;
          m.quaternion.copy(camera.quaternion);
          if (m.parent !== scene) m.quaternion.premultiply(m.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
          scene.updateMatrixWorld();
          const rc = canvas.getBoundingClientRect();
          out[id] = hitAt(rc.left + rc.width / 2, rc.top + rc.height / 2)?.id || 'miss';
        }
        pinned = null;
        return out;
      },
    };

  // Reduced motion: skip the doorstep and open straight into the front hall.
  if (autoEnter && reduce) goTo('hall');
  // Warm the shaders up before the first frame so the iris opens smoothly.
  stepCamera(0);
  for (const f of family) f.p.update(0, 0, 0);
  if (renderer.compileAsync) await renderer.compileAsync(scene, camera);

  return {
    start() {
      if (raf) return;
      last = 0;
      raf = requestAnimationFrame(frameLoop);
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
    goTo,
    // While a caption is open the view stays where the visitor put it.
    hold(on) {
      cam.held = !!on;
      cam.idle = 0;
    },
    dispose() {
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      disposers.forEach((d) => d());
      disposeTree(scene);
      renderer.dispose();
      // The caller hands us a fresh canvas per visit, so free its context now
      // (browsers cap live WebGL contexts and the Lens keeps its own).
      renderer.forceContextLoss();
    },
  };
}
