// One Koon Seng Road terrace house in low-poly 3D, plus the AR "paint layer"
// that recolours the photo of the real facade per era.
//
// Proportions come from the straightened facade photo (public/targets/
// koon-seng-facade.jpg, 100 px = 1 m) and the street photo: three arched French
// windows upstairs (the middle one runs down to the ledge like a door), tile
// bands on the pilasters, tile panels under the outer windows, a bracket band
// under the eaves; downstairs a double door with pintu pagar, barred windows,
// tiled dados; a tiled front yard behind a low wall, gate and pillars.
//
// Static parts are merged into one mesh per material (about 16 draw calls).
// Colour never drains: older eras only add weather stains on the plaster.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HOUSE_W, GROUND_H, UPPER_H, FACADE_H, ROOF_PITCH, YARD_D, WALL_H, PILLAR_H, WINDOW_U, TARGET } from './units.js';
import { toon, canvasTexture, disposeTree, easeInOut, clamp01, INK } from './toon.js';
import { ERAS } from './eras.js';

const HW = HOUSE_W / 2;
const WIN_X = WINDOW_U.map((u) => (u - 0.5) * HOUSE_W);
// Measured from the photo: the openings are about 0.96 m wide (WINDOW_W in
// units.js is narrower than the real windows).
const R = 0.48;
const SPRING = 5.75; // springing line of the fanlight arches
const SILL = [4.3, GROUND_H + 0.2, 4.3]; // the middle opening is a French door
const TOP = GROUND_H + UPPER_H; // frieze line
const DOOR_X = WIN_X[1]; // the door, gate and middle window share one axis
const DOOR_HW = 0.65;
const GATE_HW = 0.79;
const PIL = [
  { x: -2.705, w: 0.18 },
  { x: (WIN_X[0] + WIN_X[1]) / 2, w: 0.34 },
  { x: (WIN_X[1] + WIN_X[2]) / 2, w: 0.32 },
  { x: 2.057, w: 0.32 },
];
const PARTY_X = 2.36; // wide party-wall pilaster from here to the right edge
const SHUTTER_OPEN = (70 * Math.PI) / 180; // upstairs shutters stand out from the wall
const WALL_D = 0.2;

// ---------------------------------------------------------------- geometry

// Box with chamfered edges where every corner is a single vertex: faces keep
// flat normals, the chamfers blend between them, so toon bands stay crisp and
// the outline hull has no cracks. 44 triangles.
function softBox(w, h, d, r = 0.015) {
  const e = [w / 2, h / 2, d / 2];
  r = Math.min(r, e[0] * 0.8, e[1] * 0.8, e[2] * 0.8);
  const pos = [];
  const nor = [];
  const index = [];
  const ids = new Map();
  const vert = (a, s) => {
    const key = a * 27 + (s[0] + 1) * 9 + (s[1] + 1) * 3 + (s[2] + 1);
    if (!ids.has(key)) {
      for (let k = 0; k < 3; k++) {
        pos.push(k === a ? s[k] * e[k] : s[k] * (e[k] - r));
        nor.push(k === a ? s[k] : 0);
      }
      ids.set(key, pos.length / 3 - 1);
    }
    return ids.get(key);
  };
  const p = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
  const tri = (i, j, k) => {
    // The box is convex and centred, so a face points outward when its normal
    // agrees with its centroid.
    const a = p(i);
    const n = p(j).sub(a).cross(p(k).sub(a));
    if (n.dot(a.add(p(j)).add(p(k))) < 0) index.push(i, k, j);
    else index.push(i, j, k);
  };
  const quad = (a, b, c, d2) => {
    tri(a, b, c);
    tri(a, c, d2);
  };
  const S = [-1, 1];
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3;
    const c = (a + 2) % 3;
    const s = (sa, sb, sc) => {
      const t = [0, 0, 0];
      t[a] = sa;
      t[b] = sb;
      t[c] = sc;
      return t;
    };
    for (const sa of S) {
      quad(vert(a, s(sa, -1, -1)), vert(a, s(sa, 1, -1)), vert(a, s(sa, 1, 1)), vert(a, s(sa, -1, 1)));
      for (const sb of S) quad(vert(a, s(sa, sb, -1)), vert(a, s(sa, sb, 1)), vert(b, s(sa, sb, 1)), vert(b, s(sa, sb, -1)));
    }
  }
  for (const x of S) for (const y of S) for (const z of S) tri(vert(0, [x, y, z]), vert(1, [x, y, z]), vert(2, [x, y, z]));
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / w + 0.5, pos[i + 1] / h + 0.5);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

// Block given by its ranges, which reads closer to the measured drawing.
const blk = (x0, x1, y0, y1, z0, z1, r) => softBox(x1 - x0, y1 - y0, z1 - z0, r).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

// Plain box for small parts set back in a reveal, where chamfers would not show.
const box = (x0, x1, y0, y1, z0, z1) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

// Remap a geometry's uvs linearly into [u0, u1] x [v0, v1].
function uvRange(g, u0, u1, v0, v1) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  return g;
}

// Flat panel facing +z.
const plane = (x0, x1, y0, y1, z) => new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, z);

// Tile panel: whole tiles of about `tile` metres, so the pattern never cuts a tile in half.
function tilePanel(x0, x1, y0, y1, z, tile = 0.19) {
  const nx = Math.max(1, Math.round((x1 - x0) / tile));
  const ny = Math.max(1, Math.round((y1 - y0) / tile));
  return uvRange(plane(x0, x1, y0, y1, z), 0, nx, 0, ny);
}

// Joinery atlas regions: 0 louvred leaf, 1 French window, 2 French door, 3 barred window.
const atlas = (g, k) => uvRange(g, k / 4, (k + 1) / 4, 0, 1);

function rectHole(x0, x1, y0, y1) {
  const p = new THREE.Path();
  p.moveTo(x0, y0);
  p.lineTo(x1, y0);
  p.lineTo(x1, y1);
  p.lineTo(x0, y1);
  p.closePath();
  return p;
}

function archHole(cx, y0) {
  const p = new THREE.Path();
  p.moveTo(cx - R, y0);
  p.lineTo(cx + R, y0);
  p.lineTo(cx + R, SPRING);
  p.absarc(cx, SPRING, R, 0, Math.PI, false);
  p.closePath();
  return p;
}

