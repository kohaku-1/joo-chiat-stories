// Street and home props for Koon Seng Road, plus the small geometry kit that
// vehicles.js shares. Every factory returns { root, update?(dt, t), dispose() }
// with root on the ground at the footprint centre, facing +z, unless noted.
//
// Geometry is built once per kind and cached (merged per colour), so a street
// full of lamps costs a few draw calls each and no extra memory.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, toonUnique, flat, blobShadow, canvasTexture, easeOut } from './toon.js';

// ---------------------------------------------------------------------------
// Geometry kit (also used by vehicles.js)

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = V(0, 1, 0);

function place(g, { at, rot, scale } = {}) {
  if (!at && !rot && scale === undefined) return g;
  _q.setFromEuler(_e.set(...(rot || [0, 0, 0])));
  if (Array.isArray(scale)) _s.set(...scale);
  else _s.setScalar(scale ?? 1);
  return g.applyMatrix4(_m.compose(_p.set(...(at || [0, 0, 0])), _q, _s));
}

// Narrow the top of a shape centred on x = z = 0: at y1 it is scaled by x / z
// and pushed by shift along z. Used for sloped windscreens and tapered posts.
// Normals are mapped with the Jacobian's cofactor so shading stays correct.
function taper(g, { y0, y1, x = 1, z = 1, shift = 0 }) {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const H = y1 - y0;
  const dx = (x - 1) / H;
  const dz = (z - 1) / H;
  const ds = shift / H;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const u = py - y0;
    const a = 1 + dx * u;
    const d = 1 + dz * u;
    const b = px * dx;
    const c = pz * dz + ds;
    pos.setXYZ(i, px * a, py, pz * d + ds * u);
    const nx = nor.getX(i);
    const ny = nor.getY(i);
    const nz = nor.getZ(i);
    _p.set(d * nx, -b * d * nx + a * d * ny - a * c * nz, a * nz).normalize();
    nor.setXYZ(i, _p.x, _p.y, _p.z);
  }
  return g;
}

// Box with flat faces joined by one chamfer strip per edge and a triangle per
// corner (44 triangles, a third of RoundedBoxGeometry's lowest setting). Each
// corner position appears once, so outlines have no cracks.
function chamferBox(w, h, d, r) {
  const a = [w / 2, h / 2, d / 2];
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const ids = new Map();
  const vert = (k, s, sg) => {
    const key = `${k}${s}${sg.map((x, j) => (j === k ? 0 : x)).join('')}`;
    if (ids.has(key)) return ids.get(key);
    const p = [0, 1, 2].map((j) => (j === k ? s * a[j] : sg[j] * (a[j] - r)));
    pos.push(...p);
    nor.push(...[0, 1, 2].map((j) => (j === k ? s : 0)));
    const [u, v] = [0, 1, 2].filter((j) => j !== k);
    uv.push(0.5 + p[u] / (2 * a[u]), 0.5 + p[v] / (2 * a[v]));
    ids.set(key, pos.length / 3 - 1);
    return pos.length / 3 - 1;
  };
  const P = (i) => _p.fromArray(pos, i * 3).clone();
  // Winding from the outward direction (the box is convex around the origin).
  const tri = (i, j, l) => {
    const A = P(i);
    const n = P(j).sub(A).cross(P(l).sub(A));
    if (n.dot(A.add(P(j)).add(P(l))) < 0) idx.push(i, l, j);
    else idx.push(i, j, l);
  };
  const quad = (i, j, l, m) => {
    tri(i, j, l);
    tri(i, l, m);
  };
  const S = [-1, 1];
  for (let k = 0; k < 3; k++) {
    const [u, v] = [0, 1, 2].filter((j) => j !== k);
    for (const s of S) {
      const c = (su, sv) => vert(k, s, [0, 1, 2].map((j) => (j === u ? su : j === v ? sv : 0)));
      quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1));
    }
  }
  for (let k = 0; k < 3; k++) {
    for (let j = k + 1; j < 3; j++) {
      for (const s of S) {
        for (const t of S) {
          const sg = (sm) => [0, 1, 2].map((q) => (q === k ? s : q === j ? t : sm));
          quad(vert(k, s, sg(-1)), vert(k, s, sg(1)), vert(j, t, sg(1)), vert(j, t, sg(-1)));
        }
      }
    }
  }
  for (const x of S) for (const y of S) for (const z of S) tri(vert(0, x, [0, y, z]), vert(1, y, [x, 0, z]), vert(2, z, [x, y, 0]));
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

// Rounded box. o: { r, seg, at, rot, scale, taper: { x, z, shift } }
// seg 1 (default) is a chamfered box; seg 2+ a true RoundedBoxGeometry for
// big curved bodies.
function box(w, h, d, o = {}) {
  const lim = Math.min(w, h, d) / 2 - 1e-4;
  const r = Math.min(o.r ?? Math.min(w, h, d) * 0.2, lim);
  const g = (o.seg ?? 1) > 1 ? new RoundedBoxGeometry(w, h, d, o.seg, r) : chamferBox(w, h, d, r);
  if (o.taper) taper(g, { y0: -h / 2, y1: h / 2, ...o.taper });
  return place(g, o);
}

function cyl(rt, rb, h, o = {}) {
  return place(new THREE.CylinderGeometry(rt, rb, h, o.seg ?? 10, 1, Boolean(o.open), o.t0 ?? 0, o.tl ?? Math.PI * 2), o);
}

function ball(r, o = {}) {
  return place(new THREE.SphereGeometry(r, o.ws ?? 8, o.hs ?? 6, o.p0 ?? 0, o.pl ?? Math.PI * 2, o.t0 ?? 0, o.tl ?? Math.PI), o);
}

// Torus; o.arc for a partial ring (starts on +x of its own plane, axis z).
function ring(R, tube, o = {}) {
  return place(new THREE.TorusGeometry(R, tube, o.rs ?? 5, o.ts ?? 18, o.arc ?? Math.PI * 2), o);
}

// Lathe around y from [radius, y] pairs.
function lathe(pts, o = {}) {
  return place(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), o.seg ?? 12), o);
}

// Capsule (or open tube with o.open) from point a to point b.
function rod(a, b, r, o = {}) {
  const A = V(...a);
  const B = V(...b);
  const len = A.distanceTo(B);
  // Thin rods read as round with five sides.
  const seg = o.seg ?? (r < 0.02 ? 5 : 6);
  const g = o.open ? new THREE.CylinderGeometry(r, r, len, seg, 1, true) : new THREE.CapsuleGeometry(r, len, 1, seg);
  _q.setFromUnitVectors(UP, B.clone().sub(A).normalize());
  return g.applyMatrix4(_m.compose(A.add(B).multiplyScalar(0.5), _q, _s.setScalar(1)));
}

const GEO = new Map();

// Builds a kind once: fn(add) files geometries under a role, which is either a
// colour or a name looked up in mats (a colour string or a material). Each
// role becomes one merged mesh. Later calls reuse the cached geometry.
function assemble(key, fn, mats = {}) {
  let parts = GEO.get(key);
  if (!parts) {
    const acc = new Map();
    fn((role, ...gs) => {
      if (!acc.has(role)) acc.set(role, []);
      acc.get(role).push(...gs);
    });
    parts = [...acc].map(([role, gs]) => {
      // RoundedBoxGeometry is non-indexed, so everything is merged non-indexed.
      const list = gs.map((x) => (x.index ? x.toNonIndexed() : x));
      const g = mergeGeometries(list);
      if (!g) throw new Error(`props: cannot merge ${key}/${role}`);
      new Set([...gs, ...list]).forEach((x) => x.dispose());
      return [role, g];
    });
    GEO.set(key, parts);
  }
  const group = new THREE.Group();
  for (const [role, g] of parts) {
    const m = mats[role] ?? role;
    group.add(new THREE.Mesh(g, typeof m === 'string' ? toon(m) : m));
  }
  return group;
}

