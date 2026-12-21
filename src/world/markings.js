// Road markings for Koon Seng Road, by era. Thin painted decals on the road
// surface, merged into one mesh per paint colour per era (two draw calls at
// most), lifted 4 mm off the road and pulled forward with polygonOffset so
// they never flicker against it, up close at life size or across the street.
//
//   1930s  laterite road, no paint: two worn wheel ruts in each lane.
//   1960s  a plain white centre line.
//   1980s, 1990s  white dashed centre line, double yellow lines along both
//          kerbs (no parking at any time), and a zebra crossing: white bars
//          across the road, a dashed give-way line before it in each lane and
//          white zig-zag lines along the kerbs and the centre on both
//          approaches, where nobody may stop or park.
//   2020s  as the 1980s, plus "SLOW" painted in each lane before the crossing.
//
// The caller puts the crossing (crossX) where both of its ends land on the
// pavement between house gates; its zig-zags and the kerb lines stop short of
// anything in `avoid` (parked cars, world xz boxes).
//
// createMarkings({ near, far, x0, x1, crossX, avoid(eraId) })
//   -> { root, setEra(id, { instant }), update(dt), opacity, plan(id), dispose() }
// plan(id) lists the painted pieces as { kind, colour, x0, x1, z0, z1 } boxes
// (world xz) for the self-check.
import * as THREE from 'three';
import { toonUnique, canvasTexture, easeInOut } from './toon.js';

const Y = 0.014; // road surface (0.01) + 4 mm
const FADE = 1.2; // seconds, the same as the street's era colours
const WHITE = '#F3EFE4';
const YELLOW = '#EFC23F';
const RUT = '#8E6747';

// Worn paint: mostly solid with pale scuffs, as an alpha map in world
// metres (one tile per 2 m), so long lines never look stamped.
let wornTex = null;
function worn() {
  if (wornTex) return wornTex;
  wornTex = canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    let s = 7;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 260; i++) {
      const g = 120 + Math.floor(rand() * 110);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 1 + rand() * 4, 0.5 + rand() * 1.6, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 128, 128, { repeat: [1, 1] });
  wornTex.colorSpace = THREE.NoColorSpace;
  return wornTex;
}