// The facade wall between y0 and y1 with its openings; front face on z = 0.
function wall(y0, y1, holes) {
  const s = new THREE.Shape();
  s.moveTo(-HW, y0);
  s.lineTo(HW, y0);
  s.lineTo(HW, y1);
  s.lineTo(-HW, y1);
  s.closePath();
  s.holes.push(...holes);
  return new THREE.ExtrudeGeometry(s, { depth: WALL_D, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -WALL_D);
}

const arc = (radius, tube, x, y, z, radial = 4, segments = 8) => new THREE.TorusGeometry(radius, tube, radial, segments, Math.PI).translate(x, y, z);

// One quad from four corners, counter-clockwise as seen from its front, with uvs [u0, v0, ... u3, v3].
function quad(p0, p1, p2, p3, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...p0, ...p1, ...p2, ...p3], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

// mergeGeometries needs one layout: non-indexed, position + normal + uv, no groups.
function prep(g) {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  for (const name of Object.keys(n.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') n.deleteAttribute(name);
  n.clearGroups();
  return n;
}

function merge(list) {
  const ready = list.map(prep);
  const g = mergeGeometries(ready);
  for (const r of ready) r.dispose();
  return g;
}

// Stain-map uvs on the merged plaster, set per triangle by which way it faces,
// so a streak never stretches along a face. Faces looking along z near the
// front take the facade half of the map (u = x, streaks under the ledges);
// side faces (u from z) and the back wall (u = x) take the plain half (damp
// and blotches only); v = height. Tops and undersides sample the clean white
// strip kept at the top of the map.
function stainUVs(g) {
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i + 2 < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    const n = b.sub(a).cross(c.sub(a));
    const [ax, ay, az] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    const back = a.z < -1; // a still holds the first corner
    for (let k = i; k < i + 3; k++) {
      const v = p.getY(k) / 8;
      const ux = (p.getX(k) + HW) / HOUSE_W;
      if (ay > ax && ay > az) uv.setXY(k, 0.5, 0.995);
      else if (ax > az) uv.setXY(k, 0.5 + 0.5 * Math.min(1, Math.max(0, (YARD_D + 0.3 - p.getZ(k)) / 9)), v);
      else uv.setXY(k, back ? 0.5 + 0.5 * ux : 0.5 * ux, v);
    }
  }
  uv.needsUpdate = true;
}

// ---------------------------------------------------------------- textures
// Shared between houses and eras, so they are cached here and never disposed.

const texCache = new Map();
function cached(key, make) {
  if (!texCache.has(key)) texCache.set(key, make());
  return texCache.get(key);
}

function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

const grey = (v) => `rgb(${v},${v},${v})`;

function majolicaTexture(tiles) {
  return cached(`maj|${tiles}`, () =>
    canvasTexture(
      (ctx, w) => {
        const [leaf, petal, gold, edge] = tiles;
        const c = w / 2;
        const PI2 = Math.PI * 2;
        ctx.fillStyle = '#F7F1E4';
        ctx.fillRect(0, 0, w, w);
        // Quarter motifs in the corners join up with the neighbouring tiles.
        for (const [x, y] of [[0, 0], [w, 0], [0, w], [w, w]]) {
          ctx.fillStyle = edge;
          ctx.beginPath();
          ctx.arc(x, y, w * 0.21, 0, PI2);
          ctx.fill();
          ctx.fillStyle = gold;
          ctx.beginPath();
          ctx.arc(x, y, w * 0.09, 0, PI2);
          ctx.fill();
        }
        for (let k = 0; k < 4; k++) {
          ctx.save();
          ctx.translate(c, c);
          ctx.rotate(Math.PI / 4 + (k * Math.PI) / 2);
          ctx.fillStyle = leaf;
          ctx.beginPath();
          ctx.ellipse(w * 0.27, 0, w * 0.12, w * 0.05, 0, 0, PI2);
          ctx.fill();
          ctx.rotate(-Math.PI / 4);
          ctx.fillStyle = petal;
          ctx.beginPath();
          ctx.ellipse(w * 0.14, 0, w * 0.12, w * 0.08, 0, 0, PI2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = gold;
        ctx.beginPath();
        ctx.arc(c, c, w * 0.07, 0, PI2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,34,38,0.3)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, w - 2, w - 2);
      },
      128,
      128,
      { repeat: [1, 1] },
    ),
  );
}

function floorTexture(tiles) {
  return cached(`floor|${tiles}`, () =>
    canvasTexture(
      (ctx, w) => {
        const c = w / 2;
        ctx.fillStyle = '#EEE4D0';
        ctx.fillRect(0, 0, w, w);
        ctx.fillStyle = tiles[0];
        for (const [x, y, dx, dy] of [[0, 0, 1, 1], [w, 0, -1, 1], [0, w, 1, -1], [w, w, -1, -1]]) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + dx * w * 0.32, y);
          ctx.lineTo(x, y + dy * w * 0.32);
          ctx.fill();
        }
        ctx.fillStyle = '#B85A3C';
        ctx.beginPath();
        ctx.moveTo(c, w * 0.14);
        ctx.lineTo(w * 0.86, c);
        ctx.lineTo(c, w * 0.86);
        ctx.lineTo(w * 0.14, c);
        ctx.fill();
        ctx.fillStyle = tiles[3];
        ctx.beginPath();
        ctx.arc(c, c, w * 0.17, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#EEE4D0';
        ctx.beginPath();
        ctx.arc(c, c, w * 0.06, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(70,45,35,0.35)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, w - 2, w - 2);
      },
      128,
      128,
      { repeat: [1, 1] },
    ),
  );
}

// Greyscale, multiplied by the era's shutter colour.
function louvres(ctx, x, y, w, h, step) {
  for (let yy = y; yy < y + h - step * 0.5; yy += step) {
    ctx.fillStyle = grey(246);
    ctx.fillRect(x, yy, w, step * 0.55);
    ctx.fillStyle = grey(182);
    ctx.fillRect(x, yy + step * 0.55, w, step * 0.32);
    ctx.fillStyle = grey(120);
    ctx.fillRect(x, yy + step * 0.87, w, step * 0.13);
  }
}

function panes(ctx, x, y, w, h, cols, rows) {
  ctx.fillStyle = grey(66);
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = grey(104);
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.55);
  ctx.lineTo(x + w * 0.55, y);
  ctx.lineTo(x + w * 0.8, y);
  ctx.lineTo(x, y + h * 0.9);
  ctx.fill();
  ctx.fillStyle = grey(246);
  for (let i = 1; i < cols; i++) ctx.fillRect(x + (w * i) / cols - 2, y, 4, h);
  for (let j = 1; j < rows; j++) ctx.fillRect(x, y + (h * j) / rows - 2, w, 4);
}

function joineryTexture() {
  return cached('joinery', () =>
    canvasTexture(
      (ctx) => {
        ctx.fillStyle = grey(246);
        ctx.fillRect(0, 0, 512, 512);
        // 0: louvred shutter leaf
        louvres(ctx, 10, 14, 108, 232, 13);
        louvres(ctx, 10, 266, 108, 232, 13);
        // 1: French window pair, glazed above, louvred below
        for (const lx of [128, 192]) {
          panes(ctx, lx + 8, 12, 48, 190, 2, 2);
          louvres(ctx, lx + 8, 222, 48, 278, 13);
        }
        // 2: French door pair, with a solid panel at the bottom
        for (const lx of [256, 320]) {
          panes(ctx, lx + 8, 12, 48, 150, 2, 2);
          louvres(ctx, lx + 8, 180, 48, 214, 13);
          ctx.fillStyle = grey(226);
          ctx.fillRect(lx + 10, 410, 44, 88);
          ctx.fillStyle = grey(252);
          ctx.fillRect(lx + 10, 410, 44, 4);
          ctx.fillStyle = grey(160);
          ctx.fillRect(lx + 10, 494, 44, 4);
        }
        ctx.fillStyle = grey(140);
        for (const x of [191, 319]) ctx.fillRect(x, 0, 3, 512);
        // 3: barred window with timber shutters half open behind the bars
        ctx.fillStyle = grey(52);
        ctx.fillRect(390, 8, 116, 496);
        ctx.fillStyle = grey(206);
        ctx.fillRect(392, 10, 26, 492);
        ctx.fillRect(478, 10, 26, 492);
        louvres(ctx, 395, 18, 20, 476, 11);
        louvres(ctx, 481, 18, 20, 476, 11);
        for (let k = 0; k < 6; k++) {
          const x = 396 + k * 21;
          ctx.fillStyle = grey(236);
          ctx.fillRect(x, 0, 7, 512);
          ctx.fillStyle = grey(140);
          ctx.fillRect(x + 6, 0, 2, 512);
        }
        ctx.fillStyle = grey(226);
        for (const y of [150, 360]) ctx.fillRect(384, y, 128, 9);
      },
      512,
      512,
    ),
  );
}

// Coloured glass in the fanlights: the top half of this disc fills the arch.
function glassTexture() {
  return cached('glass', () =>
    canvasTexture(
      (ctx) => {
        const colours = ['#3B6FB6', '#E8B93E', '#2E8C7E', '#C9485B', '#9A6A34', '#7FB5D9'];
        const rand = rng(11);
        ctx.fillStyle = INK;
        ctx.fillRect(0, 0, 256, 256);
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 5; col++) {
            ctx.fillStyle = colours[Math.floor(rand() * colours.length)];
            ctx.fillRect(col * 51.2 + 3, row * 64 + 3, 45, 58);
          }
        }
        const g = ctx.createLinearGradient(0, 0, 256, 128);
        g.addColorStop(0, 'rgba(255,255,255,0.28)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 128);
      },
      256,
      256,
    ),
  );
}