// Small deterministic random from a seed.
function rng(seed = 1) {
  let s = (Math.abs(Math.floor(seed)) * 2654435761 + 1013904223) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

// Disposes what one instance owns. Cached geometry and shared materials stay.
function disposer(root, extra = []) {
  return () => {
    root.removeFromParent();
    for (const x of extra) x?.dispose?.();
  };
}

export const kit = { V, box, cyl, ball, ring, lathe, rod, taper, assemble, rng, disposer };

// ---------------------------------------------------------------------------
// Palette

const WOOD = '#A9713F';
const WOOD_D = '#6E4428';
const BAMBOO = '#CDB46A';
const BAMBOO_D = '#A88C45';
const IRON = '#3D4447';
const BRASS = '#C9A24A';
const RED = '#C8423A';
const LEAF = '#58A34E';
const LEAF_D = '#3E8443';
const BARK = '#7A6455';
const GLOW = '#FFE7A3';
const INK_D = '#2B2226';

// ---------------------------------------------------------------------------
// Soft particles: camera-facing quads in one mesh, billboarded in the vertex
// shader so update() needs no camera. A normal attribute is present only so
// OutlineEffect treats the mesh as compatible and skips it (instead of drawing
// it a second time in the outline pass).

let softTex = null;
function softTexture() {
  softTex ||= canvasTexture(
    (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.45, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    64,
    64,
  );
  return softTex;
}

function particles(max, { additive = false } = {}) {
  const n = max * 4;
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const col = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const size = new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage);
  const corner = new Float32Array(n * 2);
  const index = [];
  for (let i = 0; i < max; i++) {
    corner.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8);
    const v = i * 4;
    index.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  g.setIndex(index);
  g.setAttribute('position', pos);
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(corner.map((c) => (c + 1) / 2), 2));
  g.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
  g.setAttribute('psize', size);
  g.setAttribute('color', col);
  const mat = flat('#ffffff', {
    map: softTexture(),
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 corner;\nattribute float psize;')
      .replace(
        '#include <project_vertex>',
        'vec4 mvPosition = modelViewMatrix * vec4( transformed, 1.0 );\nmvPosition.xy += corner * psize * length( modelMatrix[ 0 ].xyz );\ngl_Position = projectionMatrix * mvPosition;',
      );
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  const live = [];
  return {
    mesh,
    get count() {
      return live.length;
    },
    // p: { x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav, drag }
    spawn(p) {
      if (live.length < max) live.push({ age: 0, grav: 0, drag: 0, ...p });
    },
    step(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const q = live[i];
        q.age += dt;
        if (q.age >= q.life) {
          live.splice(i, 1);
          continue;
        }
        const k = Math.max(0, 1 - q.drag * dt);
        q.vx *= k;
        q.vz *= k;
        q.vy = q.vy * k + q.grav * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.z += q.vz * dt;
      }
      for (let i = 0; i < max; i++) {
        const q = live[i];
        const u = q ? q.age / q.life : 0;
        // Quick fade in, long fade out.
        const a = q ? q.a * Math.min(1, u / 0.15) * (1 - u) ** 1.5 : 0;
        const s = q ? q.s0 + (q.s1 - q.s0) * (1 - (1 - u) ** 2) : 0;
        for (let k = 0; k < 4; k++) {
          const v = i * 4 + k;
          if (q) {
            pos.setXYZ(v, q.x, q.y, q.z);
            col.setXYZW(v, q.r, q.g, q.b, a);
          }
          size.setX(v, s);
        }
      }
      pos.needsUpdate = col.needsUpdate = size.needsUpdate = true;
    },
    clear() {
      live.length = 0;
    },
    dispose() {
      g.dispose();
      mat.dispose();
    },
  };
}

// Rising soft puffs for stoves, pots and carts. Origin = where steam leaves.
export function steam({ rate = 1 } = {}) {
  const root = new THREE.Group();
  const per = 3.5 * rate;
  const fx = particles(Math.ceil(per * 2.6) + 2);
  root.add(fx.mesh);
  const rand = rng(Math.random() * 1e6);
  let due = 0;
  return {
    root,
    update(dt, t) {
      due += dt * per;
      while (due >= 1) {
        due -= 1;
        fx.spawn({
          x: (rand() - 0.5) * 0.08,
          y: 0.02,
          z: (rand() - 0.5) * 0.08,
          vx: 0.06 * Math.sin(t * 0.7) + (rand() - 0.5) * 0.05,
          vy: 0.32 + rand() * 0.12,
          vz: (rand() - 0.5) * 0.05,
          life: 2 + rand() * 0.6,
          s0: 0.05,
          s1: 0.3 + rand() * 0.1,
          r: 1,
          g: 1,
          b: 1,
          a: 0.62,
          drag: 0.4,
        });
      }
      fx.step(dt);
    },
    dispose: disposer(root, [fx]),
  };
}

// ---------------------------------------------------------------------------
// Street lamps, one per era (eras.js: lamps).

export function streetLamp({ style = 'modern' } = {}) {
  let root;
  if (style === 'lantern') {
    // 1930s: short cast-iron post with a four-sided glass lantern.
    root = assemble('lamp:lantern', (add) => {
      add('#2F4A3F',
        lathe([[0, 0], [0.16, 0], [0.16, 0.08], [0.11, 0.14], [0.07, 0.3], [0.055, 0.5], [0.05, 2.3], [0.08, 2.36], [0.08, 2.42], [0, 2.42]], { seg: 10 }),
        rod([0, 2.4, 0], [0, 2.46, 0], 0.03),
        box(0.42, 0.06, 0.42, { at: [0, 2.46, 0] }),
        box(0.46, 0.12, 0.46, { at: [0, 3.04, 0], taper: { x: 0.45, z: 0.45 } }),
        cyl(0.04, 0.07, 0.12, { at: [0, 3.16, 0], seg: 8 }),
        ball(0.045, { at: [0, 3.26, 0], ws: 8, hs: 6 }),
      );
      // Thin frame posts at the lantern corners.
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add('#2F4A3F', rod([x * 0.17, 2.48, z * 0.17], [x * 0.2, 3.0, z * 0.2], 0.012, { seg: 4 }));
      add('glass', box(0.36, 0.5, 0.36, { at: [0, 2.74, 0], taper: { x: 1.2, z: 1.2 } }));
      add(GLOW, ball(0.07, { at: [0, 2.74, 0] }));
    }, { glass: toon('#FFF3C8', { transparent: true, opacity: 0.55 }) });
  } else if (style === 'pole') {
    // 1950s-60s: tall timber pole with a crossbar and an enamel shade lamp.
    root = assemble('lamp:pole', (add) => {
      add('#8A6A4C', cyl(0.085, 0.12, 7.4, { at: [0, 3.7, 0], seg: 9 }), box(1.6, 0.1, 0.1, { at: [0, 6.9, 0] }));
      add('#6A4E36', rod([-0.6, 6.9, 0.02], [0, 6.2, 0.02], 0.025), rod([0.6, 6.9, 0.02], [0, 6.2, 0.02], 0.025));
      for (const x of [-0.72, -0.4, 0.4, 0.72]) add('#F1EDE4', cyl(0.03, 0.035, 0.1, { at: [x, 7.0, 0], seg: 6 }));
      // Bracket arm out towards the road with a hanging shade.
      add(IRON, rod([0, 5.6, 0.05], [0, 5.75, 1.05], 0.025), rod([0, 5.3, 0.05], [0, 5.72, 0.7], 0.018), rod([0, 5.75, 1.05], [0, 5.55, 1.08], 0.012));
      add('#2F5C4A', lathe([[0.03, 0.09], [0.05, 0.08], [0.2, -0.02], [0.22, -0.02], [0.2, 0], [0.06, 0.1], [0.03, 0.12]], { seg: 12, at: [0, 5.42, 1.08] }));
      add(GLOW, ball(0.07, { at: [0, 5.38, 1.08] }));
    });
  } else if (style === 'sodium') {
    // 1980s-90s: tapered galvanised pole, curved arm, orange sodium head.
    root = assemble('lamp:sodium', (add) => {
      add('#9AA3A6', cyl(0.06, 0.11, 7.6, { at: [0, 3.8, 0], seg: 10 }), cyl(0.15, 0.16, 0.5, { at: [0, 0.25, 0], seg: 10 }));
      const arc = [];
      for (let i = 0; i <= 5; i++) {
        const a = (i / 5) * Math.PI * 0.5;
        arc.push([0, 7.4 + Math.sin(a) * 0.5, (1 - Math.cos(a)) * 0.5 + (i / 5) * 0.9]);
      }
      for (let i = 0; i < arc.length - 1; i++) add('#9AA3A6', rod(arc[i], arc[i + 1], 0.045));
      add('#8E9699', box(0.34, 0.16, 0.75, { at: [0, 7.9, 1.75], r: 0.07, seg: 2, taper: { x: 0.8, z: 0.9 } }));
      add('#FFB547', box(0.26, 0.05, 0.55, { at: [0, 7.83, 1.78], r: 0.02 }));
    }, { '#FFB547': flat('#FFB547') });
  } else {
    // 2020s: slim grey pole, flat LED head.
    root = assemble('lamp:modern', (add) => {
      add('#7B8287', cyl(0.05, 0.075, 7.2, { at: [0, 3.6, 0], seg: 10 }), rod([0, 7.1, 0], [0, 7.35, 1.2], 0.035));
      add('#5E6569', box(0.26, 0.07, 0.62, { at: [0, 7.38, 1.4], r: 0.03, rot: [-0.12, 0, 0] }));
      add('#F4FAFF', box(0.2, 0.02, 0.48, { at: [0, 7.34, 1.41], r: 0.008, rot: [-0.12, 0, 0] }));
    }, { '#F4FAFF': flat('#F4FAFF') });
  }
  root.add(blobShadow(0.3, 0.3));
  return { root, dispose: disposer(root) };
}

// Oriented cone frustum from a (radius ra) to b (radius rb).
function cone(a, b, ra, rb, o = {}) {
  const A = V(...a);
  const B = V(...b);
  const g = new THREE.CylinderGeometry(rb, ra, A.distanceTo(B), o.seg ?? 8, 1, Boolean(o.open));
  _q.setFromUnitVectors(UP, B.clone().sub(A).normalize());
  return g.applyMatrix4(_m.compose(A.add(B).multiplyScalar(0.5), _q, _s.setScalar(1)));
}

// Material for cut-out cards (leaves, clothes, flags): alpha-tested, two-sided,
// no ink outline (a flat card has no silhouette to outline).
function cutout(map) {
  const m = toon('#ffffff', { map, side: THREE.DoubleSide, outline: false });
  m.alphaTest = 0.5;
  return m;
}

// Gentle wind: a small sway with two frequencies so it never looks looped.
const wind = (t, ph, a = 1) => a * (Math.sin(t * 1.1 + ph) * 0.7 + Math.sin(t * 2.3 + ph * 1.7) * 0.3);

// ---------------------------------------------------------------------------
// Hanging things. These hang from their origin (the hook) down along -y.

let lanternTex = null;
function lanternTexture() {
  lanternTex ||= canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#D9372C';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#A9241E';
    for (let i = 0; i < 12; i++) ctx.fillRect((i * w) / 12, 0, 3, h);
    ctx.fillStyle = '#E8B93E';
    ctx.fillRect(0, h * 0.12, w, 4);
    ctx.fillRect(0, h * 0.84, w, 4);
  }, 128, 64);
  return lanternTex;
}

export function redLantern() {
  const root = new THREE.Group();
  const swing = assemble('redLantern', (add) => {
    add('#5A2420', rod([0, 0, 0], [0, -0.17, 0], 0.006, { open: true, seg: 4 }));
    add(BRASS, cyl(0.07, 0.085, 0.05, { at: [0, -0.2, 0], seg: 10 }), cyl(0.085, 0.07, 0.05, { at: [0, -0.64, 0], seg: 10 }), ball(0.025, { at: [0, -0.69, 0] }));
    add('body', lathe([[0.08, -0.62], [0.16, -0.59], [0.21, -0.52], [0.228, -0.42], [0.21, -0.32], [0.16, -0.25], [0.08, -0.22]], { seg: 12 }));
    add(RED, cone([0, -0.71, 0], [0, -0.92, 0], 0.012, 0.045, { seg: 8 }));
  }, { body: toon('#ffffff', { map: lanternTexture() }) });
  root.add(swing);
  const ph = Math.random() * 6;
  return {
    root,
    update(dt, t) {
      swing.rotation.z = wind(t, ph, 0.05);
      swing.rotation.x = wind(t * 0.8, ph + 2, 0.035);
    },
    dispose: disposer(root),
  };
}