// Collects flat quads (x, z corners) per colour, then merges them.
function painter() {
  const sets = new Map();
  const pieces = [];
  const quad = (colour, kind, a, b, c, d) => {
    if (!sets.has(colour)) sets.set(colour, []);
    sets.get(colour).push(a, b, c, d);
    const xs = [a[0], b[0], c[0], d[0]];
    const zs = [a[1], b[1], c[1], d[1]];
    pieces.push({ kind, colour, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
  };
  return {
    pieces,
    // Axis-aligned rectangle (corners in the same turn as seg's, so it faces up).
    rect(colour, kind, x0, x1, z0, z1) {
      quad(colour, kind, [x0, z0], [x1, z0], [x1, z1], [x0, z1]);
    },
    // A stroke of width w from (ax, az) to (bx, bz).
    seg(colour, kind, ax, az, bx, bz, w) {
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const nx = (-(bz - az) / l) * (w / 2);
      const nz = ((bx - ax) / l) * (w / 2);
      quad(colour, kind, [ax - nx, az - nz], [bx - nx, bz - nz], [bx + nx, bz + nz], [ax + nx, az + nz]);
    },
    build(group, mats) {
      for (const [colour, pts] of sets) {
        const n = pts.length / 4;
        const pos = new Float32Array(n * 4 * 3);
        const uv = new Float32Array(n * 4 * 2);
        const idx = [];
        pts.forEach(([x, z], i) => {
          pos.set([x, Y, z], i * 3);
          uv.set([x / 2, z / 2], i * 2);
        });
        for (let q = 0; q < n; q++) {
          const o = q * 4;
          // Two triangles per quad, both facing up (+y).
          idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 4 * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
        g.setIndex(idx);
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, mats[colour]);
        m.renderOrder = 1;
        m.userData.noPick = true;
        m.raycast = () => {};
        group.add(m);
      }
    },
  };
}

// Pieces of [a, b] left after cutting out the intervals in `cuts`.
function cutRange(a, b, cuts) {
  let out = [[a, b]];
  for (const [c0, c1] of cuts) {
    const next = [];
    for (const [p, q] of out) {
      if (c1 <= p || c0 >= q) next.push([p, q]);
      else {
        if (c0 > p) next.push([p, c0]);
        if (c1 < q) next.push([c1, q]);
      }
    }
    out = next;
  }
  return out.filter(([p, q]) => q - p > 0.3);
}

// Block letters on a unit cell (u across the lane, left to right as the
// driver sees it; v along the road, towards where they are going), as
// non-overlapping rectangles [u0, v0, u1, v1].
const T = 0.22;
const LETTERS = {
  S: [[0, 0, 1, T], [1 - T, T, 1, 0.5 - T / 2], [0, 0.5 - T / 2, 1, 0.5 + T / 2], [0, 0.5 + T / 2, T, 1 - T], [0, 1 - T, 1, 1]],
  L: [[0, 0, 1, T], [0, T, T, 1]],
  O: [[0, 0, 1, T], [0, 1 - T, 1, 1], [0, T, T, 1 - T], [1 - T, T, 1, 1 - T]],
  W: [[0, 0, 1, T], [0, T, T, 1], [1 - T, T, 1, 1], [0.5 - T / 2, T, 0.5 + T / 2, 0.62]],
};

export function createMarkings({ near, far, x0, x1, crossX = -6, avoid = () => [] }) {
  const root = new THREE.Group();
  root.name = 'markings';
  const mid = (near + far) / 2;
  const eras = new Map(); // id -> { group, mats, plan }
  let shown = null;
  const leaving = [];
  let master = 1; // overall opacity (the grow-in)

  function build(id) {
    const P = painter();
    const cars = avoid(id); // [{ x0, x1, z0, z1 }]
    const carCuts = (z) => cars.filter((c) => z >= c.z0 - 0.4 && z <= c.z1 + 0.4).map((c) => [c.x0 - 0.5, c.x1 + 0.5]);
    const modern = id === '1980s' || id === '1990s' || id === '2020s';
    if (id === '1930s') {
      // Wheel ruts worn into the laterite, in both lanes.
      for (const lane of [near + (mid - near) * 0.5, mid + (far - mid) * 0.5]) {
        for (const off of [-0.55, 0.55]) for (const [a, b] of cutRange(x0, x1, carCuts(lane + off))) P.rect(RUT, 'rut', a, b, lane + off - 0.11, lane + off + 0.11);
      }
    } else if (id === '1960s') {
      for (const [a, b] of cutRange(x0, x1, carCuts(mid))) P.rect(WHITE, 'centre', a, b, mid - 0.05, mid + 0.05);
    } else if (modern) {
      const cw = 3.0; // crossing width along the road
      const c0 = crossX - cw / 2;
      const c1 = crossX + cw / 2;
      const giveWay = 1.0; // give-way line this far before the bars
      const zz = 5.0; // zig-zag approach length on each side
      const zigCut = [[c0 - giveWay - zz - 0.3, c1 + giveWay + zz + 0.3]];
      // Zebra: white bars across the road, 0.5 m wide with 0.5 m gaps.
      for (let z = near + 0.35; z + 0.5 <= far - 0.3; z += 1.0) P.rect(WHITE, 'zebra', c0, c1, z, z + 0.5);
      // Give-way lines, dashed across each lane, before the bars (traffic keeps left).
      for (let z = near + 0.2; z < mid - 0.3; z += 0.9) P.rect(WHITE, 'giveway', c0 - giveWay - 0.2, c0 - giveWay, z, Math.min(z + 0.6, mid - 0.15));
      for (let z = mid + 0.15; z < far - 0.3; z += 0.9) P.rect(WHITE, 'giveway', c1 + giveWay, c1 + giveWay + 0.2, z, Math.min(z + 0.6, far - 0.2));
      // Dashed centre line (2 m dashes, 4 m gaps), stopping for the crossing.
      for (let x = x0; x < x1; x += 6) {
        for (const [a, b] of cutRange(x, Math.min(x + 2, x1), [...zigCut, ...carCuts(mid)])) P.rect(WHITE, 'centre', a, b, mid - 0.06, mid + 0.06);
      }
      // Zig-zags along both kerbs and the centre, on both approaches.
      const zig = (z, side, a, b) => {
        const n = Math.max(2, Math.round((b - a) / 1.0));
        const step = (b - a) / n;
        for (let i = 0; i < n; i++) {
          const za = z + (i % 2 ? side * 0.3 : 0);
          const zb = z + (i % 2 ? 0 : side * 0.3);
          P.seg(WHITE, 'zigzag', a + i * step, za, a + (i + 1) * step, zb, 0.1);
        }
      };
      for (const [a, b] of [[c0 - giveWay - zz, c0 - giveWay - 0.3], [c1 + giveWay + 0.3, c1 + giveWay + zz]]) {
        zig(near + 0.25, 1, a, b);
        zig(far - 0.25, -1, a, b);
        zig(mid - 0.15, 1, a, b);
      }
      // Double yellow lines along both kerbs, broken for the crossing and its
      // zig-zags and around parked cars.
      for (const [z, s] of [[near, 1], [far, -1]]) {
        for (const off of [0.15, 0.35]) {
          const zc = z + s * off;
          for (const [a, b] of cutRange(x0, x1, [...zigCut, ...carCuts(zc)])) P.rect(YELLOW, 'yellow', a, b, zc - 0.05, zc + 0.05);
        }
      }
      if (id === '2020s') {
        // SLOW in each lane, 2 m before the zig-zags, read by the driver
        // coming up to it: letters 2.4 m long, as wide as fits between the
        // yellow lines and the centre line.
        const word = (cx, z0, z1, dir) => {
          const L = 2.4; // letter length along the road
          const W = Math.min(0.62, (z1 - z0) / 4.75); // letter width across the lane
          const gap = 0.25 * W;
          const span = 4 * W + 3 * gap;
          'SLOW'.split('').forEach((ch, i) => {
            // u runs left to right as the driver sees it: +z driving +x, -z driving -x.
            const left = (z0 + z1) / 2 - dir * (span / 2) + dir * i * (W + gap);
            for (const [u0, v0, u1, v1] of LETTERS[ch]) {
              const za = left + dir * u0 * W;
              const zb = left + dir * u1 * W;
              const xa = cx + dir * (v0 - 0.5) * L;
              const xb = cx + dir * (v1 - 0.5) * L;
              P.rect(WHITE, 'slow', Math.min(xa, xb), Math.max(xa, xb), Math.min(za, zb), Math.max(za, zb));
            }
          });
        };
        // Near lane traffic goes +x (keeping left, the driver's right is +z);
        // the far lane goes -x. Between the inner yellow line and the centre.
        word(c0 - giveWay - zz - 3.2, near + 0.5, mid - 0.15, 1);
        word(c1 + giveWay + zz + 3.2, mid + 0.15, far - 0.5, -1);
      }
    }
    const group = new THREE.Group();
    group.name = `markings ${id}`;
    const mats = {};
    for (const colour of [WHITE, YELLOW, RUT]) {
      const m = toonUnique(colour, { outline: false, transparent: true });
      m.alphaMap = worn();
      m.depthWrite = false;
      m.polygonOffset = true;
      m.polygonOffsetFactor = -2;
      m.polygonOffsetUnits = -4;
      m.userData.base = colour === RUT ? 0.4 : colour === YELLOW ? 0.92 : 0.9;
      mats[colour] = m;
    }
    P.build(group, mats);
    group.visible = false;
    root.add(group);
    const e = { id, group, mats, plan: P.pieces, k: 0, from: 0, to: 0, t: FADE };
    eras.set(id, e);
    return e;
  }

  function apply(e) {
    const k = easeInOut(e.t / FADE);
    const o = e.from + (e.to - e.from) * k;
    e.k = o;
    e.group.visible = o * master > 0.002;
    for (const m of Object.values(e.mats)) m.opacity = m.userData.base * o * master;
  }

  function setEra(id, { instant = false } = {}) {
    const e = eras.get(id) || build(id);
    if (shown && shown !== e) {
      shown.from = shown.k;
      shown.to = 0;
      shown.t = instant ? FADE : 0;
      if (!leaving.includes(shown)) leaving.push(shown);
      apply(shown);
    }
    const i = leaving.indexOf(e);
    if (i >= 0) leaving.splice(i, 1);
    e.from = e === shown ? e.k : instant ? 1 : e.k;
    e.to = 1;
    e.t = instant ? FADE : 0;
    shown = e;
    apply(e);
  }

  function step(e, dt) {
    if (!e || e.t >= FADE) return;
    e.t = Math.min(FADE, e.t + dt);
    apply(e);
  }
  // No allocation per frame.
  function update(dt) {
    step(shown, dt);
    for (let i = leaving.length - 1; i >= 0; i--) {
      step(leaving[i], dt);
      if (leaving[i].t >= FADE) leaving.splice(i, 1);
    }
  }

  return {
    root,
    setEra,
    update,
    // 0..1 over everything (the street's grow-in fades the paint in last).
    set opacity(v) {
      if (v === master) return;
      master = v;
      for (const e of eras.values()) apply(e);
    },
    get opacity() {
      return master;
    },
    // The painted pieces for an era (built on demand), for the self-check.
    plan(id) {
      return (eras.get(id) || build(id)).plan;
    },
    dispose() {
      for (const e of eras.values()) {
        e.group.traverse((o) => o.geometry?.dispose());
        Object.values(e.mats).forEach((m) => m.dispose());
      }
      root.removeFromParent();
    },
  };
}