// Pintu pagar: painted in the era's shutter colour with gilded carving.
function pintuTexture(colour) {
  return cached(`pintu|${colour}`, () =>
    canvasTexture(
      (ctx, w, h) => {
        const gold = '#D9A93A';
        ctx.fillStyle = colour;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(30,20,20,0.35)';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, w - 6, h - 6);
        // fretwork crest
        ctx.save();
        ctx.beginPath();
        ctx.rect(12, 10, w - 24, 76);
        ctx.clip();
        ctx.strokeStyle = gold;
        ctx.lineWidth = 4;
        for (let k = -6; k < 8; k++) {
          ctx.beginPath();
          ctx.moveTo(k * 22, 10);
          ctx.lineTo(k * 22 + 76, 86);
          ctx.moveTo(k * 22 + 76, 10);
          ctx.lineTo(k * 22, 86);
          ctx.stroke();
        }
        ctx.restore();
        // carved middle panel
        ctx.fillStyle = 'rgba(30,20,20,0.28)';
        ctx.fillRect(14, 98, w - 28, 104);
        // a lotus fan of five petals rising from a low bowl
        ctx.strokeStyle = gold;
        ctx.lineWidth = 4;
        const cx = w / 2;
        const base = 188;
        for (const [deg, len] of [[-64, 46], [-32, 62], [0, 74], [32, 62], [64, 46]]) {
          ctx.save();
          ctx.translate(cx, base);
          ctx.rotate((deg * Math.PI) / 180);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(-15, -len * 0.55, 0, -len);
          ctx.quadraticCurveTo(15, -len * 0.55, 0, 0);
          ctx.stroke();
          ctx.restore();
        }
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(cx - 38, base - 2);
        ctx.quadraticCurveTo(cx, base + 16, cx + 38, base - 2);
        ctx.stroke();
        // raised lower panel with a gilt border and medallion
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(16, 214, w - 32, 90);
        ctx.strokeStyle = gold;
        ctx.lineWidth = 3;
        ctx.strokeRect(22, 220, w - 44, 78);
        ctx.beginPath();
        ctx.arc(cx, 259, 16, 0, Math.PI * 2);
        ctx.stroke();
      },
      128,
      320,
    ),
  );
}

// Hall walls: u runs from the doorway (0) to the back (1).
function hallTexture() {
  return cached('hall', () =>
    canvasTexture(
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, '#9A7055');
        g.addColorStop(0.55, '#5A3E30');
        g.addColorStop(0.9, '#2A1D18');
        g.addColorStop(1, '#1E1512');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      },
      64,
      4,
    ),
  );
}

function doorTexture() {
  return cached('door', () =>
    canvasTexture(
      (ctx, w, h) => {
        ctx.fillStyle = '#7A4A2E';
        ctx.fillRect(0, 0, w, h);
        const rand = rng(5);
        ctx.strokeStyle = 'rgba(40,20,10,0.16)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 26; i++) {
          const x = rand() * w;
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.bezierCurveTo(x + 6, h * 0.3, x - 6, h * 0.6, x + 3, h);
          ctx.stroke();
        }
        for (const [y, ph] of [[24, 250], [300, 186]]) {
          ctx.fillStyle = '#8C5A39';
          ctx.fillRect(18, y, w - 36, ph);
          ctx.fillStyle = 'rgba(255,225,190,0.32)';
          ctx.fillRect(18, y, w - 36, 5);
          ctx.fillRect(18, y, 5, ph);
          ctx.fillStyle = 'rgba(20,10,5,0.35)';
          ctx.fillRect(18, y + ph - 5, w - 36, 5);
          ctx.fillRect(w - 23, y, 5, ph);
        }
      },
      128,
      512,
    ),
  );
}