// Bamboo bird cage with a songbird that hops along its perch now and then.
export function birdcage() {
  const root = new THREE.Group();
  const swing = assemble('birdcage', (add) => {
    const R = 0.16;
    const yb = -0.31;
    add(BAMBOO_D, ring(0.025, 0.005, { at: [0, -0.025, 0], rs: 3, ts: 8 }), rod([0, -0.05, 0], [0, -0.13, 0], 0.005, { open: true, seg: 4 }), ball(0.02, { at: [0, -0.14, 0] }));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      add(BAMBOO, ring(R, 0.005, { arc: Math.PI / 2, rot: [0, a, 0], at: [0, yb, 0], rs: 3, ts: 4 }));
      add(BAMBOO, rod([R * Math.cos(a), -0.56, -R * Math.sin(a)], [R * Math.cos(a), yb, -R * Math.sin(a)], 0.005, { open: true, seg: 3 }));
    }
    add(BAMBOO_D, ring(R, 0.008, { rot: [Math.PI / 2, 0, 0], at: [0, yb, 0], rs: 3, ts: 16 }), ring(R, 0.008, { rot: [Math.PI / 2, 0, 0], at: [0, -0.45, 0], rs: 3, ts: 16 }));
    add(WOOD_D, lathe([[0, -0.6], [0.17, -0.6], [0.18, -0.57], [0.17, -0.55], [0, -0.55]], { seg: 14 }), rod([-0.15, -0.48, 0], [0.15, -0.48, 0], 0.007, { seg: 4 }));
    add('#F2F0E6', cyl(0.025, 0.02, 0.03, { at: [0.11, -0.535, 0.06], seg: 8 }));
  });
  root.add(swing);
  const bird = assemble('bird', (add) => {
    add('#F2C14E', ball(0.028, { scale: [0.85, 0.9, 1.25], at: [0, 0.03, 0] }), ball(0.019, { at: [0, 0.065, 0.025] }));
    add('#5B7F3A', box(0.02, 0.008, 0.05, { at: [0, 0.025, -0.045], rot: [-0.5, 0, 0], r: 0.003 }));
    add('#E8833A', cone([0, 0.065, 0.04], [0, 0.062, 0.056], 0.006, 0.001, { seg: 4 }));
    add(INK_D, ball(0.004, { at: [0.012, 0.072, 0.033], ws: 4, hs: 3 }), ball(0.004, { at: [-0.012, 0.072, 0.033], ws: 4, hs: 3 }));
  });
  bird.position.set(-0.06, -0.48, 0);
  swing.add(bird);
  let from = -0.06;
  let next = 1.5 + Math.random() * 2;
  let hop = -1;
  return {
    root,
    update(dt, t) {
      next -= dt;
      if (hop < 0 && next <= 0) {
        hop = 0;
        from = bird.position.x;
      }
      if (hop >= 0) {
        hop = Math.min(1, hop + dt / 0.32);
        const to = from < 0 ? 0.06 : -0.06;
        bird.position.x = from + (to - from) * easeOut(hop);
        bird.position.y = -0.48 + 0.045 * Math.sin(Math.PI * hop);
        swing.rotation.z = -0.03 * Math.sin(Math.PI * hop) * Math.sign(to);
        if (hop >= 1) {
          hop = -1;
          next = 1.8 + Math.random() * 2.5;
        }
      } else {
        // Between hops the bird looks about.
        bird.rotation.y = 0.5 * Math.sin(Math.floor(t * 1.3) * 2.1);
        swing.rotation.z *= 0.9;
      }
    },
    dispose: disposer(root),
  };
}

// Bamboo laundry pole poking out of a window, as Singapore homes still do.
// Origin is the wall end of the pole; the pole runs 2 m along +z.
const CLOTHES = {
  baju: { w: 0.62, h: 0.62, draw(ctx, w, h, c) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, w, h * 0.32);
    ctx.fillRect(w * 0.24, 0, w * 0.52, h);
    ctx.fillStyle = c[1];
    ctx.fillRect(w * 0.49, h * 0.06, w * 0.02, h * 0.94);
    for (let i = 0; i < 4; i++) ctx.fillRect(w * 0.47, h * (0.22 + i * 0.18), w * 0.06, h * 0.03);
  } },
  sarong: { w: 0.5, h: 0.9, draw(ctx, w, h, c) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = c[1];
    ctx.fillRect(0, 0, w, h * 0.08);
    ctx.fillRect(0, h * 0.9, w, h * 0.1);
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 4; x++) {
        const cx = (x + 0.5 + (y % 2) * 0.5) * (w / 4);
        const cy = h * (0.16 + y * 0.13);
        ctx.fillStyle = c[1];
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = c[2];
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } },
  samfoo: { w: 0.46, h: 0.78, draw(ctx, w, h, c) {
    ctx.fillStyle = c[0];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w * 0.98, h);
    ctx.lineTo(w * 0.56, h);
    ctx.lineTo(w * 0.5, h * 0.36);
    ctx.lineTo(w * 0.44, h);
    ctx.lineTo(w * 0.02, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = c[1];
    ctx.fillRect(0, 0, w, h * 0.06);
  } },
  towel: { w: 0.38, h: 0.6, draw(ctx, w, h, c) {
    ctx.fillStyle = c[0];
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = c[1];
    for (const y of [0.1, 0.16, 0.82, 0.88]) ctx.fillRect(0, h * y, w, h * 0.035);
  } },
};
const CLOTH_COLOURS = [
  ['#F7F4EA', '#C9D3DA', '#E8B93E'],
  ['#3B6FB6', '#F2C14E', '#E25C7A'],
  ['#E25C7A', '#2E8C7E', '#F7F4EA'],
  ['#2E8C7E', '#F2C14E', '#C8423A'],
  ['#F2C14E', '#C8423A', '#3B6FB6'],
  ['#9CC6EC', '#F7F4EA', '#3B6FB6'],
  ['#2B2A2E', '#6E6A70', '#C8423A'],
];
const clothTex = new Map();
function clothTexture(kind, ci) {
  const key = `${kind}:${ci}`;
  if (!clothTex.has(key)) clothTex.set(key, canvasTexture((ctx, w, h) => CLOTHES[kind].draw(ctx, w, h, CLOTH_COLOURS[ci]), 128, 128));
  return clothTex.get(key);
}

export function laundryPole({ seed = 1 } = {}) {
  const root = new THREE.Group();
  root.add(assemble('laundryPole', (add) => {
    add(BAMBOO, rod([0, 0, -0.05], [0, 0, 2.0], 0.022, { seg: 6 }));
    for (let z = 0.3; z < 2; z += 0.42) add(BAMBOO_D, cyl(0.026, 0.026, 0.025, { rot: [Math.PI / 2, 0, 0], at: [0, 0, z], seg: 6 }));
  }));
  const rand = rng(seed * 7 + 3);
  // Three different garments in three different colours.
  const kinds = Object.keys(CLOTHES).sort(() => rand() - 0.5);
  const c0 = Math.floor(rand() * CLOTH_COLOURS.length);
  const used = [];
  const cloths = [];
  let z = 0.25;
  for (let i = 0; i < 3; i++) {
    const kind = kinds[i];
    const ci = (c0 + i * 3) % CLOTH_COLOURS.length;
    const { w, h } = CLOTHES[kind];
    const g = new THREE.PlaneGeometry(w, h, 4, 3);
    g.rotateY(Math.PI / 2);
    g.translate(0, -h / 2 + 0.01, z + w / 2);
    z += w + 0.08;
    const mesh = new THREE.Mesh(g, cutout(clothTexture(kind, ci)));
    root.add(mesh);
    used.push(g);
    cloths.push({ g, base: Float32Array.from(g.attributes.position.array), h, ph: rand() * 6 });
  }
  return {
    root,
    update(dt, t) {
      for (const c of cloths) {
        const pos = c.g.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const y = c.base[i * 3 + 1];
          const zz = c.base[i * 3 + 2];
          const d = -y / c.h;
          pos.setX(i, d * (0.07 * Math.sin(t * 2.6 + zz * 5 + c.ph) + 0.05 * wind(t, c.ph)));
        }
        pos.needsUpdate = true;
        c.g.computeVertexNormals();
      }
    },
    dispose: disposer(root, used),
  };
}

// ---------------------------------------------------------------------------
// Trees and plants.

// Frangipani: stubby forking grey branches, rosettes of broad leaves and
// cream flowers at the tips.
export function frangipani() {
  const root = assemble('frangipani', (add) => {
    const rand = rng(11);
    const tips = [];
    const grow = (p, dir, r, len, depth) => {
      const q = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
      add(BARK, rod(p, q, r, { seg: 5 }));
      if (depth === 0) {
        tips.push(q);
        return;
      }
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + rand() * 0.6 + depth * 1.3;
        const spread = depth === 2 ? 0.95 : 0.6;
        const d = V(dir[0] + Math.cos(a) * spread, dir[1], dir[2] + Math.sin(a) * spread).normalize();
        grow(q, d.toArray(), r * 0.7, len * (depth === 2 ? 0.95 : 0.6), depth - 1);
      }
    };
    grow([0, 0, 0], [0.04, 1, 0], 0.11, 1.15, 2);
    for (const [x, y, z] of tips) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rand();
        // A 4-sided stretched sphere reads as a leaf with a midrib. Tilt
        // first, then turn outward.
        const g = ball(0.11, { ws: 4, hs: 3, scale: [0.85, 0.12, 2.2] });
        g.translate(0, 0, 0.2).rotateX(-0.45 - rand() * 0.3).rotateY(a).translate(x, y + 0.03, z);
        add(i % 2 ? LEAF : LEAF_D, g);
      }
      add('#FBF6E6', ball(0.07, { ws: 5, hs: 3, scale: [1, 0.6, 1], at: [x, y + 0.13, z] }));
      add('#F2C94C', ball(0.03, { ws: 4, hs: 2, at: [x, y + 0.17, z] }));
    }
  });
  root.add(blobShadow(1.3, 1.3));
  return { root, dispose: disposer(root) };
}

// Coconut palm: leaning ringed trunk, a crown of feathery fronds.
let frondTex = null;
function frondTexture() {
  frondTex ||= canvasTexture((ctx, w, h) => {
    // Separate leaflets with gaps between them, so the frond reads as
    // feathery rather than as one solid leaf.
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    let k = 0;
    for (let y = h + 20; y > 0; y -= 12, k++) {
      ctx.strokeStyle = k % 2 ? '#5FA84E' : '#4A9142';
      const reach = 0.82 + 0.18 * Math.sin(k * 2.7);
      ctx.beginPath();
      ctx.moveTo(w / 2 - (w / 2) * reach, y - 36 * reach);
      ctx.lineTo(w / 2, y);
      ctx.lineTo(w / 2 + (w / 2) * reach, y - 36 * reach);
      ctx.stroke();
    }
    ctx.fillStyle = '#8A8A3A';
    ctx.fillRect(w / 2 - 4, 0, 8, h);
  }, 64, 256);
  return frondTex;
}

// One frond along +z: a folded ribbon (edges lower than the spine) that rises
// a little then droops. u runs across the frond, v from base to tip.
function frond(L, droop) {
  const N = 7;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const z = L * s;
    const y = L * (0.32 * s - droop * s * s);
    const w = 0.55 * Math.sin(Math.PI * Math.min(1, s * 1.08)) ** 0.7;
    pos.push(-w, y - w * 0.5, z, 0, y, z, w, y - w * 0.5, z);
    uv.push(0, s, 0.5, s, 1, s);
    if (i) {
      const a = (i - 1) * 3;
      const b = i * 3;
      idx.push(a, a + 1, b + 1, a, b + 1, b, a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(idx);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export function coconutPalm() {
  const root = new THREE.Group();
  const H = 7.2;
  const pt = (s) => [0.9 * s * s, H * s, 0.35 * s * s];
  const top = pt(1);
  root.add(assemble('palm:trunk', (add) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = pt(i / n);
      const b = pt((i + 1) / n);
      const ra = 0.2 - 0.07 * (i / n);
      const rb = 0.2 - 0.07 * ((i + 1) / n);
      add('#9C8670', cone(a, b, ra, rb, { seg: 8 }));
      add('#7E6A57', cone([b[0], b[1] - 0.04, b[2]], [b[0], b[1] + 0.04, b[2]], rb + 0.015, rb + 0.015, { seg: 8 }));
    }
    add('#9C8670', cone([0, 0, 0], [0, 0.4, 0], 0.3, 0.2, { seg: 8 }));
    add('#6E8A3A', ball(0.26, { at: [top[0], top[1] + 0.05, top[2]], scale: [1, 0.8, 1] }));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(i % 2 ? '#7A8F3A' : '#8E9A42', ball(0.12, { at: [top[0] + Math.cos(a) * 0.2, top[1] - 0.2, top[2] + Math.sin(a) * 0.2] }));
    }
  }));
  const crown = assemble('palm:crown', (add) => {
    for (let i = 0; i < 11; i++) {
      const upper = i < 7;
      const g = frond(upper ? 3 : 2.6, upper ? 0.75 : 1.1);
      const a = (i / (upper ? 7 : 4)) * Math.PI * 2 + (upper ? 0 : 0.4);
      g.rotateY(a);
      add('frond', g);
    }
  }, { frond: cutout(frondTexture()) });
  crown.position.set(...top);
  root.add(crown);
  root.add(blobShadow(1.4, 1.4));
  const ph = Math.random() * 6;
  return {
    root,
    update(dt, t) {
      crown.rotation.z = wind(t * 0.7, ph, 0.04);
      crown.rotation.x = wind(t * 0.6, ph + 1, 0.03);
    },
    dispose: disposer(root),
  };
}

// Banyan: thick fluted trunk, wide spreading canopy, aerial roots hanging down.
export function banyan() {
  const root = assemble('banyan', (add) => {
    const rand = rng(5);
    add(BARK, lathe([[0, 0], [1.05, 0], [0.8, 0.25], [0.66, 0.8], [0.58, 2], [0.6, 3], [0.5, 3.6], [0, 3.6]], { seg: 10 }));
    for (const [x, z] of [[1.4, 0.6], [-1.2, -0.9]]) add(BARK, lathe([[0, 0], [0.32, 0], [0.2, 0.3], [0.16, 2.6], [0, 2.6]], { seg: 7, at: [x, 0, z] }));
    const ends = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + rand() * 0.5;
      const rr = 3.4 + rand() * 1.4;
      const end = [Math.cos(a) * rr, 4.6 + rand() * 1.2, Math.sin(a) * rr];
      add(BARK, cone([0, 3.1, 0], end, 0.32, 0.12, { seg: 6 }));
      ends.push(end);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rand() * 0.4;
      const rr = i % 3 === 0 ? 1.2 : 3.2 + rand() * 1.6;
      const at = [Math.cos(a) * rr, 6.3 + rand() * 1.4 + (rr < 2 ? 1.2 : 0), Math.sin(a) * rr];
      add(i % 2 ? LEAF : LEAF_D, ball(1, { ws: 7, hs: 5, scale: [2.3 + rand(), 1.3, 2.3 + rand()], at }));
    }
    // Aerial roots drop from the branches; a few reach the ground.
    for (let i = 0; i < 18; i++) {
      const e = ends[i % ends.length];
      const k = 0.45 + rand() * 0.5;
      const top = [e[0] * k + (rand() - 0.5) * 0.4, e[1] * (0.85 + 0.15 * k), e[2] * k + (rand() - 0.5) * 0.4];
      const bottom = i % 4 === 0 ? 0 : 0.8 + rand() * 2;
      add('#8C7462', cone(top, [top[0], bottom, top[2]], 0.035, i % 4 === 0 ? 0.06 : 0.015, { seg: 4, open: true }));
    }
  });
  root.add(blobShadow(4.5, 4.5));
  return { root, dispose: disposer(root) };
}

// Potted plant; seed picks the pot and the plant (leafy bush, snake plant, or
// bougainvillea).
export function pottedPlant({ seed = 0 } = {}) {
  const kind = Math.abs(Math.floor(seed)) % 3;
  const root = assemble(`pottedPlant:${kind}`, (add) => {
    const pot = kind === 1 ? '#3E8A6E' : '#B8653D';
    add(pot, lathe([[0, 0], [0.13, 0], [0.17, 0.3], [0.2, 0.32], [0.2, 0.36], [0.17, 0.36], [0.15, 0.32], [0, 0.32]], { seg: 12 }));
    add('#5A4030', cyl(0.165, 0.165, 0.02, { at: [0, 0.33, 0], seg: 12 }));
    if (kind === 1) {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const h = 0.45 + (i % 3) * 0.12;
        add(i % 2 ? '#4E8C3E' : '#6FA548', ball(0.5, { ws: 4, hs: 3, scale: [0.07, h, 0.025], rot: [Math.sin(a) * 0.18, a, Math.cos(a) * 0.18], at: [Math.cos(a) * 0.06, 0.34 + h * 0.45, Math.sin(a) * 0.06] }));
      }
    } else {
      const rand = rng(kind + 3);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(i % 2 ? LEAF : LEAF_D, ball(0.2, { ws: 7, hs: 5, scale: [1, 0.85, 1], at: [Math.cos(a) * 0.14, 0.52 + rand() * 0.12, Math.sin(a) * 0.14] }));
      }
      add(LEAF, ball(0.2, { ws: 7, hs: 5, at: [0, 0.7, 0] }));
      if (kind === 2) for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        add('#D9468F', ball(0.07, { ws: 5, hs: 4, at: [Math.cos(a) * 0.26, 0.55 + (i % 3) * 0.1, Math.sin(a) * 0.26] }));
      }
    }
  });
  root.add(blobShadow(0.26, 0.26));
  return { root, dispose: disposer(root) };
}

// ---------------------------------------------------------------------------
// Stalls and furniture.

// Plain wooden table, top at y = h.
function table(add, { w, d, h, wood = WOOD, leg = WOOD_D }) {
  add(wood, box(w, 0.04, d, { at: [0, h - 0.02, 0], r: 0.012 }));
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(leg, box(0.045, h - 0.04, 0.045, { at: [x * (w / 2 - 0.06), (h - 0.04) / 2, z * (d / 2 - 0.06)], r: 0.01 }));
  add(leg, box(w - 0.14, 0.03, 0.02, { at: [0, 0.18, d / 2 - 0.06] }), box(w - 0.14, 0.03, 0.02, { at: [0, 0.18, -(d / 2 - 0.06)] }));
}

let umbrellaTex = null;
function umbrellaTexture() {
  umbrellaTex ||= canvasTexture((ctx, w, h) => {
    const c = ['#E25C7A', '#F7F4EA', '#2E8C7E', '#F7F4EA'];
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = c[i % 4];
      ctx.fillRect((i * w) / 8, 0, w / 8 + 1, h);
    }
  }, 128, 16);
  return umbrellaTex;
}

let lapisTex = null;
function lapisTexture() {
  lapisTex ||= canvasTexture((ctx, w, h) => {
    const c = ['#D9426A', '#F7F0E2', '#F08AA6', '#F7F0E2'];
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = c[i % 4];
      ctx.fillRect(0, (i * h) / 8, w, h / 8 + 1);
    }
  }, 16, 64);
  return lapisTex;
}

// Kueh seller's table: kueh salat (pandan custard on glutinous rice), red
// ang ku kueh and layered kueh lapis on trays, under a beach umbrella.
export function kuehStall() {
  const root = assemble('kuehStall', (add) => {
    table(add, { w: 1.3, d: 0.7, h: 0.78 });
    add('#7FA7C9', box(1.34, 0.012, 0.74, { at: [0, 0.786, 0], r: 0.004 }));
    for (const x of [-0.42, 0, 0.42]) add('#C9CDD0', cyl(0.19, 0.18, 0.02, { at: [x, 0.802, 0], seg: 12 }));
    for (let i = 0; i < 3; i++) {
      const z = (i - 1) * 0.1;
      add('#F4EEDC', box(0.24, 0.035, 0.085, { at: [-0.42, 0.83, z], r: 0.006 }));
      add('#6DAA4E', box(0.24, 0.03, 0.085, { at: [-0.42, 0.862, z], r: 0.008 }));
    }
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const r = i === 4 ? 0 : 0.1;
      add('#D63A3A', ball(0.05, { ws: 6, hs: 4, scale: [1, 0.42, 0.75], at: [Math.cos(a) * r, 0.825, Math.sin(a) * r * 0.9] }));
    }
    for (let i = 0; i < 4; i++) add('lapis', box(0.07, 0.07, 0.14, { at: [0.33 + i * 0.06, 0.848, 0.02 * (i % 2)], r: 0.005 }));
    // Umbrella planted beside the table.
    add('#E9E4D8', rod([0.72, 0, -0.3], [0.62, 2.1, -0.1], 0.02));
    add('canopy', cyl(0.02, 1.15, 0.38, { open: true, seg: 8, at: [0.62, 2.0, -0.1], rot: [0.05, 0, 0.05] }));
    add('#E9E4D8', ball(0.03, { at: [0.61, 2.2, -0.09] }));
  }, { lapis: toon('#ffffff', { map: lapisTexture() }), canopy: toon('#ffffff', { map: umbrellaTexture(), side: THREE.DoubleSide }) });
  root.add(blobShadow(1.0, 0.7));
  root.userData.fact = 'angku';
  return { root, dispose: disposer(root) };
}