// Arched iron gate, white on transparent; the material tints it.
function gateTexture() {
  return cached('gate', () =>
    canvasTexture(
      (ctx, w, h) => {
        const top = (x) => 104 - 94 * Math.sin((Math.PI * x) / w);
        ctx.strokeStyle = '#ffffff';
        ctx.lineCap = 'round';
        ctx.lineWidth = 8;
        for (let x = 30; x < w - 20; x += 30) {
          ctx.beginPath();
          ctx.moveTo(x, h - 12);
          ctx.lineTo(x, top(x) + 6);
          ctx.stroke();
        }
        ctx.lineWidth = 13;
        for (const x of [7, w - 7, w / 2 - 7, w / 2 + 7]) {
          ctx.beginPath();
          ctx.moveTo(x, h - 6);
          ctx.lineTo(x, top(x));
          ctx.stroke();
        }
        for (const y of [h - 10, 330, 470]) {
          ctx.beginPath();
          ctx.moveTo(4, y);
          ctx.lineTo(w - 4, y);
          ctx.stroke();
        }
        for (const [off, lw] of [[0, 13], [58, 8]]) {
          ctx.lineWidth = lw;
          ctx.beginPath();
          for (let x = 4; x <= w - 4; x += 8) (x === 4 ? ctx.moveTo : ctx.lineTo).call(ctx, x, top(x) + off);
          ctx.stroke();
        }
        // scrolls in the arch band and rings in the middle band
        ctx.lineWidth = 6;
        for (let x = 45; x < w - 30; x += 60) {
          const y = top(x) + 30;
          ctx.beginPath();
          ctx.arc(x - 10, y, 13, Math.PI * 0.2, Math.PI * 1.7);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x + 12, y, 13, Math.PI * 1.2, Math.PI * 2.7);
          ctx.stroke();
        }
        for (let x = 45; x < w; x += 30) {
          ctx.beginPath();
          ctx.arc(x, 400, 10, 0, Math.PI * 2);
          ctx.stroke();
        }
      },
      512,
      576,
    ),
  );
}

function roofTexture() {
  return cached('roof', () =>
    canvasTexture(
      (ctx, w) => {
        ctx.fillStyle = '#A9442D';
        ctx.fillRect(0, 0, w, w);
        const rows = 3;
        const rh = w / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = -1; c < 3; c++) {
            const x = c * (w / 3) + (r % 2 ? w / 6 : 0);
            ctx.fillStyle = '#CF6440';
            ctx.beginPath();
            ctx.roundRect(x + 2, r * rh + 1, w / 3 - 4, rh - 6, [2, 2, 12, 12]);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,235,210,0.18)';
            ctx.fillRect(x + 8, r * rh + 4, 6, rh - 16);
          }
        }
      },
      128,
      128,
      { repeat: [1, 1] },
    ),
  );
}

// Weather stains on the plaster: streaks under ledges and sills, damp at the
// foot of the walls. Mapped by stainUVs(): u along the face, v = y / 8. Weather only
// darkens a little where water runs; the paint colour stays.
function stainTexture(weather) {
  if (!(weather >= 0.1)) return null;
  const q = Math.round(weather * 20) / 20;
  return cached(`stain|${q}`, () =>
    canvasTexture(
      (ctx, w, h) => {
        const rand = rng(7);
        const ink = (a) => `rgba(92,78,56,${a})`;
        const row = (y) => (1 - y / 8) * h;
        const half = w / 2; // left: facade, streaks under its ledges; right: plain side and back walls
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        for (const [y, n] of [[3.25, 30], [TOP - 0.08, 26], [4.22, 10], [0.86, 10], [WALL_H - 0.08, 10]]) {
          for (let i = 0; i < n * q + 3; i++) {
            const x = rand() * (half - 9);
            const len = (14 + rand() * 46) * (0.5 + q);
            const g = ctx.createLinearGradient(0, row(y), 0, row(y) + len);
            g.addColorStop(0, ink(0.34 * q));
            g.addColorStop(1, ink(0));
            ctx.fillStyle = g;
            ctx.fillRect(x, row(y), 2 + rand() * 7, len);
          }
        }
        const damp = ctx.createLinearGradient(0, h, 0, row(0.7));
        damp.addColorStop(0, ink(0.36 * q));
        damp.addColorStop(1, ink(0));
        ctx.fillStyle = damp;
        ctx.fillRect(0, row(0.7), w, h - row(0.7));
        for (const [x0, n] of [[0, 12], [half, 18]]) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, 0, half, h);
          ctx.clip();
          for (let i = 0; i < n; i++) {
            const x = x0 + rand() * half;
            const y = rand() * h;
            const rr = 8 + rand() * 26;
            const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
            g.addColorStop(0, ink(0.14 * q));
            g.addColorStop(1, ink(0));
            ctx.fillStyle = g;
            ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
          }
          ctx.restore();
        }
        // clean strip for tops and undersides (see stainUVs)
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, 8);
      },
      512,
      384,
    ),
  );
}

// ---------------------------------------------------------------- materials

const pick = (list, i) => list[((i % list.length) + list.length) % list.length];

function gateMaterial(colour) {
  const m = toon(colour, { map: gateTexture(), side: THREE.DoubleSide, outline: false });
  m.alphaTest = 0.5; // safe on a shared material: only gates use this map
  return m;
}

function materials(era, i) {
  const shutter = pick(era.shutters, i);
  return {
    walls: toon(pick(era.walls, i), { map: stainTexture(era.weather) }),
    trim: toon(era.trim),
    band: toon(shutter),
    joinery: toon(shutter, { map: joineryTexture() }),
    tiles: toon('#ffffff', { map: majolicaTexture(era.tiles) }),
    floor: toon('#ffffff', { map: floorTexture(era.tiles) }),
    glass: toon('#ffffff', { map: glassTexture() }),
    roof: toon('#ffffff', { map: roofTexture() }),
    lamp: toon('#FFF8E6'),
    interior: toon('#ffffff', { map: hallTexture(), outline: false }),
    wood: toon('#ffffff', { map: doorTexture() }),
    pintu: toon('#ffffff', { map: pintuTexture(shutter) }),
    gate: gateMaterial(shutter),
  };
}

// ---------------------------------------------------------------- the house

const ALL_PARTS = { upper: true, ground: true, yard: true, roof: true };

/**
 * createHouse({ era, index, parts }) -> { root, setEra, setDoorOpen, doorAnchor, update, dispose }
 * root origin: centre of the frontage, on the ground, on the facade line; yard towards +z.
 * parts.roof also covers the side and back walls behind the facade: leave it off
 * in wall-mode AR so nothing is drawn over the real neighbours.
 */