// Kueh chang (Nyonya rice dumplings) hung in bunches from a bamboo rack.
function dumplingBunch(add, x, y, z, n, rand) {
  add('string', rod([x, y, z], [x, y - 0.18, z], 0.004, { open: true, seg: 3 }));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rand();
    const l = 0.12 + rand() * 0.14;
    const p = [x + Math.cos(a) * 0.09, y - 0.18 - l, z + Math.sin(a) * 0.09];
    add('string', rod([x, y - 0.18, z], p, 0.003, { open: true, seg: 3 }));
    add(i % 3 ? '#9DB35A' : '#C2B66A', cone([p[0], p[1] - 0.085, p[2]], p, 0.062, 0.004, { seg: 4 }));
  }
}

export function kuehChangStall() {
  const root = new THREE.Group();
  root.add(assemble('kuehChangStall', (add) => {
    table(add, { w: 1.3, d: 0.7, h: 0.78 });
    for (const x of [-0.6, 0.6]) add(BAMBOO, rod([x, 0, -0.3], [x, 1.75, -0.3], 0.025));
    add(BAMBOO, rod([-0.7, 1.68, -0.3], [0.7, 1.68, -0.3], 0.022));
    add('#C9CDD0', cyl(0.2, 0.19, 0.02, { at: [0.25, 0.8, 0.08], seg: 12 }));
    for (let i = 0; i < 4; i++) add(i % 2 ? '#9DB35A' : '#C2B66A', cone([0.25 + (i - 1.5) * 0.08, 0.81, 0.08 + (i % 2) * 0.06], [0.25 + (i - 1.5) * 0.08, 0.89, 0.08 + (i % 2) * 0.06], 0.055, 0.004, { seg: 4 }));
    add(BAMBOO_D, lathe([[0, 0], [0.12, 0], [0.17, 0.14], [0.18, 0.16], [0.16, 0.16], [0, 0.03]], { seg: 10, at: [-0.35, 0.78, 0.05] }));
  }));
  const bunches = [];
  const rand = rng(9);
  for (const x of [-0.38, 0, 0.38]) {
    const b = assemble(`kuehChang:bunch:${x}`, (add) => dumplingBunch(add, 0, 0, 0, 10, rand), { string: toon('#E9DFC4', { outline: false }) });
    b.position.set(x, 1.66, -0.3);
    root.add(b);
    bunches.push(b);
  }
  root.add(blobShadow(1.0, 0.7));
  root.userData.fact = 'kuehchang';
  return {
    root,
    update(dt, t) {
      bunches.forEach((b, i) => {
        b.rotation.z = wind(t, i * 2.1, 0.06);
        b.rotation.x = wind(t * 0.9, i * 1.3 + 1, 0.04);
      });
    },
    dispose: disposer(root),
  };
}

let marbleTex = null;
function marbleTexture() {
  marbleTex ||= canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#F2EFE8';
    ctx.fillRect(0, 0, w, h);
    const rand = rng(21);
    ctx.strokeStyle = 'rgba(120,120,128,0.45)';
    for (let i = 0; i < 7; i++) {
      ctx.lineWidth = 1 + rand() * 2;
      ctx.beginPath();
      let x = rand() * w;
      let y = 0;
      ctx.moveTo(x, y);
      while (y < h) {
        x += (rand() - 0.5) * 30;
        y += 12 + rand() * 18;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, 128, 128);
  return marbleTex;
}

// Coffee shop table: round marble top on a cast-iron pedestal, two wooden
// stools and two cups of kopi.
export function coffeeTable() {
  const root = assemble('coffeeTable', (add) => {
    add('marble', cyl(0.38, 0.38, 0.035, { at: [0, 0.74, 0], seg: 18 }));
    add(IRON, lathe([[0, 0], [0.26, 0], [0.24, 0.04], [0.06, 0.1], [0.04, 0.2], [0.035, 0.68], [0.12, 0.72], [0, 0.72]], { seg: 10 }));
    for (const x of [-0.62, 0.62]) {
      add(WOOD, cyl(0.17, 0.16, 0.04, { at: [x, 0.45, 0], seg: 12 }));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        add(WOOD_D, rod([x + Math.cos(a) * 0.1, 0.43, Math.sin(a) * 0.1], [x + Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], 0.018));
      }
      add(WOOD_D, ring(0.125, 0.01, { rot: [Math.PI / 2, 0, 0], at: [x, 0.17, 0], rs: 3, ts: 12 }));
    }
    for (const [x, z] of [[-0.16, 0.08], [0.17, -0.06]]) {
      add('#F4F1E8', cyl(0.065, 0.06, 0.012, { at: [x, 0.764, z], seg: 10 }), lathe([[0, 0], [0.03, 0], [0.042, 0.06], [0.038, 0.062], [0, 0.05]], { seg: 10, at: [x, 0.77, z] }));
      add('#6B4128', cyl(0.036, 0.036, 0.004, { at: [x, 0.818, z], seg: 10 }));
    }
  }, { marble: toon('#ffffff', { map: marbleTexture() }) });
  root.add(blobShadow(0.9, 0.5));
  return { root, dispose: disposer(root) };
}

// Bamboo scaffolding for the 1990s restorations: poles lashed in two rows,
// ledgers at every lift, transoms and planks across, a few braces. depth 1.4.
export function scaffold({ width = 5.6, height = 8 } = {}) {
  const D = 1.4;
  const root = assemble(`scaffold:${width}:${height}`, (add) => {
    const rand = rng(Math.round(width * 10 + height));
    const n = Math.max(2, Math.round(width / 1.4) + 1);
    const xs = Array.from({ length: n }, (_, i) => -width / 2 + (i * width) / (n - 1));
    const lifts = [];
    for (let y = 1.8; y < height - 0.2; y += 1.8) lifts.push(y);
    const pole = (a, b, r = 0.04) => add(rand() > 0.5 ? BAMBOO : BAMBOO_D, rod(a, b, r, { open: true, seg: 5 }));
    for (const x of xs) for (const z of [-D / 2 + 0.2, D / 2 - 0.2]) pole([x + (rand() - 0.5) * 0.05, 0, z], [x, height + 0.6, z]);
    for (const y of lifts) {
      for (const z of [-D / 2 + 0.2, D / 2 - 0.2]) pole([-width / 2 - 0.3, y, z], [width / 2 + 0.3, y + (rand() - 0.5) * 0.06, z], 0.035);
      for (const x of xs) pole([x, y + 0.06, -D / 2], [x, y + 0.06, D / 2], 0.03);
      add(WOOD, box(width + 0.2, 0.04, 0.75, { at: [0, y + 0.11, 0.02], r: 0.01 }));
    }
    for (let i = 0; i < lifts.length; i++) {
      const y0 = i ? lifts[i - 1] : 0.2;
      const s = i % 2 ? 1 : -1;
      pole([-s * width / 2, y0, D / 2 - 0.16], [s * width / 2, lifts[i], D / 2 - 0.16], 0.03);
    }
  });
  root.add(blobShadow(width / 2 + 0.4, D / 2 + 0.3));
  root.userData.fact = 'restore';
  return { root, depth: D, dispose: disposer(root) };
}

// 1980s rooftop TV antenna: mast on a tripod, a Yagi boom with elements.
export function tvAntenna() {
  const root = assemble('tvAntenna', (add) => {
    const AL = '#B8BEC2';
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      add(IRON, rod([Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35], [0, 0.6, 0], 0.012, { seg: 4 }));
    }
    add(AL, rod([0, 0, 0], [0, 2.7, 0], 0.022), rod([0, 2.45, -0.6], [0, 2.45, 1.0], 0.014, { seg: 4 }));
    for (let i = 0; i < 8; i++) {
      const z = -0.5 + i * 0.2;
      const half = i === 0 ? 0.55 : 0.45 - i * 0.03;
      add(AL, rod([-half, 2.45, z], [half, 2.45, z], 0.006, { open: true, seg: 3 }));
    }
    add(AL, rod([0, 2.0, -0.2], [0, 2.0, 0.5], 0.012, { seg: 4 }));
    for (let i = 0; i < 4; i++) add(AL, rod([-0.25, 2.0, -0.15 + i * 0.2], [0.25, 2.0, -0.15 + i * 0.2], 0.006, { open: true, seg: 3 }));
    add(INK_D, rod([0.02, 2.4, 0], [0.04, 0.05, 0.05], 0.006, { open: true, seg: 3 }));
  });
  return { root, dispose: disposer(root) };
}

// Wall-mounted air-con condenser on two brackets. Origin is on the wall
// (back of the unit at z = 0) under the brackets; the fan turns.
export function airconUnit() {
  const root = assemble('aircon', (add) => {
    add('#E6E5DF', box(0.82, 0.56, 0.3, { at: [0, 0.34, 0.2], r: 0.03 }));
    add('#BDBDB6', box(0.28, 0.42, 0.012, { at: [0.24, 0.34, 0.352], r: 0.004 }));
    for (let i = 0; i < 7; i++) add('#9C9C96', box(0.26, 0.012, 0.01, { at: [0.24, 0.17 + i * 0.056, 0.36] }));
    add('#3B3E42', cyl(0.2, 0.2, 0.012, { rot: [Math.PI / 2, 0, 0], at: [-0.13, 0.34, 0.352], seg: 16 }));
    add('#D6D5CF', ring(0.2, 0.01, { at: [-0.13, 0.34, 0.36], rs: 3, ts: 16 }), ring(0.12, 0.007, { at: [-0.13, 0.34, 0.36], rs: 3, ts: 12 }));
    add('#D6D5CF', box(0.4, 0.01, 0.01, { at: [-0.13, 0.34, 0.362] }), box(0.01, 0.4, 0.01, { at: [-0.13, 0.34, 0.362] }));
    for (const x of [-0.3, 0.3]) add(IRON, box(0.03, 0.03, 0.4, { at: [x, 0.045, 0.2], r: 0.006 }), rod([x, 0.04, 0.38], [x, -0.25, 0.01], 0.012), box(0.05, 0.36, 0.015, { at: [x, -0.1, 0.008], r: 0.005 }));
    add('#E6E5DF', rod([0.36, 0.2, 0.2], [0.44, 0.2, 0.2], 0.018), rod([0.44, 0.2, 0.2], [0.44, 0.2, 0.0], 0.018));
  });
  const fan = assemble('aircon:fan', (add) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      add('#6E7377', box(0.07, 0.17, 0.008, { at: [Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0], rot: [0, 0.4, a - Math.PI / 2], r: 0.003 }));
    }
    add('#6E7377', cyl(0.03, 0.03, 0.02, { rot: [Math.PI / 2, 0, 0], seg: 8 }));
  });
  fan.position.set(-0.13, 0.34, 0.345);
  root.add(fan);
  return {
    root,
    update(dt) {
      fan.rotation.z -= dt * 14;
    },
    dispose: disposer(root),
  };
}