export function createHouse({ era, index = 0, parts = ALL_PARTS }) {
  const root = new THREE.Group();
  root.name = 'house';
  const bucket = { walls: [], trim: [], band: [], joinery: [], tiles: [], floor: [], glass: [], roof: [], lamp: [], interior: [] };
  const put = (role, ...gs) => bucket[role].push(...gs);
  const movers = []; // [mesh, material role]
  const leaves = {};

  if (parts.upper) buildUpper(put);
  if (parts.ground) buildGround(put, leaves, movers);
  if (parts.yard) buildYard(put, leaves, movers);
  if (parts.roof) buildRoof(put);

  const meshes = {};
  for (const [role, list] of Object.entries(bucket)) {
    if (!list.length) continue;
    const g = merge(list);
    if (role === 'walls') stainUVs(g);
    const m = new THREE.Mesh(g);
    m.name = role;
    meshes[role] = m;
    root.add(m);
  }
  if (leaves.doorGroup) root.add(leaves.doorGroup);
  if (leaves.gateL) {
    const gateGroup = new THREE.Group();
    gateGroup.name = 'gate';
    gateGroup.userData.fact = 'inside';
    gateGroup.add(leaves.gateL, leaves.gateR);
    root.add(gateGroup);
  }

  const doorAnchor = new THREE.Object3D();
  doorAnchor.name = 'doorAnchor';
  doorAnchor.position.set(DOOR_X, 0, 0);
  root.add(doorAnchor);

  let current = index;
  function setEra(nextEra, nextIndex = current) {
    current = nextIndex;
    const mats = materials(nextEra, current);
    for (const [role, m] of Object.entries(meshes)) m.material = mats[role];
    for (const [m, role] of movers) m.material = mats[role];
    if (meshes.lamp) meshes.lamp.visible = nextEra.lamps === 'modern';
  }

  // Main doors swing in first, then the pintu pagar follow through the gap;
  // the gate opens alongside so the way in is clear.
  function setDoorOpen(t) {
    const main = easeInOut(t / 0.6) * (Math.PI / 2);
    const half = easeInOut((t - 0.35) / 0.65) * (Math.PI / 2);
    const gate = easeInOut(t / 0.5) * (Math.PI / 2);
    if (leaves.mainL) {
      leaves.mainL.rotation.y = main;
      leaves.mainR.rotation.y = -main;
      leaves.pintuL.rotation.y = half;
      leaves.pintuR.rotation.y = -half;
    }
    if (leaves.gateL) {
      leaves.gateL.rotation.y = gate;
      leaves.gateR.rotation.y = -gate;
    }
  }

  setEra(era, index);
  setDoorOpen(0);

  return {
    root,
    setEra,
    setDoorOpen,
    doorAnchor,
    update() {}, // nothing moves on its own; the caller drives setDoorOpen
    dispose() {
      disposeTree(root);
      root.removeFromParent();
    },
  };
}

function buildUpper(put) {
  const holes = [];
  WIN_X.forEach((cx, i) => {
    const sill = SILL[i];
    holes.push(archHole(cx, sill));
    // inner French windows and fanlight, set back in the reveal
    put('joinery', atlas(plane(cx - R, cx + R, sill, SPRING, -0.12), i === 1 ? 2 : 1));
    put('glass', new THREE.CircleGeometry(R, 12, 0, Math.PI).translate(cx, SPRING, -0.12));
    put('trim', box(cx - R, cx + R, SPRING - 0.035, SPRING + 0.035, -0.15, -0.09));
    // surround: jambs, arch moulding, keystone, and the wide hood arch
    put(
      'trim',
      blk(cx - R - 0.07, cx - R, sill, SPRING, -0.03, 0.05),
      blk(cx + R, cx + R + 0.07, sill, SPRING, -0.03, 0.05),
      arc(R + 0.035, 0.035, cx, SPRING, 0.015, 3, 14),
      blk(cx - 0.07, cx + 0.07, SPRING + R - 0.04, SPRING + R + 0.14, -0.03, 0.09),
      arc(0.7, 0.05, cx, 5.82, 0.02, 4, 16),
    );
    if (i === 1) {
      put('trim', blk(cx - R - 0.06, cx + R + 0.06, sill - 0.04, sill + 0.02, -0.03, 0.08));
    } else {
      // tile panel under the window, framed, with the moulded sill above it
      put('tiles', tilePanel(cx - R - 0.02, cx + R + 0.02, 3.66, 4.12, 0.008));
      put(
        'trim',
        blk(cx - R - 0.08, cx + R + 0.08, 3.6, 3.66, -0.03, 0.05),
        blk(cx - R - 0.08, cx - R - 0.02, 3.6, 4.22, -0.03, 0.05),
        blk(cx + R + 0.02, cx + R + 0.08, 3.6, 4.22, -0.03, 0.05),
        blk(cx - R - 0.08, cx + R + 0.08, 4.12, 4.22, -0.03, 0.07),
        blk(cx - R - 0.12, cx + R + 0.12, 4.22, sill, -0.03, 0.12),
      );
    }
    // louvred shutters, folded out from the jambs
    const h = SPRING - sill;
    for (const side of [-1, 1]) {
      const leaf = atlas(new THREE.BoxGeometry(R, h, 0.03), 0)
        .translate((side * R) / 2, h / 2, 0)
        .rotateY(-side * SHUTTER_OPEN)
        .translate(cx + side * R, sill, 0.07);
      put('joinery', leaf);
    }
  });
  put('walls', wall(GROUND_H, TOP + 0.5, holes));

  // pilasters with tile bands and capitals
  for (const { x, w } of PIL) {
    const x0 = Math.max(-HW, x - w / 2);
    put('walls', blk(x0, x + w / 2, GROUND_H + 0.16, 5.45, -0.05, 0.07));
    put('tiles', tilePanel(x - 0.06, x + 0.06, GROUND_H + 0.24, 5.4, 0.078, 0.12));
    put(
      'trim',
      blk(Math.max(-HW, x - w / 2 - 0.04), x + w / 2 + 0.04, 5.45, SPRING, -0.05, 0.11),
      blk(Math.max(-HW, x - w / 2 - 0.08), x + w / 2 + 0.08, SPRING, 5.82, -0.05, 0.14),
    );
  }
  // roundels between the hood arches
  for (const { x } of PIL.slice(1, 3)) {
    put(
      'trim',
      new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10).rotateX(Math.PI / 2).translate(x, 6.7, 0.03),
      new THREE.CylinderGeometry(0.08, 0.08, 0.06, 8).rotateX(Math.PI / 2).translate(x, 6.7, 0.08),
    );
  }
  // wide party-wall pilaster on the right, full height
  put('walls', blk(PARTY_X, HW, GROUND_H + 0.16, 6.45, -0.05, 0.1));
  put('trim', blk(PARTY_X - 0.04, HW, 6.45, 6.82, -0.05, 0.14), blk(PARTY_X - 0.08, HW, 6.82, 6.9, -0.05, 0.17));

  // frieze, bracket band, soffit and fascia
  put('trim', blk(-HW, HW, TOP - 0.08, TOP + 0.1, -0.05, 0.12), blk(-HW, HW, TOP + 0.48, TOP + 0.56, -0.05, 0.62), blk(-HW, HW, TOP + 0.5, FACADE_H, 0.58, 0.66));
  put('band', blk(-HW, HW, TOP + 0.1, TOP + 0.48, -0.05, 0.06));
  const n = 14;
  for (let k = 0; k < n; k++) {
    const x = -HW + (k + 0.5) * (HOUSE_W / n);
    put('trim', new THREE.BoxGeometry(0.1, 0.32, 0.22).translate(x, TOP + 0.29, 0.15));
  }
}