// Painted sign board: canvas text on a wooden board. Origin at the bottom
// centre of the back face, so it can sit on a wall, gate or post.
export function signBoard({ text = 'TO LET', w = 1.2, h = 0.6, bg = '#FFF8EC', fg = '#2B2226' } = {}) {
  const W = 512;
  const Hp = Math.round((W * h) / w);
  const lines = String(text).split('\n');
  const draw = (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, Hp);
    ctx.strokeStyle = fg;
    ctx.lineWidth = Math.max(4, W * 0.012);
    ctx.strokeRect(W * 0.03, W * 0.03, W * 0.94, Hp - W * 0.06);
    const font = (px) => `700 ${px}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    let px = Math.min(W * 0.3, (Hp * 0.78) / (lines.length * 1.2));
    ctx.font = font(px);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width), 1);
    px = Math.min(px, (px * W * 0.84) / widest);
    ctx.font = font(px);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((l, i) => ctx.fillText(l, W / 2, Hp / 2 + (i - (lines.length - 1) / 2) * px * 1.2));
  };
  const tex = canvasTexture(draw, W, Hp);
  // Redraw once the web font is in, so the sign does not keep the fallback.
  globalThis.document?.fonts?.ready?.then(() => {
    draw(tex.image.getContext('2d'));
    tex.needsUpdate = true;
  });
  const face = toonUnique('#ffffff', { map: tex, outline: false });
  const root = new THREE.Group();
  const board = new THREE.Mesh(box(w + 0.06, h + 0.06, 0.035, { at: [0, (h + 0.06) / 2, 0.0175], r: 0.012 }), toon(WOOD_D));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(w, h), face);
  front.position.set(0, (h + 0.06) / 2, 0.037);
  root.add(board, front);
  return { root, dispose: disposer(root, [board.geometry, front.geometry, face, tex]) };
}

// ---------------------------------------------------------------------------
// Firecrackers: a long red string hanging from its origin. burst() lights the
// fuse at the bottom; crackers pop upward one by one with sparks, smoke and
// scraps of red paper. Calling burst() again restores the string first.

export function firecrackers() {
  const root = new THREE.Group();
  const swing = new THREE.Group();
  root.add(swing);
  swing.add(assemble('firecrackers:top', (add) => {
    add('#7A1F1A', rod([0, 0, 0], [0, -1.62, 0], 0.006, { open: true, seg: 4 }));
    add(BRASS, ball(0.04, { at: [0, -0.06, 0] }), cone([0, -0.1, 0], [0, -0.04, 0], 0.06, 0.02, { seg: 8 }));
    add(RED, box(0.12, 0.12, 0.012, { at: [0, -0.04, 0.03], rot: [0, 0, Math.PI / 4], r: 0.004 }));
  }));
  // Built per instance (not cached): the draw range shrinks as crackers pop.
  // Listed top to bottom, so the remaining ones are the first `left`.
  const LEVELS = 24;
  const parts = [];
  const levelY = (i) => -0.14 - i * 0.06;
  for (let i = 0; i < LEVELS; i++) {
    const a = i * 1.1;
    for (const s of [-1, 1]) {
      const dir = V(Math.cos(a) * s, -0.45, Math.sin(a) * s).normalize();
      const y = levelY(i);
      parts.push(cone([0, y, 0], [dir.x * 0.075, y + dir.y * 0.075, dir.z * 0.075], 0.011, 0.011, { seg: 5 }).toNonIndexed());
    }
  }
  const perCracker = parts[0].attributes.position.count;
  const geo = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  const crackers = new THREE.Mesh(geo, toon('#D3332B'));
  swing.add(crackers);
  const total = LEVELS * 2;
  let left = total;
  const sparks = particles(60, { additive: true });
  const smoke = particles(50);
  const paper = particles(40);
  root.add(sparks.mesh, smoke.mesh, paper.mesh);
  const rand = rng(Math.random() * 1e6);
  let fuse = -1;
  let shake = 0;
  const pop = (y) => {
    const x = (rand() - 0.5) * 0.12;
    const z = (rand() - 0.5) * 0.12;
    for (let k = 0; k < 4; k++) {
      sparks.spawn({ x, y, z, vx: (rand() - 0.5) * 3, vy: (rand() - 0.3) * 3, vz: (rand() - 0.5) * 3, life: 0.18 + rand() * 0.12, s0: 0.05, s1: 0.02, r: 1, g: 0.85, b: 0.45, a: 1, drag: 3 });
    }
    smoke.spawn({ x, y, z, vx: (rand() - 0.5) * 0.3, vy: 0.25 + rand() * 0.2, vz: (rand() - 0.5) * 0.3, life: 1.8 + rand(), s0: 0.08, s1: 0.45, r: 0.86, g: 0.84, b: 0.82, a: 0.55, drag: 0.8 });
    for (let k = 0; k < 2; k++) {
      paper.spawn({ x, y, z, vx: (rand() - 0.5) * 1.6, vy: rand() * 1.2, vz: (rand() - 0.5) * 1.6, life: 1.4 + rand(), s0: 0.025, s1: 0.025, r: 0.85, g: 0.18, b: 0.15, a: 1, grav: -2.2, drag: 2.5 });
    }
  };
  return {
    root,
    burst() {
      left = total;
      fuse = levelY(LEVELS - 1) - 0.05;
    },
    update(dt, t) {
      if (fuse > -1.9 && left > 0) {
        // The fuse burns upward at about 0.6 m/s with a ragged rhythm.
        fuse += dt * (0.45 + rand() * 0.35);
        while (left > 0 && levelY(Math.floor((left - 1) / 2)) < fuse) {
          left--;
          pop(levelY(Math.floor(left / 2)));
          shake = 1;
        }
        crackers.geometry.setDrawRange(0, left * perCracker);
      }
      shake = Math.max(0, shake - dt * 3);
      swing.rotation.z = wind(t, 1, 0.02) + 0.06 * shake * Math.sin(t * 40);
      swing.rotation.x = 0.04 * shake * Math.sin(t * 33);
      sparks.step(dt);
      smoke.step(dt);
      paper.step(dt);
    },
    dispose: disposer(root, [geo, sparks, smoke, paper]),
  };
}

// ---------------------------------------------------------------------------
// Small household things.

let graniteTex = null;
function graniteTexture() {
  graniteTex ||= canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#8E8C88';
    ctx.fillRect(0, 0, w, h);
    const rand = rng(31);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#5E5C5A' : '#C4C1BA';
      ctx.fillRect(rand() * w, rand() * h, 2, 2);
    }
  }, 64, 64);
  return graniteTex;
}

// Batu lesong: granite mortar and pestle, with chillies and shallots for rempah.
// pestle: false leaves the pestle out, for someone pounding with their own.
export function mortarPestle({ pestle = true } = {}) {
  const root = assemble(pestle ? 'mortarPestle' : 'mortarPestle|bare', (add) => {
    add('granite', lathe([[0, 0], [0.12, 0], [0.15, 0.04], [0.155, 0.1], [0.14, 0.135], [0.11, 0.135], [0.08, 0.09], [0, 0.07]], { seg: 14 }));
    if (pestle) add('granite', rod([0.02, 0.08, 0.01], [0.12, 0.25, 0.06], 0.026, { seg: 8 }));
    for (let i = 0; i < 3; i++) add('#D33A2A', rod([0.2 + i * 0.03, 0.012, -0.05 + i * 0.03], [0.24 + i * 0.03, 0.012, 0.04 + i * 0.02], 0.011, { seg: 5 }));
    for (let i = 0; i < 2; i++) add('#9C4A6E', ball(0.022, { at: [-0.2 - i * 0.05, 0.02, 0.05], scale: [1, 0.9, 1] }));
  }, { granite: toon('#ffffff', { map: graniteTexture() }) });
  root.add(blobShadow(0.25, 0.2));
  root.userData.fact = 'rempah';
  return { root, dispose: disposer(root) };
}

// Clay charcoal stove with glowing coals; withWok adds a wok of noodles.
export function charcoalStove({ withWok = false } = {}) {
  const root = assemble(`charcoalStove:${withWok}`, (add) => {
    add('#B5643C', lathe([[0, 0], [0.2, 0], [0.21, 0.03], [0.17, 0.15], [0.19, 0.27], [0.22, 0.3], [0.2, 0.31], [0.16, 0.28], [0, 0.26]], { seg: 14 }));
    add('#2A1D1A', box(0.14, 0.1, 0.05, { at: [0, 0.09, 0.17], r: 0.02 }));
    add('coal', ball(0.035, { at: [0, 0.27, 0] }), ball(0.03, { at: [0.06, 0.27, 0.03] }), ball(0.03, { at: [-0.05, 0.27, -0.04] }));
    add('#3A2A26', ball(0.032, { at: [0.03, 0.27, -0.06] }), ball(0.03, { at: [-0.06, 0.27, 0.04] }));
    if (withWok) {
      add('#2F3133', lathe([[0, 0.3], [0.1, 0.305], [0.2, 0.34], [0.26, 0.41], [0.25, 0.415], [0.19, 0.35], [0, 0.315]], { seg: 14 }));
      for (const s of [-1, 1]) add('#2F3133', ring(0.035, 0.008, { at: [s * 0.27, 0.41, 0], rot: [Math.PI / 2, 0, 0], rs: 3, ts: 8 }));
      add('#E7B54A', ball(0.15, { at: [0, 0.36, 0], scale: [1, 0.3, 1] }));
      add('#5DAA4A', ball(0.03, { at: [0.06, 0.4, 0.03] }), ball(0.025, { at: [-0.07, 0.395, -0.02] }));
    }
  }, { coal: flat('#FF8A3D') });
  root.add(blobShadow(0.26, 0.26));
  root.userData.fact = 'steam';
  return { root, dispose: disposer(root) };
}

let enamelTex = null;
function enamelTexture() {
  enamelTex ||= canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#F3A9C4';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) {
      const x = (i + 0.5) * (w / 6);
      ctx.fillStyle = '#4E9E6E';
      ctx.beginPath();
      ctx.ellipse(x - 7, h / 2 + 4, 7, 3, -0.5, 0, Math.PI * 2);
      ctx.ellipse(x + 7, h / 2 + 4, 7, 3, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F7F4EA';
      ctx.beginPath();
      ctx.arc(x, h / 2 - 2, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E8B93E';
      ctx.beginPath();
      ctx.arc(x, h / 2 - 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 128, 32);
  return enamelTex;
}

// Tingkat: three enamel tiffin tiers clipped into a carrying frame.
export function tingkat() {
  const root = assemble('tingkat', (add) => {
    for (let i = 0; i < 3; i++) {
      add('enamel', cyl(0.09, 0.085, 0.075, { at: [0, 0.04 + i * 0.08, 0], seg: 12 }));
      add('#D9D6CF', cyl(0.092, 0.092, 0.008, { at: [0, 0.079 + i * 0.08, 0], seg: 12 }));
    }
    add('#F3A9C4', lathe([[0.092, 0.24], [0.08, 0.27], [0.04, 0.285], [0, 0.288]], { seg: 12 }));
    add('#B9BCBE', ball(0.015, { at: [0, 0.295, 0] }));
    for (const s of [-1, 1]) add('#B9BCBE', box(0.012, 0.3, 0.018, { at: [s * 0.098, 0.17, 0], r: 0.004 }));
    add('#B9BCBE', ring(0.098, 0.008, { arc: Math.PI, at: [0, 0.32, 0], rs: 3, ts: 10 }));
  }, { enamel: toon('#ffffff', { map: enamelTexture() }) });
  root.add(blobShadow(0.12, 0.12));
  root.userData.fact = 'tingkat';
  return { root, dispose: disposer(root) };
}

let weaveTex = null;
function weaveTexture() {
  weaveTex ||= canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#C9A866';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#9C7A3E';
    for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? 0 : 8; x < w; x += 16) ctx.fillRect(x, y, 8, 4);
  }, 64, 64, { repeat: [3, 1] });
  return weaveTex;
}

// Rattan market basket with a handle and a few limes.
export function rattanBasket() {
  const root = assemble('rattanBasket', (add) => {
    add('weave', lathe([[0, 0], [0.15, 0], [0.2, 0.08], [0.22, 0.2], [0.2, 0.2], [0.18, 0.09], [0, 0.03]], { seg: 14 }));
    add(BAMBOO_D, ring(0.215, 0.012, { rot: [Math.PI / 2, 0, 0], at: [0, 0.2, 0], rs: 3, ts: 16 }), ring(0.2, 0.012, { arc: Math.PI, at: [0, 0.2, 0], rs: 3, ts: 10 }));
    for (let i = 0; i < 3; i++) add('#7FB04A', ball(0.035, { at: [(i - 1) * 0.07, 0.17, (i % 2) * 0.04] }));
  }, { weave: toon('#ffffff', { map: weaveTexture() }) });
  root.add(blobShadow(0.24, 0.24));
  return { root, dispose: disposer(root) };
}

// Chapteh: rubber-disc base with a plume of rooster feathers.
export function chapteh() {
  const root = assemble('chapteh', (add) => {
    add('#C8423A', cyl(0.022, 0.024, 0.012, { at: [0, 0.006, 0], seg: 10 }), cyl(0.02, 0.022, 0.01, { at: [0, 0.017, 0], seg: 10 }));
    add('#E8B93E', cyl(0.006, 0.008, 0.03, { at: [0, 0.035, 0], seg: 6 }));
    const c = ['#E8833A', '#3B6FB6', '#2E8C7E', '#F7F4EA', '#E8833A'];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(c[i], ball(0.05, { ws: 4, hs: 3, scale: [0.28, 1, 0.08], rot: [Math.sin(a) * 0.35, -a, -Math.cos(a) * 0.35], at: [Math.cos(a) * 0.016, 0.085, -Math.sin(a) * 0.016] }));
    }
  });
  root.userData.fact = 'play';
  return { root, dispose: disposer(root) };
}

// Five stones: small cloth pyramids filled with rice, scattered for a game.
export function fiveStones() {
  const root = assemble('fiveStones', (add) => {
    const c = ['#C8423A', '#F2C14E', '#3B6FB6', '#2E8C7E', '#E25C7A'];
    const at = [[0, 0], [0.09, 0.05], [-0.07, 0.08], [0.04, -0.09], [-0.1, -0.04]];
    at.forEach(([x, z], i) => add(c[i], ball(0.022, { ws: 3, hs: 2, scale: [1, 0.85, 1], rot: [0, i * 1.3, 0], at: [x, 0.017, z] })));
  });
  root.userData.fact = 'play';
  return { root, dispose: disposer(root) };
}

// Festive bunting: triangular flags on a sagging cord between x = -length/2
// and +length/2 at y = 0 (the origin is the middle of the span).
export function bunting({ length = 6, colors = ['#E25C7A', '#F2C14E', '#2E8C7E', '#3B6FB6', '#F7F4EA'] } = {}) {
  const sag = 0.07 * length;
  const cordY = (x) => -sag * (1 - (2 * x / length) ** 2);
  const root = new THREE.Group();
  const cord = [];
  for (let i = 0; i < 12; i++) {
    const x0 = -length / 2 + (i * length) / 12;
    const x1 = x0 + length / 12;
    cord.push(rod([x0, cordY(x0), 0], [x1, cordY(x1), 0], 0.006, { open: true, seg: 3 }).toNonIndexed());
  }
  const cordGeo = mergeGeometries(cord);
  cord.forEach((g) => g.dispose());
  root.add(new THREE.Mesh(cordGeo, toon('#7A6A4C', { outline: false })));
  const n = Math.max(2, Math.floor(length / 0.32));
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(n * 9), 3).setUsage(THREE.DynamicDrawUsage);
  const nor = new THREE.BufferAttribute(new Float32Array(n * 9), 3).setUsage(THREE.DynamicDrawUsage);
  const col = new Float32Array(n * 9);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    c.set(colors[i % colors.length]);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], i * 9 + k * 3);
  }
  geo.setAttribute('position', pos);
  geo.setAttribute('normal', nor);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = toonUnique('#ffffff', { side: THREE.DoubleSide, outline: false });
  mat.vertexColors = true;
  const flags = new THREE.Mesh(geo, mat);
  flags.frustumCulled = false;
  root.add(flags);
  const update = (dt, t) => {
    for (let i = 0; i < n; i++) {
      const xc = -length / 2 + ((i + 0.5) * length) / n;
      const x0 = xc - 0.11;
      const x1 = xc + 0.11;
      const th = 0.3 * Math.sin(t * 2.4 + i * 0.8) + 0.12 * Math.sin(t * 5.1 + i * 1.9);
      const yc = cordY(xc);
      pos.setXYZ(i * 3, x0, cordY(x0), 0);
      pos.setXYZ(i * 3 + 1, xc, yc - 0.26 * Math.cos(th), 0.26 * Math.sin(th));
      pos.setXYZ(i * 3 + 2, x1, cordY(x1), 0);
      for (let k = 0; k < 3; k++) nor.setXYZ(i * 3 + k, 0, Math.sin(th), Math.cos(th));
    }
    pos.needsUpdate = nor.needsUpdate = true;
  };
  update(0, 0);
  return { root, update, dispose: disposer(root, [cordGeo, geo, mat]) };
}

// Kamcheng: lidded Nyonyaware jar in famille-rose enamels; seed picks pink or
// green ground.
const kamchengTex = new Map();
function kamchengTexture(ground) {
  if (!kamchengTex.has(ground)) {
    kamchengTex.set(ground, canvasTexture((ctx, w, h) => {
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#3FA3A0';
      ctx.fillRect(0, 0, w, h * 0.14);
      ctx.fillRect(0, h * 0.86, w, h * 0.14);
      ctx.fillStyle = '#F2C14E';
      for (let x = 0; x < w; x += 16) {
        ctx.beginPath();
        ctx.arc(x + 8, h * 0.07, 4, 0, Math.PI * 2);
        ctx.arc(x + 8, h * 0.93, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 4; i++) {
        const cx = (i + 0.5) * (w / 4);
        ctx.fillStyle = '#F7F4EA';
        ctx.beginPath();
        ctx.arc(cx, h / 2, h * 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#D9468F';
        for (let p = 0; p < 6; p++) {
          const a = (p / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * 9, h / 2 + Math.sin(a) * 9, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#F2C14E';
        ctx.beginPath();
        ctx.arc(cx, h / 2, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 256, 96));
  }
  return kamchengTex.get(ground);
}

export function kamcheng({ seed = 0 } = {}) {
  const ground = Math.abs(Math.floor(seed)) % 2 ? '#7CC6A2' : '#F2A7C3';
  const root = assemble(`kamcheng:${ground}`, (add) => {
    add('body', lathe([[0.07, 0], [0.105, 0.04], [0.125, 0.1], [0.115, 0.16], [0.085, 0.195], [0.075, 0.205]], { seg: 14 }));
    add('#F7F4EA', cyl(0.07, 0.07, 0.006, { at: [0, 0.002, 0], seg: 14 }));
    add(ground, lathe([[0.082, 0.2], [0.084, 0.215], [0.07, 0.25], [0.035, 0.265], [0, 0.268]], { seg: 14 }));
    add(BRASS, ball(0.022, { at: [0, 0.282, 0], scale: [1, 0.8, 1] }), cyl(0.012, 0.016, 0.012, { at: [0, 0.27, 0], seg: 8 }));
  }, { body: toon('#ffffff', { map: kamchengTexture(ground) }) });
  root.add(blobShadow(0.14, 0.14));
  return { root, dispose: disposer(root) };
}

// Blackwood armchair with a marble seat and a marble roundel in the back.
export function blackwoodChair() {
  const root = assemble('blackwoodChair', (add) => {
    const BW = '#2E1F1B';
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(BW, box(0.045, 0.45, 0.045, { at: [x * 0.26, 0.225, z * 0.2], r: 0.01 }));
    add(BW, box(0.6, 0.05, 0.48, { at: [0, 0.45, 0], r: 0.012 }), box(0.5, 0.08, 0.02, { at: [0, 0.39, 0.225], r: 0.006 }));
    add(BW, box(0.52, 0.025, 0.025, { at: [0, 0.08, 0.2] }), box(0.52, 0.025, 0.025, { at: [0, 0.08, -0.2] }), box(0.025, 0.025, 0.38, { at: [0.26, 0.12, 0] }), box(0.025, 0.025, 0.38, { at: [-0.26, 0.12, 0] }));
    add('marble', box(0.5, 0.012, 0.38, { at: [0, 0.478, 0], r: 0.004 }));
    for (const s of [-1, 1]) {
      add(BW, box(0.045, 0.58, 0.045, { at: [s * 0.26, 0.76, -0.21], r: 0.01 }));
      add(BW, box(0.035, 0.035, 0.44, { at: [s * 0.27, 0.69, -0.01], r: 0.01 }), box(0.035, 0.22, 0.035, { at: [s * 0.27, 0.57, 0.2], r: 0.008 }));
      add(BW, ball(0.03, { at: [s * 0.33, 1.06, -0.21], scale: [1.2, 0.8, 1] }));
    }
    add(BW, box(0.66, 0.05, 0.05, { at: [0, 1.06, -0.21], r: 0.015 }));
    add(BW, box(0.4, 0.5, 0.025, { at: [0, 0.76, -0.215], r: 0.008 }));
    add('marble', cyl(0.12, 0.12, 0.012, { rot: [Math.PI / 2, 0, 0], at: [0, 0.82, -0.2], seg: 16 }));
    add('#E8D9B8', ring(0.125, 0.006, { at: [0, 0.82, -0.193], rs: 3, ts: 16 }));
  }, { marble: toon('#ffffff', { map: marbleTexture() }) });
  root.add(blobShadow(0.36, 0.3));
  return { root, dispose: disposer(root) };
}

let apronTex = null;
function apronTexture() {
  apronTex ||= canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#A62B25';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#E3B14A';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.lineWidth = 3;
    for (let x = 30; x < w - 20; x += 44) {
      ctx.beginPath();
      ctx.arc(x, h / 2, h * 0.22, Math.PI * 0.2, Math.PI * 1.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 22, h / 2, h * 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, 512, 64);
  return apronTex;
}

let tokwiTex = null;
function tokwiTexture() {
  tokwiTex ||= canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#C8302A';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#E3B14A';
    ctx.fillRect(0, 0, w, h * 0.1);
    ctx.fillRect(0, h * 0.9, w, h * 0.1);
    // A pair of embroidered phoenixes, kept simple: gold arcs and a sun.
    ctx.strokeStyle = '#E3B14A';
    ctx.lineWidth = 5;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(w / 2 + s * w * 0.24, h / 2, h * 0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w / 2 + s * w * 0.12, h * 0.55);
      ctx.quadraticCurveTo(w / 2 + s * w * 0.3, h * 0.15, w / 2 + s * w * 0.44, h * 0.7);
      ctx.stroke();
    }
    ctx.fillStyle = '#F2C14E';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, h * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }, 256, 128);
  return tokwiTex;
}

// Ancestral altar: tall altar table with a red-and-gold apron, a lower table
// in front dressed with an embroidered tok wi, incense urn, candles, oranges.
export function altarTable() {
  const DW = '#3A2420';
  const root = new THREE.Group();
  root.add(assemble('altarTable', (add) => {
    const zt = -0.45;
    add(DW, box(2.1, 0.06, 0.6, { at: [0, 1.17, zt], r: 0.012 }));
    for (const s of [-1, 1]) add(DW, box(0.08, 0.06, 0.6, { at: [s * 1.03, 1.215, zt], r: 0.02, rot: [0, 0, s * -0.25] }));
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(DW, box(0.07, 1.14, 0.07, { at: [x * 0.92, 0.57, zt + z * 0.24], r: 0.012 }));
    add('apron', box(1.78, 0.18, 0.03, { at: [0, 1.04, zt + 0.27], r: 0.006 }));
    // Front table.
    const zf = 0.3;
    add(DW, box(0.9, 0.05, 0.9, { at: [0, 0.85, zf], r: 0.012 }));
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(DW, box(0.06, 0.82, 0.06, { at: [x * 0.4, 0.41, zf + z * 0.4], r: 0.01 }));
    add('tokwi', box(0.92, 0.5, 0.012, { at: [0, 0.58, zf + 0.46], r: 0.004 }));
    // Incense urn, candlesticks, plates of oranges.
    add(BRASS, lathe([[0, 1.2], [0.11, 1.2], [0.14, 1.26], [0.13, 1.33], [0.15, 1.35], [0.12, 1.35], [0, 1.31]], { seg: 10, at: [0, 0, zt] }));
    for (let i = 0; i < 3; i++) add('#B8873E', rod([(i - 1) * 0.03, 1.32, zt], [(i - 1) * 0.05, 1.55, zt + 0.02], 0.004, { open: true, seg: 3 }));
    for (const s of [-1, 1]) {
      add(BRASS, lathe([[0, 1.2], [0.07, 1.2], [0.03, 1.25], [0.02, 1.4], [0.05, 1.42], [0, 1.42]], { seg: 10, at: [s * 0.45, 0, zt] }));
      add('#C8302A', cyl(0.022, 0.022, 0.18, { at: [s * 0.45, 1.51, zt], seg: 6 }));
      add('#F2EFE6', cyl(0.14, 0.12, 0.02, { at: [s * 0.75, 1.21, zt], seg: 10 }));
      for (let k = 0; k < 3; k++) add('#F08A24', ball(0.042, { ws: 6, hs: 4, at: [s * 0.75 + (k === 2 ? 0 : (k - 0.5) * 0.085), k === 2 ? 1.3 : 1.255, zt] }));
    }
    add('#F2EFE6', cyl(0.12, 0.1, 0.02, { at: [0, 0.885, zf], seg: 10 }));
    for (let k = 0; k < 3; k++) add('#D63A3A', ball(0.04, { ws: 6, hs: 4, scale: [1, 0.45, 0.75], at: [(k - 1) * 0.07, 0.905, zf], rot: [0, k, 0] }));
  }, { apron: toon('#ffffff', { map: apronTexture() }), tokwi: toon('#ffffff', { map: tokwiTexture() }) }));
  const flames = [-1, 1].map((s) => {
    const f = new THREE.Mesh(ball(0.016, { ws: 5, hs: 3, scale: [1, 2, 1] }), flat('#FFC44D'));
    f.position.set(s * 0.45, 1.63, -0.45);
    root.add(f);
    return f;
  });
  root.add(blobShadow(1.2, 0.8));
  return {
    root,
    update(dt, t) {
      flames.forEach((f, i) => {
        const k = 1 + 0.12 * Math.sin(t * 13 + i * 2) + 0.08 * Math.sin(t * 29 + i);
        f.scale.set(1, k, 1);
      });
    },
    dispose: disposer(root, flames.map((f) => f.geometry)),
  };
}

// Dev aid for ?only=: blow one item up to about 8 m so the gallery frames it
// closely, and turn it by ?yaw=degrees to see other sides.
function inspect(group) {
  const q = new URLSearchParams(globalThis.location?.search || '');
  const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
  group.scale.setScalar(8 / Math.max(size.x, size.y, size.z, 0.01));
  group.rotation.y = ((Number(q.get('yaw')) || 0) * Math.PI) / 180;
}

// ---------------------------------------------------------------------------
// Showcase: every prop laid out in rows, animated. ?only=a,b shows just those
// (dev aid for close inspection in the gallery).

export function showcase() {
  const group = new THREE.Group();
  const rows = [
    [-14, [['banyan', banyan()], ['coconutPalm', coconutPalm()], ['frangipani', frangipani()], ['scaffold', scaffold()]]],
    [-5, [['lamp lantern', streetLamp({ style: 'lantern' })], ['lamp pole', streetLamp({ style: 'pole' })], ['lamp sodium', streetLamp({ style: 'sodium' })], ['lamp modern', streetLamp({ style: 'modern' })], ['tvAntenna', tvAntenna()], ['airconUnit', airconUnit(), 1.2], ['signBoard', signBoard({ text: 'TO LET' })], ['signBoard plaque', signBoard({ text: 'Joo Chiat\nConservation Area\n1993', w: 0.8, h: 0.55, bg: '#2E5C4A', fg: '#F2E6C8' })], ['signBoard workshop', signBoard({ text: 'Kueh chang workshop\nSat 10am', w: 1.4, h: 0.5, bg: '#F6D27A' })]]],
    [0, [['kuehStall', kuehStall()], ['kuehChangStall', kuehChangStall()], ['coffeeTable', coffeeTable()], ['altarTable', altarTable()], ['blackwoodChair', blackwoodChair()], ['pottedPlant 0', pottedPlant({ seed: 0 })], ['pottedPlant 1', pottedPlant({ seed: 1 })], ['pottedPlant 2', pottedPlant({ seed: 2 })]]],
    [3.5, [['redLantern', redLantern(), 2.2], ['birdcage', birdcage(), 2.2], ['firecrackers', firecrackers(), 2.2], ['laundryPole', laundryPole({ seed: 1 }), 2.4], ['bunting', bunting({ length: 4 }), 2.6]]],
    [6.5, [['mortarPestle', mortarPestle()], ['charcoalStove', charcoalStove()], ['charcoalStove wok', charcoalStove({ withWok: true })], ['tingkat', tingkat()], ['rattanBasket', rattanBasket()], ['chapteh', chapteh()], ['fiveStones', fiveStones()], ['kamcheng', kamcheng()], ['kamcheng green', kamcheng({ seed: 1 })]]],
  ];
  const only = new URLSearchParams(globalThis.location?.search || '').get('only');
  const items = [];
  for (const [z, list] of rows) {
    const shown = list.filter(([name]) => !only || only.split(',').includes(name));
    const widths = shown.map(([, it]) => {
      const b = new THREE.Box3().setFromObject(it.root);
      return Math.max(only ? 0.2 : 0.6, b.max.x - b.min.x);
    });
    const gap = only ? 0.15 : 0.8;
    const total = widths.reduce((a, b) => a + b + gap, -gap);
    let x = -total / 2;
    shown.forEach(([name, it, y = 0], i) => {
      it.root.position.set(x + widths[i] / 2, y, only ? 0 : z);
      x += widths[i] + gap;
      it.root.name = name;
      group.add(it.root);
      items.push(it);
    });
  }
  if (only) inspect(group);
  // Steam is shown where it is used: rising from the wok.
  const puff = steam();
  puff.root.position.y = 0.42;
  group.getObjectByName('charcoalStove wok')?.add(puff.root);
  items.push(puff);
  const crackers = items.find((it) => it.burst);
  let next = 1;
  group.userData.update = (dt, t) => {
    if (crackers && t > next) {
      crackers.burst();
      next = t + 7;
    }
    items.forEach((it) => it.update?.(dt, t));
  };
  return group;
}