function buildGround(put, leaves, movers) {
  const winX = [WIN_X[0], WIN_X[2]];
  put('walls', wall(0, GROUND_H, [rectHole(DOOR_X - DOOR_HW, DOOR_X + DOOR_HW, 0.12, 3.02), ...winX.map((cx) => rectHole(cx - 0.5, cx + 0.5, 0.95, 2.45))]));

  // plinth, first-floor ledge, edge pilasters
  put(
    'trim',
    blk(-HW, HW, 0, 0.12, -0.05, 0.04),
    blk(-HW, HW, 3.25, 3.34, -0.05, 0.12),
    blk(-HW, HW, 3.34, 3.48, -0.05, 0.2),
    blk(-HW, HW, 3.48, GROUND_H + 0.16, -0.05, 0.12),
    blk(PARTY_X - 0.04, HW, 0, 0.3, -0.05, 0.13),
    blk(PARTY_X - 0.04, HW, 2.95, 3.25, -0.05, 0.14),
    blk(-HW, -2.6, 0, 0.3, -0.05, 0.1),
    blk(-HW, -2.6, 2.95, 3.25, -0.05, 0.11),
  );
  put('walls', blk(PARTY_X, HW, 0.3, 2.95, -0.05, 0.1), blk(-HW, -2.615, 0.3, 2.95, -0.05, 0.07));

  // barred windows over tiled dados
  for (const cx of winX) {
    const x0 = Math.max(cx - 0.56, -2.615);
    put('joinery', atlas(plane(cx - 0.5, cx + 0.5, 0.95, 2.45, -0.12), 3));
    put('tiles', tilePanel(cx - 0.5, cx + 0.5, 0.2, 0.86, 0.008));
    put(
      'trim',
      blk(x0, cx - 0.5, 0.12, 2.45, -0.03, 0.04),
      blk(cx + 0.5, cx + 0.56, 0.12, 2.45, -0.03, 0.04),
      blk(cx - 0.5, cx + 0.5, 0.12, 0.2, -0.03, 0.04),
      blk(Math.max(cx - 0.6, -2.615), cx + 0.6, 0.86, 0.95, -0.03, 0.12),
      blk(Math.max(cx - 0.6, -2.615), cx + 0.6, 2.45, 2.55, -0.03, 0.1),
      blk(Math.max(cx - 0.66, -2.615), cx + 0.66, 2.55, 2.62, -0.03, 0.15),
    );
  }

  // doorway: surround, transom of coloured glass, tile strips, step
  put(
    'trim',
    blk(DOOR_X - DOOR_HW - 0.1, DOOR_X - DOOR_HW, 0.12, 3.02, -0.03, 0.07),
    blk(DOOR_X + DOOR_HW, DOOR_X + DOOR_HW + 0.1, 0.12, 3.02, -0.03, 0.07),
    blk(DOOR_X - DOOR_HW - 0.15, DOOR_X + DOOR_HW + 0.15, 3.02, 3.16, -0.03, 0.1),
    box(DOOR_X - DOOR_HW, DOOR_X + DOOR_HW, 2.72, 2.78, -0.2, -0.12),
    blk(DOOR_X - 0.9, DOOR_X + 0.9, 0, 0.12, -0.2, 0.4),
  );
  put('glass', uvRange(plane(DOOR_X - DOOR_HW, DOOR_X + DOOR_HW, 2.78, 3.02, -0.16), 0, 1, 0.5, 0.5 + 0.12 / DOOR_HW));
  for (const s of [-1, 1]) {
    const a = DOOR_X + s * (DOOR_HW + 0.14);
    const b = DOOR_X + s * (DOOR_HW + 0.32);
    put('tiles', tilePanel(Math.min(a, b), Math.max(a, b), 0.2, 2.62, 0.008, 0.18));
    put('trim', blk(Math.min(a, b) - 0.03, Math.max(a, b) + 0.03, 2.62, 2.68, -0.03, 0.06));
  }
  // The hall behind the doors, seen when they open: side walls and ceiling
  // fade from warm near the door to near-black at the back, the far wall is
  // the darkest, and the floor tiles run in from the yard.
  {
    const xl = DOOR_X - 0.95;
    const xr = DOOR_X + 0.95;
    const y0 = 0.12;
    const y1 = 3.02;
    const zf = -WALL_D;
    const zb = -2.2;
    put(
      'interior',
      quad([xl, y0, zf], [xl, y0, zb], [xl, y1, zb], [xl, y1, zf], [0, 0, 1, 0, 1, 1, 0, 1]),
      quad([xr, y0, zb], [xr, y0, zf], [xr, y1, zf], [xr, y1, zb], [1, 0, 0, 0, 0, 1, 1, 1]),
      quad([xl, y1, zf], [xl, y1, zb], [xr, y1, zb], [xr, y1, zf], [0, 0, 1, 0, 1, 1, 0, 1]),
      quad([xl, y0, zb], [xr, y0, zb], [xr, y1, zb], [xl, y1, zb], [0.99, 0, 0.99, 0, 0.99, 1, 0.99, 1]),
    );
    put('floor', uvRange(new THREE.PlaneGeometry(xr - xl, zf - zb).rotateX(-Math.PI / 2).translate(DOOR_X, y0 + 0.002, (zf + zb) / 2), 0, (xr - xl) / 0.3, 0, (zf - zb) / 0.3));
  }

  // Doors are hinged at the jambs: each mesh's origin is its hinge, so rotation.y swings it.
  const doorGroup = new THREE.Group();
  doorGroup.name = 'door';
  doorGroup.userData.fact = 'inside';
  const leaf = (geo, role, x, y, z, mirror) => {
    const m = new THREE.Mesh(geo);
    m.position.set(x, y, z);
    if (mirror) m.scale.x = -1;
    m.userData.door = true;
    doorGroup.add(m);
    movers.push([m, role]);
    return m;
  };
  const mainGeo = (s) => softBox(DOOR_HW, 2.6, 0.05, 0.012).translate((s * DOOR_HW) / 2, 1.3, 0);
  leaves.mainL = leaf(mainGeo(1), 'wood', DOOR_X - DOOR_HW, 0.12, -0.165);
  leaves.mainR = leaf(mainGeo(-1), 'wood', DOOR_X + DOOR_HW, 0.12, -0.165);
  const pintu = pintuGeometry();
  leaves.pintuL = leaf(pintu, 'pintu', DOOR_X - 0.6, 0.42, -0.07);
  leaves.pintuR = leaf(pintu, 'pintu', DOOR_X + 0.6, 0.42, -0.07, true);
  leaves.doorGroup = doorGroup;
}

// One pintu pagar leaf: hinge at x = 0, 0.58 wide, crest rising to the meeting edge.
function pintuGeometry() {
  const w = 0.58;
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(w, 0);
  s.lineTo(w, 1.4);
  s.quadraticCurveTo(w * 0.72, 1.42, w * 0.6, 1.33);
  s.quadraticCurveTo(w * 0.3, 1.24, 0, 1.27);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.0175);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w, p.getY(i) / 1.42);
  return g;
}

function buildYard(put, leaves, movers) {
  // patterned floor tiles
  const depth = YARD_D - 0.1;
  put('floor', uvRange(new THREE.PlaneGeometry(HOUSE_W - 0.12, depth).rotateX(-Math.PI / 2).translate(0, 0.008, depth / 2), 0, (HOUSE_W - 0.12) / 0.3, 0, depth / 0.3));

  const z0 = YARD_D - 0.1;
  const z1 = YARD_D + 0.1;
  // gate pillars (with a globe lamp today), half pillars on the party lines
  const pillar = (a, b, lamp) => {
    const x = (a + b) / 2;
    put(
      'trim',
      blk(a - 0.04, b + 0.04, 0, 0.22, z0 - 0.15, z1 + 0.15),
      blk(a - 0.06, b + 0.06, PILLAR_H, PILLAR_H + 0.1, z0 - 0.17, z1 + 0.17),
      blk(a + 0.01, b - 0.01, PILLAR_H + 0.1, PILLAR_H + 0.2, z0 - 0.1, z1 + 0.1),
    );
    put('walls', blk(a, b, 0.22, PILLAR_H, z0 - 0.11, z1 + 0.11));
    if (lamp) {
      put('tiles', tilePanel(x - 0.11, x + 0.11, 0.45, 1.4, z1 + 0.118, 0.2));
      put('lamp', new THREE.CylinderGeometry(0.04, 0.06, 0.12, 8).translate(x, PILLAR_H + 0.26, YARD_D), new THREE.SphereGeometry(0.15, 10, 7).translate(x, PILLAR_H + 0.46, YARD_D));
    }
  };
  const gl = DOOR_X - GATE_HW;
  const gr = DOOR_X + GATE_HW;
  pillar(gl - 0.42, gl, true);
  pillar(gr, gr + 0.42, true);
  // Half pillars stop at the frontage so two neighbours make one whole pillar.
  const clampX = (a, b) => [Math.max(a, -HW), Math.min(b, HW)];
  const halfL = clampX(-HW - 0.21, -HW + 0.21);
  const halfR = clampX(HW - 0.21, HW + 0.21);
  for (const [a, b] of [halfL, halfR]) {
    put(
      'trim',
      blk(a, b, 0, 0.22, z0 - 0.15, z1 + 0.15),
      blk(a, b, PILLAR_H, PILLAR_H + 0.1, z0 - 0.17, z1 + 0.17),
      blk(Math.max(a, -HW), Math.min(b, HW), PILLAR_H + 0.1, PILLAR_H + 0.2, z0 - 0.1, z1 + 0.1),
    );
    put('walls', blk(a, b, 0.22, PILLAR_H, z0 - 0.11, z1 + 0.11));
  }

  // low front walls with tile panels and copings
  for (const [a, b] of [[halfL[1], gl - 0.42], [gr + 0.42, halfR[0]]]) {
    put('trim', blk(a, b, 0, 0.2, z0 - 0.03, z1 + 0.03), blk(a, b, WALL_H - 0.08, WALL_H, z0 - 0.04, z1 + 0.04));
    put('walls', blk(a, b, 0.2, WALL_H - 0.08, z0, z1));
    put('tiles', tilePanel(a + 0.12, b - 0.12, 0.34, 0.86, z1 + 0.008));
  }

  // party walls between neighbouring yards (half thickness each side)
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-HW, -HW + 0.06] : [HW - 0.06, HW];
    put('walls', blk(a, b, 0, 1.4, 0, z0 - 0.11));
    put('trim', blk(Math.max(a - 0.02, -HW), Math.min(b + 0.02, HW), 1.4, 1.46, 0, z0 - 0.11));
  }

  // gate: two cut-out leaves hinged on the pillars, swinging into the yard.
  // The hinge stands 8 cm off the pillar face so an open leaf clears the
  // pillar side, its 4 cm base lip and its 6 cm cap.
  const HINGE = 0.08;
  const leafW = GATE_HW - HINGE - 0.01;
  const gate = (s) => {
    const g = new THREE.PlaneGeometry(leafW, 1.8).translate((s * leafW) / 2, 0.94, 0);
    uvRange(g, s > 0 ? 0 : 0.5, s > 0 ? 0.5 : 1, 0, 1);
    const m = new THREE.Mesh(g);
    m.position.set(DOOR_X - s * (GATE_HW - HINGE), 0, YARD_D);
    m.userData.door = true; // tapping the gate also opens the house
    movers.push([m, 'gate']);
    return m;
  };
  leaves.gateL = gate(1);
  leaves.gateR = gate(-1);
}

function buildRoof(put) {
  const p = ROOF_PITCH;
  const len = 6;
  const front = { y: FACADE_H, z: 0.66 };
  const ridge = { y: front.y + len * Math.sin(p), z: front.z - len * Math.cos(p) };
  const back = -5.6;
  const backDrop = (ridge.z - back) * Math.tan(p);
  // Roof slabs: uvs set before tilting, so tile rows run along the eaves.
  const slab = (length, angle, cy, cz) => {
    const g = softBox(HOUSE_W, 0.1, length, 0.02);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 0.6, -pos.getZ(i) / 0.6);
    return g.rotateX(angle).translate(0, cy, cz);
  };
  put('roof', slab(len, p, front.y + (len / 2) * Math.sin(p), front.z - (len / 2) * Math.cos(p)));
  const backLen = (ridge.z - back) / Math.cos(p);
  put('roof', slab(backLen, -p, ridge.y - (backLen / 2) * Math.sin(p), ridge.z - (backLen / 2) * Math.cos(p)));
  put('roof', new THREE.CylinderGeometry(0.11, 0.11, HOUSE_W, 8).rotateZ(Math.PI / 2).translate(0, ridge.y + 0.05, ridge.z));

  // side (gable) walls and back wall, just under the roof line
  const eave = FACADE_H + front.z * Math.tan(p) - 0.06;
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(-back, 0);
  s.lineTo(-back, ridge.y - backDrop - 0.06);
  s.lineTo(-ridge.z, ridge.y - 0.06);
  s.lineTo(0, eave);
  s.closePath();
  const side = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }).rotateY(Math.PI / 2);
  put('walls', side.clone().translate(HW - 0.06, 0, -WALL_D), side.translate(-HW, 0, -WALL_D));
  put('walls', blk(-HW, HW, 0, ridge.y - backDrop - 0.06, back - 0.06, back));
}

// ---------------------------------------------------------------- AR paint layer

// Window openings in the target photo (px of the 1120 x 470 image), measured
// by hand: [left, right, bottom]. Arches spring at y = 220 and peak at 165.
const PHOTO_WINDOWS = [
  [22, 135, 365], [188, 292, 440], [353, 458, 365],
  [602, 702, 365], [767, 865, 440], [927, 1027, 365],
];

function windowMask() {
  const c = document.createElement('canvas');
  c.width = 560;
  c.height = 235;
  const ctx = c.getContext('2d');
  ctx.scale(0.5, 0.5);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 1120, 470);
  ctx.fillStyle = '#fff';
  for (const [x0, x1, y1] of PHOTO_WINDOWS) {
    ctx.beginPath();
    ctx.moveTo(x0, y1);
    ctx.lineTo(x0, 220);
    ctx.ellipse((x0 + x1) / 2, 220, (x1 - x0) / 2, 55, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(x1, y1);
    ctx.closePath();
    ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}

const paintVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Pale plaster takes the era's wall colour of its house, the window joinery
// the era's shutter colour; tiles and glass keep their own colour with a
// slight shift. Luminance from the photo keeps every moulding readable.
const paintFragment = /* glsl */ `
uniform sampler2D map;
uniform sampler2D mask;
uniform vec3 wallL;
uniform vec3 wallR;
uniform vec3 shutL;
uniform vec3 shutR;
uniform float amount;
uniform vec2 feather;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
void main() {
  vec3 lin = texture2D(map, vUv).rgb;
  vec3 s = pow(lin, vec3(1.0 / 2.2));
  float mx = max(s.r, max(s.g, s.b));
  float mn = min(s.r, min(s.g, s.b));
  float sat = (mx - mn) / max(mx, 0.001);
  float lum = dot(s, vec3(0.299, 0.587, 0.114));
  float pale = (1.0 - smoothstep(0.16, 0.32, sat)) * smoothstep(0.32, 0.55, mx);
  float right = smoothstep(0.497, 0.503, vUv.x);
  float win = texture2D(mask, vUv).r;
  vec3 shut = mix(shutL, shutR, right);
  vec3 target = mix(mix(wallL, wallR, right), shut, win);
  vec3 painted = min(target * pow(clamp(lum / 0.78, 0.3, 1.15), 2.2), vec3(1.0));
  vec3 tint = shut * (luma(lin) / max(luma(shut), 0.001));
  vec3 kept = mix(lin, tint, 0.2);
  vec3 col = mix(kept, painted, pale);
  vec2 d2 = min(vUv, 1.0 - vUv) / feather;
  gl_FragColor = vec4(col, smoothstep(0.0, 1.0, min(d2.x, d2.y)) * amount);
  #include <colorspace_fragment>
}`;

/**
 * createPaintLayer({ era, index0 }) -> { mesh, setEra(era, index0), setAmount(0..1), dispose() }
 * The photo of the two houses, repainted in the era's colours, laid over the
 * real facade (x = 0 between the houses, z = 0.02).
 */
export function createPaintLayer({ era, index0 = 0 }) {
  const map = new THREE.TextureLoader().load(TARGET.url);
  map.colorSpace = THREE.SRGBColorSpace;
  const mask = windowMask();
  const [pw, ph] = TARGET.pixels;
  const uniforms = {
    map: { value: map },
    mask: { value: mask },
    wallL: { value: new THREE.Color() },
    wallR: { value: new THREE.Color() },
    shutL: { value: new THREE.Color() },
    shutR: { value: new THREE.Color() },
    amount: { value: 1 },
    feather: { value: new THREE.Vector2(8 / pw, 8 / ph) },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: paintVertex, fragmentShader: paintFragment, transparent: true, depthWrite: false });
  material.userData.outlineParameters = { visible: false };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(TARGET.width, TARGET.height), material);
  mesh.name = 'paintLayer';
  mesh.position.set(0, TARGET.centerY, 0.02);

  function setEra(nextEra, i0 = index0) {
    index0 = i0;
    uniforms.wallL.value.set(pick(nextEra.walls, i0));
    uniforms.wallR.value.set(pick(nextEra.walls, i0 + 1));
    uniforms.shutL.value.set(pick(nextEra.shutters, i0));
    uniforms.shutR.value.set(pick(nextEra.shutters, i0 + 1));
  }
  function setAmount(a) {
    uniforms.amount.value = clamp01(a);
    mesh.visible = a > 0.001;
  }
  setEra(era, index0);

  return {
    mesh,
    setEra,
    setAmount,
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      material.dispose();
      map.dispose();
      mask.dispose();
    },
  };
}

// ---------------------------------------------------------------- dev gallery

// Three houses in three eras (the middle one keeps opening and closing its
// doors), with the paint layer floating above, cycling through the eras.
export function showcase() {
  const group = new THREE.Group();
  const picks = [[ERAS[4], 0], [ERAS[0], 1], [ERAS[2], 2]];
  const houses = picks.map(([era, i], k) => {
    const h = createHouse({ era, index: i });
    h.root.position.x = (k - 1) * HOUSE_W;
    group.add(h.root);
    return h;
  });
  const paint = createPaintLayer({ era: ERAS[0], index0: 0 });
  paint.mesh.position.y += 6;
  group.add(paint.mesh);
  let shown = -1;
  group.userData.update = (dt, t) => {
    houses[1].setDoorOpen(0.5 - 0.5 * Math.cos(t * 0.8));
    const k = Math.floor(t / 3) % ERAS.length;
    if (k !== shown) paint.setEra(ERAS[(shown = k)], 0);
  };
  return group;
}
