// Koon Seng Road time machine: a full-scale 3D street (both sides) that loops
// through five eras in one minute, with animated daily-life scenes.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PaintShader, AntiqueShader } from './paint';
import { ERAS, ERA_SECONDS } from './eras';
import { SPRITES } from './sprites';
import { facadeCanvas, latticeCanvas, gateCanvas, roadCanvas, tilesCanvas, roofCanvas } from './facades';
import { toDataUrl, loadImage, STREET_URL } from '../art/art';
import * as sfx from './audio';

// --- Real-world dimensions (metres) ---
const W = 5.5; // house frontage
const S = W / 400; // metres per art unit
const H = 570 * S; // facade height (~7.8 m)
const UPPER = 332 * S;
const LOWER = H - UPPER;
const PORCH = 1.5;
const RX = 3.3; // half road width
const KERB = 0.45;
const YARD = 2.4;
const XF = RX + KERB + YARD; // facade line
const XW = RX + KERB; // front wall line
const N = 14; // houses per side (77 m of street)
const Z0 = -((N - 1) * W) / 2;
const LOOP = ERAS.length * ERA_SECONDS;
// The camera strolls 20 m down the middle of the road over the minute.
const CAM_Z0 = 14;
const CAM_Z1 = -6;
const ROOF_T = 0.42;

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function makeTex(canvas, repeat) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function uvPlane(w, h, u0, v0, u1, v1) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  uv.setXY(0, u0, v1);
  uv.setXY(1, u1, v1);
  uv.setXY(2, u0, v0);
  uv.setXY(3, u1, v0);
  return g;
}

const vTop = (y) => 1 - y / 570;

export async function createStreet({ canvas, container, onEra, onLoad, onPick }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xdfeaf2, 22, 70);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 200);
  camera.rotation.order = 'YXZ';

  // Sky as a painted gradient inside the scene (so the paper effect covers it too).
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4;
  skyCanvas.height = 256;
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = skyTex;

  // Antique painted look (can be switched off for a clean view).
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const paintPass = new ShaderPass(PaintShader);
  const antiquePass = new ShaderPass(AntiqueShader);
  composer.addPass(paintPass);
  composer.addPass(antiquePass);
  composer.addPass(new OutputPass());
  let painted = true;
  const paintTarget = { sepia: 0.1, sat: 0.9 };

  const tintables = []; // materials darkened at dusk
  const basic = (opts, tint = true) => {
    const m = new THREE.MeshBasicMaterial(opts);
    if (tint) tintables.push(m);
    return m;
  };

  // --- Shared textures and materials ---
  const tilesTex = makeTex(tilesCanvas(), [W / 1.2, YARD / 1.2]);
  const roofTex = makeTex(roofCanvas(), [W / 1.5, 4]);
  const gateTex = makeTex(gateCanvas());
  const roadTex = {};
  for (const k of ['laterite', 'worn', 'asphalt']) roadTex[k] = makeTex(roadCanvas(k), [2, 40]);

  const mats = {
    shade: basic({ color: 0xb9ab95 }),
    ceil: basic({ color: 0x6e5a48 }),
    roof: basic({ map: roofTex }),
    yard: basic({ map: tilesTex }),
    party: basic({ color: 0xf1e6d2 }),
    kerb: basic({ color: 0x9a9388 }),
    drain: basic({ color: 0x4a4740 }),
    road: basic({ map: roadTex.asphalt }),
    gate: basic({ map: gateTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }),
    yellow: basic({ color: 0xe8c35c }),
    pole: basic({ color: 0x8a8a86 }),
    wood: basic({ color: 0x6e5a42 }),
    dark: basic({ color: 0x2f3a34 }),
    steel: basic({ color: 0x9aa3a8 }),
    plank: basic({ color: 0xb08a5a }),
    bamboo: basic({ color: 0xc9a86a }),
    cap: basic({ color: 0xfff6e8 }),
  };

  // --- Road and kerbs ---
  const road = new THREE.Mesh(new THREE.PlaneGeometry(RX * 2, 160), mats.road);
  road.rotation.x = -Math.PI / 2;
  scene.add(road);
  for (const s of [-1, 1]) {
    const kerb = new THREE.Mesh(new THREE.PlaneGeometry(KERB, 160), mats.kerb);
    kerb.rotation.x = -Math.PI / 2;
    kerb.position.set(s * (RX + KERB / 2), 0.03, 0);
    const drain = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 160), mats.drain);
    drain.rotation.x = -Math.PI / 2;
    drain.position.set(s * (RX + 0.1), 0.035, 0);
    scene.add(kerb, drain);
  }

  // --- Houses ---
  const houses = []; // { group, mat, wallMat, pillarMats, side, index }
  const pillarGeo = new THREE.BoxGeometry(0.42, 1.5, 0.42);
  const capGeo = new THREE.ConeGeometry(0.34, 0.42, 4);
  capGeo.rotateY(Math.PI / 4);

  function buildHouse(side, i, n) {
    const g = new THREE.Group();
    const mat = basic({ color: 0xffffff });
    const wallMat = basic({ color: 0xffffff });
    const pillarMat = basic({ color: 0xffffff });

    const upper = new THREE.Mesh(uvPlane(W, UPPER, 0, vTop(332), 1, 1), mat);
    upper.position.set(0, LOWER + UPPER / 2, 0);
    const lowerW = 332 * S;
    const lower = new THREE.Mesh(uvPlane(lowerW, LOWER, 34 / 400, 0, 366 / 400, vTop(332)), mat);
    lower.position.set(0, LOWER / 2, -PORCH);
    g.add(upper, lower);
    const cw = 34 * S;
    for (const s of [-1, 1]) {
      const cx = s * (W / 2 - cw / 2);
      const front = new THREE.Mesh(uvPlane(cw, LOWER, s < 0 ? 0 : 366 / 400, 0, s < 0 ? 34 / 400 : 1, vTop(332)), mat);
      front.position.set(cx, LOWER / 2, 0.002);
      const box = new THREE.Mesh(new THREE.BoxGeometry(cw, LOWER, PORCH), mats.shade);
      box.position.set(cx, LOWER / 2, -PORCH / 2);
      g.add(front, box);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(lowerW, PORCH), mats.ceil);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, LOWER - 0.01, -PORCH / 2);
    const porchFloor = new THREE.Mesh(new THREE.PlaneGeometry(W, PORCH + 0.3), mats.yard);
    porchFloor.rotation.x = -Math.PI / 2;
    porchFloor.position.set(0, 0.16, -PORCH / 2 + 0.15);
    const step = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, 0.3), mats.kerb);
    step.position.set(0, 0.08, 0.15);
    g.add(ceil, porchFloor, step);
    // Roof sloping back from the parapet.
    const L = 6;
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(W, L), mats.roof);
    roof.rotation.x = -(Math.PI / 2 - ROOF_T);
    roof.position.set(0, H + (Math.sin(ROOF_T) * L) / 2, -0.25 - (Math.cos(ROOF_T) * L) / 2);
    g.add(roof);
    // Party-wall pilaster on one edge (plus the first house's other edge).
    const party = new THREE.BoxGeometry(0.16, H + 0.3, 0.3);
    const pa = new THREE.Mesh(party, mats.party);
    pa.position.set(W / 2, (H + 0.3) / 2, 0.06);
    g.add(pa);
    if (i === 0) {
      const pb = pa.clone();
      pb.position.x = -W / 2;
      g.add(pb);
    }
    // Front yard, wall, pillars and gate.
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(W, YARD), mats.yard);
    yard.rotation.x = -Math.PI / 2;
    yard.position.set(0, 0.02, YARD / 2);
    g.add(yard);
    const segW = W / 2 - 0.21 - 0.95;
    for (const s of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(segW, 1.1, 0.18), wallMat);
      wall.position.set(s * (0.95 + segW / 2), 0.55, YARD);
      g.add(wall);
    }
    for (const px of i === 0 ? [-W / 2, W / 2] : [W / 2]) {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(px, 0.75, YARD);
      const cap = new THREE.Mesh(capGeo, mats.cap);
      cap.position.set(px, 1.5 + 0.21, YARD);
      g.add(pillar, cap);
    }
    for (const px of [-0.95, 0.95]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.35, 0.22), pillarMat);
      post.position.set(px, 0.675, YARD);
      g.add(post);
    }
    const gate = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.15), mats.gate);
    gate.position.set(0, 0.62, YARD);
    g.add(gate);

    const z = Z0 + i * W;
    g.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    g.position.set(side * XF, 0, z);
    scene.add(g);
    houses.push({ group: g, mat, wallMat, pillarMat, side, index: n, z });
  }
  let n = 0;
  for (let i = 0; i < N; i++) {
    buildHouse(-1, i, n++);
    buildHouse(1, i, n++);
  }

  // Distant cross streets at both ends.
  const farImg = await loadImage(STREET_URL);
  const farCanvas = document.createElement('canvas');
  farCanvas.width = 1200;
  farCanvas.height = 760;
  farCanvas.getContext('2d').drawImage(farImg, 0, 0);
  const farTex = makeTex(farCanvas, [3, 1]);
  for (const zSign of [-1, 1]) {
    const far = new THREE.Mesh(new THREE.PlaneGeometry(42, 9), basic({ map: farTex }));
    far.position.set(0, 4.5, zSign * ((N * W) / 2 + 9));
    if (zSign > 0) far.rotation.y = Math.PI;
    scene.add(far);
  }

  // --- Sprite textures ---
  const spriteTex = {};
  const flipped = new Map();
  const ids = Object.keys(SPRITES);
  let done = 0;
  const totalFrames = ids.reduce((a, id) => a + SPRITES[id].frames.length, 0) + ERAS.length * 2;
  const progress = () => onLoad?.(Math.min(1, ++done / totalFrames));
  for (const id of ids) {
    const def = SPRITES[id];
    spriteTex[id] = await Promise.all(
      def.frames.map(async (frame) => {
        const img = await loadImage(toDataUrl(frame));
        const c = document.createElement('canvas');
        const scale = Math.min(2.4, 512 / Math.max(def.w, def.h));
        c.width = Math.round(def.w * scale);
        c.height = Math.round(def.h * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        progress();
        return makeTex(c);
      }),
    );
  }
  const getTex = (id, f, flip) => {
    const t = spriteTex[id][f];
    if (!flip) return t;
    if (!flipped.has(t)) {
      const c = t.clone();
      c.repeat.x = -1;
      c.offset.x = 1;
      c.needsUpdate = true;
      flipped.set(t, c);
    }
    return flipped.get(t);
  };

  // A few painted clouds in the sky.
  for (const [x, y, z, s] of [[-18, 26, -62, 1], [16, 30, -58, 1.3], [-4, 33, -75, 1.1], [24, 24, 55, 1], [-22, 28, 62, 1.2], [4, 22, -48, 0.8]]) {
    const def = SPRITES.cloud;
    const m = new THREE.SpriteMaterial({ map: getTex('cloud', 0), transparent: true, fog: false, depthWrite: false });
    tintables.push(m);
    const c = new THREE.Sprite(m);
    c.scale.set((def.meters * s * def.w) / def.h, def.meters * s, 1);
    c.position.set(x, y, z);
    scene.add(c);
  }

  // Soft round texture for steam, smoke and sparks.
  const puff = (() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return makeTex(c);
  })();

  // --- Era assets ---
  const eraState = ERAS.map(() => ({ facades: [], walls: [], group: new THREE.Group(), anims: [], emitters: [] }));
  eraState.forEach((st) => {
    st.group.visible = false;
    scene.add(st.group);
  });

  function sprite(k, id, { x, z, y = 0, flip = false, scale = 1, fps = 2, glow = false, fact } = {}) {
    const def = SPRITES[id];
    const mat = new THREE.SpriteMaterial({ map: getTex(id, 0, flip), transparent: true, alphaTest: 0.08, fog: !glow });
    if (!glow) tintables.push(mat);
    const s = new THREE.Sprite(mat);
    const hM = def.meters * scale;
    s.scale.set((hM * def.w) / def.h, hM, 1);
    s.center.set(0.5, 0);
    s.position.set(x, y, z);
    s.userData = { fact: fact === undefined ? def.fact : fact, id, flip, fps, base: s.position.clone() };
    s.renderOrder = 1;
    eraState[k].group.add(s);
    return s;
  }

  // Frame flipping for every sprite with more than one frame.
  function animateFrames(k) {
    eraState[k].group.traverse((o) => {
      if (!o.isSprite || !o.userData.id) return;
      const { id, flip, fps } = o.userData;
      const frames = SPRITES[id].frames.length;
      if (frames < 2) return;
      const phase = Math.random() * 3;
      eraState[k].anims.push((t) => {
        const f = Math.floor((t + phase) * fps) % frames;
        o.material.map = getTex(id, f, flip);
      });
    });
  }

  // Walkers: move along z between a and b at speed v (looping), with a small bob.
  function walk(k, s, a, b, v, bob = 0.03) {
    const len = Math.abs(b - a);
    const dir = Math.sign(b - a);
    const offset = Math.random() * len;
    eraState[k].anims.push((t) => {
      const d = (t * v + offset) % len;
      s.position.z = a + dir * d;
      s.position.y = s.userData.base.y + Math.abs(Math.sin(t * 6)) * bob;
    });
  }

  function steam(k, x, y, z, count = 7, spread = 0.25) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0.6 });
      const p = new THREE.Sprite(m);
      eraState[k].group.add(p);
      const ph = i / count;
      eraState[k].anims.push((t) => {
        const life = (t * 0.45 + ph) % 1;
        p.position.set(x + Math.sin((t + i) * 1.3) * spread * life, y + life * 1.4, z);
        const sc = 0.25 + life * 0.7;
        p.scale.set(sc, sc, 1);
        m.opacity = 0.55 * (1 - life);
      });
    }
  }

  // Positions relative to the camera's path during each era.
  const zStart = (k) => CAM_Z0 + ((CAM_Z1 - CAM_Z0) * (k * ERA_SECONDS)) / LOOP;
  const porch = (side) => side * (XF - 0.55);
  const yardX = (side, d = 1.2) => side * (XW + d);

  // Street lamps per era.
  function lamps(k, style) {
    const g = eraState[k].group;
    for (let z = -50; z <= 50; z += 11) {
      const x = RX + KERB * 0.5;
      if (style === 'lantern') {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6), mats.dark);
        post.position.set(x, 1.6, z);
        g.add(post);
        sprite(k, 'lampLantern', { x, y: 3.1, z, glow: true, fact: null });
      } else if (style === 'pole') {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 7.6, 6), mats.wood);
        pole.position.set(x, 3.8, z);
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.6), mats.wood);
        bar.position.set(x, 7.2, z);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), mats.wood);
        lamp.position.set(x - 0.45, 5.6, z);
        g.add(pole, bar, lamp);
      } else {
        const tall = style === 'modern' ? 6.8 : 7.4;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, style === 'modern' ? 0.09 : 0.15, tall, 8), style === 'modern' ? mats.steel : mats.pole);
        pole.position.set(x, tall / 2, z);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.07, 0.07), style === 'modern' ? mats.steel : mats.pole);
        arm.position.set(x - 0.8, tall - 0.1, z);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.25), style === 'modern' ? mats.dark : basic({ color: 0xd98c3a }));
        head.position.set(x - 1.5, tall - 0.2, z);
        g.add(pole, arm, head);
      }
    }
    if (style === 'pole') {
      // Sagging overhead wires between the wooden poles.
      const pts = [];
      for (let z = -50; z < 50; z += 11) {
        for (let s = 0; s <= 10; s++) {
          const zz = z + (11 * s) / 10;
          pts.push(new THREE.Vector3(RX + KERB * 0.5 + 0.6, 7.1 - Math.sin((Math.PI * s) / 10) * 0.45, zz));
        }
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      g.add(new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x2a2a2a })));
      const geo2 = geo.clone().translate(-0.9, 0, 0);
      g.add(new THREE.Line(geo2, new THREE.LineBasicMaterial({ color: 0x2a2a2a })));
    }
  }

  // Attach an object to a house (house-local coordinates) inside an era group.
  function onHouse(k, h, obj, local) {
    h.group.updateMatrixWorld();
    const p = h.group.localToWorld(local.clone());
    obj.position.copy(p);
    obj.rotation.y = h.group.rotation.y;
    eraState[k].group.add(obj);
    return obj;
  }

  function laundry(k, h, seed) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2, 5), mats.bamboo);
    pole.rotation.x = Math.PI / 2;
    pole.position.set(0, 0, 1);
    g.add(pole);
    const colors = [0xf4f1ea, 0x6d8ab8, 0xd46a7e, 0xe8c35c, 0x8bb88a];
    for (let i = 0; i < 3; i++) {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.55), basic({ color: colors[(seed + i) % colors.length], side: THREE.DoubleSide }));
      cloth.geometry.translate(0, -0.28, 0);
      cloth.position.set(0, 0, 0.6 + i * 0.5);
      cloth.rotation.y = Math.PI / 2;
      g.add(cloth);
      eraState[k].anims.push((t) => {
        cloth.rotation.x = Math.sin(t * 1.6 + i + seed) * 0.12;
      });
    }
    onHouse(k, h, g, new THREE.Vector3(-1.21 + (seed % 2) * 2.42, LOWER + 1.35, 0));
  }

  function antenna(k, h, seed) {
    const g = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.2, 4), mats.dark);
    mast.position.y = 1.1;
    g.add(mast);
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9 - i * 0.12, 0.025, 0.025), mats.dark);
      bar.position.y = 1.4 + i * 0.22;
      g.add(bar);
    }
    g.rotation.y = seed;
    onHouse(k, h, g, new THREE.Vector3(-1 + (seed % 3), H + 1.3, -2.8));
  }

  function scaffold(k, h) {
    const g = new THREE.Group();
    const xs = [-W / 2 + 0.3, 0, W / 2 - 0.3];
    for (const x of xs)
      for (const z of [0.35, 1.0]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, H + 0.6, 5), mats.steel);
        p.position.set(x, (H + 0.6) / 2, z);
        g.add(p);
      }
    for (const y of [1.9, 3.7, 5.5, 7.3]) {
      for (const z of [0.35, 1.0]) {
        const r = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, W - 0.6, 5), mats.steel);
        r.rotation.z = Math.PI / 2;
        r.position.set(0, y, z);
        g.add(r);
      }
      const plank = new THREE.Mesh(new THREE.BoxGeometry(W - 0.5, 0.05, 0.6), mats.plank);
      plank.position.set(0, y - 0.03, 0.68);
      g.add(plank);
    }
    onHouse(k, h, g, new THREE.Vector3(0, 0, 0));
  }

  // Houses near a given z on each side.
  const houseAt = (side, z) => houses.filter((h) => h.side === side).reduce((a, b) => (Math.abs(b.z - z) < Math.abs(a.z - z) ? b : a));
  // Porch/yard characters line up with a house's see-through gate.
  const gateZ = (side, z, off = 0) => houseAt(side, z).z + off;
  // Just in front of a front wall (road side), for signs.
  const wallFront = (side) => side * (XW - 0.13);

  // ---------- Era scenes ----------
  const sparks = []; // live firecracker particles
  let bursts = [];

  function build2020s(k) {
    const z0 = zStart(k);
    lamps(k, 'modern');
    sprite(k, 'tourist', { x: 0.9, z: z0 - 7 });
    sprite(k, 'selfieCouple', { x: -2.3, z: z0 - 11 });
    sprite(k, 'cat', { x: -XW, y: 1.1, z: z0 - 7 });
    sprite(k, 'workshopSign', { x: XW - 0.45, z: z0 - 8.5 });
    const cyc = sprite(k, 'cyclist', { x: 1.7, z: z0 });
    walk(k, cyc, z0 - 30, z0 + 6, 3.2);
    const car = sprite(k, 'carModern', { x: 2.5, z: z0 - 15 });
    car.userData.fact = null;
    sprite(k, 'carModern', { x: -2.55, z: z0 - 22, fact: null });
    for (const [side, dz] of [[-1, -16], [1, -4], [1, -19], [-1, -27]]) sprite(k, 'frangipani', { x: yardX(side, 1.3), z: z0 + dz, fact: null });
    // Double yellow lines.
    for (const s of [-1, 1])
      for (const off of [0.2, 0.34]) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 160), mats.yellow);
        line.rotation.x = -Math.PI / 2;
        line.position.set(s * (RX - off), 0.04, 0);
        eraState[k].group.add(line);
      }
  }

  function build1990s(k) {
    const z0 = zStart(k);
    lamps(k, 'sodium');
    for (const [side, dz] of [[-1, -7], [1, -13]]) {
      const h = houseAt(side, z0 + dz);
      scaffold(k, h);
      sprite(k, 'painter', { x: side * (XF - 0.7), y: 3.7, z: h.z + (side < 0 ? -1 : 1) });
    }
    sprite(k, 'plaque', { x: wallFront(-1), y: 0.7, z: gateZ(-1, z0 - 8, 1.6) });
    sprite(k, 'car90s', { x: 2.55, z: z0 - 9, fact: null });
    sprite(k, 'car90s', { x: -2.55, z: z0 - 17, fact: null });
    sprite(k, 'uncle', { x: porch(1), z: gateZ(1, z0 - 9) });
    const cyc = sprite(k, 'cyclist', { x: -1.2, z: z0 });
    walk(k, cyc, z0 - 28, z0 + 5, 2.6);
    for (const [side, dz] of [[1, -6], [-1, -20]]) sprite(k, 'frangipani', { x: yardX(side, 1.3), z: z0 + dz, scale: 0.75, fact: null });
    for (const s of [-1, 1])
      for (const off of [0.2, 0.34]) {
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 160), mats.yellow);
        line.rotation.x = -Math.PI / 2;
        line.position.set(s * (RX - off), 0.04, 0);
        eraState[k].group.add(line);
      }
  }

  function build1980s(k) {
    const z0 = zStart(k);
    lamps(k, 'sodium');
    houses.forEach((h, i) => antenna(k, h, i));
    for (const [side, dz, seed] of [[-1, -6, 1], [1, -10, 2], [-1, -16, 3], [1, -14, 4]]) laundry(k, houseAt(side, z0 + dz), seed);
    sprite(k, 'car80s', { x: 2.55, z: z0 - 8 });
    sprite(k, 'car80s', { x: -2.55, z: z0 - 13, fact: null });
    const moto = sprite(k, 'moto', { x: 1.1, z: z0 });
    walk(k, moto, z0 - 30, z0 + 6, 4.2, 0.01);
    const movers = sprite(k, 'movers', { x: -3.1, z: z0 - 9 });
    eraState[k].anims.push((t) => {
      movers.position.x = -3.1 - Math.abs(Math.sin(t * 0.4)) * 1.2;
    });
    sprite(k, 'toLet', { x: wallFront(1), y: 0.45, z: gateZ(1, z0 - 9.5, 1.6) });
    sprite(k, 'uncle', { x: porch(-1), z: gateZ(-1, z0 - 7) });
    for (const s of [-1, 1]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 160), mats.yellow);
      line.rotation.x = -Math.PI / 2;
      line.position.set(s * (RX - 0.2), 0.04, 0);
      eraState[k].group.add(line);
    }
  }

  function build1960s(k) {
    const z0 = zStart(k);
    lamps(k, 'pole');
    for (const [side, dz, seed] of [[1, -7, 0], [-1, -12, 2], [1, -17, 3]]) laundry(k, houseAt(side, z0 + dz), seed);
    const cart = sprite(k, 'hawkerCart', { x: 0.7, z: z0 - 20 });
    const boy = sprite(k, 'clapperBoy', { x: -0.4, z: z0 - 17, fps: 4 });
    eraState[k].anims.push((t, local) => {
      const z = z0 - 22 + Math.min(local, 11) * 1.0;
      cart.position.z = z;
      boy.position.z = z + 2.6;
      boy.position.y = Math.abs(Math.sin(t * 7)) * 0.03;
    });
    steam(k, 0.7 + 0.49, 1.1, 0, 6, 0.12);
    // keep the cart's steam with the cart
    const steamSprites = eraState[k].group.children.slice(-6);
    eraState[k].anims.push(() => steamSprites.forEach((p) => (p.position.z = cart.position.z)));
    eraState[k].toktok = boy;

    const seller = sprite(k, 'basketSeller', { x: -2.4, z: z0 });
    walk(k, seller, z0 - 26, z0 + 2, 0.9);
    sprite(k, 'banyan', { x: XW + 2.2, z: z0 - 10, scale: 0.85, fact: 'kuehchang' });
    sprite(k, 'kuehChangStall', { x: XW - 0.5, z: z0 - 8 });
    const tri = sprite(k, 'trishaw', { x: -1.3, z: z0 });
    walk(k, tri, z0 - 30, z0 + 4, 1.7, 0.015);
    sprite(k, 'chaptehGirl', { x: -XW + 0.75, z: z0 - 7, fps: 2.5 });
    const ch = sprite(k, 'chapteh', { x: -XW + 0.75, y: 0.9, z: z0 - 6.95 });
    eraState[k].anims.push((t) => {
      const p = (t * 1.25) % 1;
      ch.position.y = 0.55 + Math.sin(p * Math.PI) * 1.3;
    });
    sprite(k, 'fiveStones', { x: XW - 0.7, z: z0 - 6 });
    const steamZ = gateZ(1, z0 - 13, -0.4);
    sprite(k, 'nyonyaSteam', { x: XW - 0.55, z: steamZ });
    steam(k, XW - 0.55 + 0.32, 0.8, steamZ);

    // Dusk: lanterns, a tok panjang through an open door, family visit, firecrackers.
    const night = new THREE.Group();
    night.visible = false;
    eraState[k].group.add(night);
    eraState[k].night = night;
    const lanternSprites = [];
    for (const [side, dz] of [[-1, -6], [1, -8], [-1, -10], [1, -12], [-1, -14], [1, -16], [-1, -18]]) {
      const l = sprite(k, 'lantern', { x: side * (XF - 0.35), y: LOWER - 0.8, z: z0 + dz, glow: true });
      eraState[k].group.remove(l);
      night.add(l);
      lanternSprites.push(l);
    }
    eraState[k].anims.push((t) => lanternSprites.forEach((l, i) => (l.material.rotation = Math.sin(t * 1.4 + i) * 0.08)));
    const tp = sprite(k, 'tokPanjang', { x: -(XF + PORCH - 0.12), y: 0.2, z: gateZ(-1, z0 - 9), glow: true });
    eraState[k].group.remove(tp);
    night.add(tp);
    const fcZ = gateZ(-1, z0 - 10.5, 0.55);
    const fc = sprite(k, 'firecrackers', { x: -(XF - 0.4), y: 1.05, z: fcZ });
    eraState[k].group.remove(fc);
    night.add(fc);
    const fam = sprite(k, 'familyCny', { x: -0.9, z: z0 - 16 });
    eraState[k].group.remove(fam);
    night.add(fam);
    eraState[k].anims.push((t, local) => {
      fam.position.z = z0 - 18 + Math.max(0, local - 6) * 1.1;
    });
    bursts = [
      { at: 8.0, x: -(XF - 0.4), z: fcZ, fired: false },
      { at: 9.7, x: XW - 0.4, z: z0 - 15, fired: false },
      { at: 11.0, x: -(XF - 0.4), z: fcZ, fired: false },
    ];
  }

  function build1930s(k) {
    const z0 = zStart(k);
    lamps(k, 'lantern');
    // Home cooks at their gates: pounding rempah, steaming kueh, selling ang ku kueh.
    sprite(k, 'nyonyaPound', { x: -(XW - 0.5), z: gateZ(-1, z0 - 8) });
    const sz = gateZ(-1, z0 - 14, -0.3);
    sprite(k, 'nyonyaSteam', { x: -(XW - 0.55), z: sz });
    steam(k, -(XW - 0.55) + 0.32, 0.8, sz);
    sprite(k, 'nyonyaMould', { x: XW - 0.65, z: gateZ(1, z0 - 10) });
    const baba = sprite(k, 'baba', { x: 0.7, z: z0 });
    walk(k, baba, z0 - 30, z0 + 3, 1.1);
    const ny = sprite(k, 'nyonyaWalk', { x: -1.0, z: z0 });
    walk(k, ny, z0 - 26, z0 + 2, 0.9);
    const tri = sprite(k, 'trishaw', { x: 1.9, z: z0, flip: true });
    walk(k, tri, z0 - 34, z0 + 6, 1.6, 0.015);
    for (const [side, dz] of [[-1, -4], [1, -12], [-1, -20], [1, -26], [-1, -32], [1, -2]]) sprite(k, 'coconut', { x: side * (XF + 7 + (dz % 3)), z: z0 + dz, scale: 1.5, fact: null });
  }

  const builders = { '2020s': build2020s, '1990s': build1990s, '1980s': build1980s, '1960s': build1960s, '1930s': build1930s };

  // Facade + wall textures per era.
  async function prepareEra(k) {
    const era = ERAS[k];
    eraState[k].facades = await Promise.all(houses.map(async (h) => makeTex(await facadeCanvas(era, h.index))));
    progress();
    eraState[k].walls = houses.map((h) => {
      const wall = era.walls[h.index % era.walls.length];
      return { tex: makeTex(latticeCanvas(wall), [1, 1]), color: new THREE.Color(wall) };
    });
    builders[era.id](k);
    animateFrames(k);
    progress();
  }
  for (let k = 0; k < ERAS.length; k++) await prepareEra(k);

  // ---------- Era switching ----------
  let eraIndex = -1;
  const sky = { top: new THREE.Color(), bottom: new THREE.Color() };
  function applyEra(k) {
    eraIndex = k;
    const era = ERAS[k];
    houses.forEach((h, i) => {
      h.mat.map = eraState[k].facades[i];
      h.mat.needsUpdate = true;
      h.wallMat.map = eraState[k].walls[i].tex;
      h.wallMat.needsUpdate = true;
      h.pillarMat.color.copy(eraState[k].walls[i].color);
    });
    mats.road.map = roadTex[era.road];
    mats.road.needsUpdate = true;
    eraState.forEach((st, j) => (st.group.visible = j === k));
    if (eraState[k].night) eraState[k].night.visible = false;
    bursts.forEach((b) => (b.fired = false));
    canvas.style.filter = painted ? 'none' : era.filter;
    paintTarget.sepia = era.paint.sepia;
    paintTarget.sat = era.paint.sat;
    sfx.setAmbience({ '2020s': 'traffic', '1990s': 'town', '1980s': 'traffic', '1960s': 'birds', '1930s': 'birds' }[era.id]);
    onEra?.(k);
  }

  function setSky(k, dusk) {
    const era = ERAS[k];
    const top = new THREE.Color(era.sky[0]);
    const bottom = new THREE.Color(era.sky[1]);
    if (era.dusk && dusk > 0) {
      top.lerp(new THREE.Color(era.dusk[0]), dusk);
      bottom.lerp(new THREE.Color(era.dusk[1]), dusk);
    }
    if (!top.equals(sky.top) || !bottom.equals(sky.bottom)) {
      sky.top.copy(top);
      sky.bottom.copy(bottom);
      const ctx = skyCanvas.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, `#${top.getHexString()}`);
      g.addColorStop(0.62, `#${bottom.getHexString()}`);
      g.addColorStop(1, `#${bottom.getHexString()}`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 4, 256);
      skyTex.needsUpdate = true;
      scene.fog.color.copy(bottom);
    }
  }

  let tint = 1;
  function setTint(v) {
    if (Math.abs(v - tint) < 0.002) return;
    tint = v;
    // sRGB values, so the dusk tint looks as dark as intended.
    const c = new THREE.Color().setRGB(lerp(0.42, 1, v), lerp(0.38, 1, v), lerp(0.56, 1, v), THREE.SRGBColorSpace);
    tintables.forEach((m) => m.color.copy(c));
    houses.forEach((h) => h.pillarMat.color.copy(eraState[eraIndex].walls[houses.indexOf(h)].color).multiply(c));
  }

  // ---------- Firecracker particles ----------
  const sparkMat = () => new THREE.SpriteMaterial({ map: puff, color: 0xffb347, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  function burst(b) {
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(sparkMat());
      s.position.set(b.x, 1.1 + Math.random() * 0.6, b.z);
      s.scale.set(0.12, 0.12, 1);
      s.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3), life: 0.6 + Math.random() * 0.5, age: 0 };
      scene.add(s);
      sparks.push(s);
    }
    for (let i = 0; i < 6; i++) {
      const m = new THREE.SpriteMaterial({ map: puff, color: 0xd9d4cc, transparent: true, depthWrite: false, opacity: 0.5 });
      const s = new THREE.Sprite(m);
      s.position.set(b.x + (Math.random() - 0.5), 1 + Math.random(), b.z + (Math.random() - 0.5));
      s.scale.set(0.6, 0.6, 1);
      s.userData = { v: new THREE.Vector3(0, 0.4, 0), life: 2.2, age: 0, smoke: true };
      scene.add(s);
      sparks.push(s);
    }
    sfx.crackle();
  }
  function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      const u = s.userData;
      u.age += dt;
      if (u.age > u.life) {
        scene.remove(s);
        s.material.dispose();
        sparks.splice(i, 1);
        continue;
      }
      if (!u.smoke) u.v.y -= 4 * dt;
      s.position.addScaledVector(u.v, dt);
      const k = u.age / u.life;
      if (u.smoke) {
        const sc = 0.6 + k * 1.6;
        s.scale.set(sc, sc, 1);
        s.material.opacity = 0.45 * (1 - k);
      } else s.material.opacity = 1 - k;
    }
  }

  // ---------- Camera, input, loop ----------
  let loopT = 0;
  let paused = false;
  let userYaw = 0;
  let userPitch = 0;
  let gyro = null;
  let lastTok = 0;
  const clock = new THREE.Clock();

  // The bottom panel covers part of the screen, so the view is shifted up:
  // the horizon sits about a third of the way down, where people can see it.
  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const portrait = w < h;
    const extra = portrait ? 0.26 : 0.18;
    camera.fov = portrait ? 76 : 60;
    camera.setViewOffset(w, h * (1 + extra), 0, h * extra * 0.95, w, h);
    camera.updateProjectionMatrix();
    // The painterly filter is the costly part, so it runs at a capped resolution.
    const pr = Math.min(window.devicePixelRatio || 1, 1.5);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    paintPass.uniforms.resolution.value.set(w * pr, h * pr);
    antiquePass.uniforms.resolution.value.set(w * pr, h * pr);
  }
  resize();
  window.addEventListener('resize', resize);

  function onOrient(e) {
    if (e.alpha == null) return;
    if (!gyro.base) gyro.base = { a: e.alpha, b: e.beta };
    let da = e.alpha - gyro.base.a;
    if (da > 180) da -= 360;
    if (da < -180) da += 360;
    gyro.yaw = THREE.MathUtils.degToRad(da);
    gyro.pitch = THREE.MathUtils.degToRad(Math.max(-40, Math.min(40, e.beta - gyro.base.b)));
  }

  let raf = 0;
  let running = false;
  function frame() {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, clock.getDelta());
    if (!paused) loopT = (loopT + dt) % LOOP;
    const k = Math.floor(loopT / ERA_SECONDS) % ERAS.length;
    const local = loopT - k * ERA_SECONDS;
    if (k !== eraIndex) applyEra(k);

    // Dusk in the 1950s–60s era.
    const dusk = ERAS[k].dusk ? smooth(5.5, 7.5, local) : 0;
    setSky(k, dusk);
    setTint(1 - dusk);
    if (eraState[k].night) eraState[k].night.visible = dusk > 0.35;
    for (const b of bursts) {
      if (k === 3 && !b.fired && local >= b.at) {
        b.fired = true;
        burst(b);
      }
    }
    updateSparks(dt);

    const t = clock.elapsedTime;
    eraState[k].anims.forEach((fn) => fn(t, local));

    // Tok-tok clapper while the noodle cart is near.
    const boy = eraState[k].toktok;
    if (boy && !paused && t - lastTok > 0.42 && Math.abs(boy.position.z - camera.position.z) < 20) {
      lastTok = t;
      sfx.tok(0.45, 1 + Math.random() * 0.06);
    }

    const camZ = lerp(CAM_Z0, CAM_Z1, loopT / LOOP);
    camera.position.set(0, 1.62 + Math.sin(t * 2.2) * 0.012, camZ);
    let yaw;
    let pitch;
    if (gyro && gyro.yaw != null) {
      yaw = gyro.yaw;
      pitch = gyro.pitch + 0.03;
    } else {
      yaw = 0.62 * Math.sin((2 * Math.PI * local) / ERA_SECONDS) + userYaw;
      pitch = userPitch;
    }
    camera.rotation.set(pitch, yaw, 0);
    if (painted) {
      const au = antiquePass.uniforms;
      au.sepia.value += (paintTarget.sepia - au.sepia.value) * Math.min(1, dt * 2.5);
      au.sat.value += (paintTarget.sat - au.sat.value) * Math.min(1, dt * 2.5);
      au.time.value = t;
      paintPass.uniforms.time.value = t;
      composer.render(dt);
    } else {
      renderer.render(scene, camera);
    }
  }

  // Drag to look around.
  let drag = null;
  const onDown = (e) => {
    drag = { x: e.clientX, y: e.clientY, moved: 0 };
  };
  const onMove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    userYaw += dx * 0.005;
    userPitch = Math.max(-0.5, Math.min(0.6, userPitch + dy * 0.004));
  };
  const raycaster = new THREE.Raycaster();
  raycaster.camera = camera;
  const onUp = (e) => {
    if (drag && drag.moved < 8) {
      const r = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(eraState[eraIndex].group.children, true).filter((h) => h.object.isSprite && h.object.userData.fact && h.object.visible && h.object.parent.visible);
      if (hits.length) onPick?.(hits[0].object.userData.fact);
    }
    drag = null;
  };
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  // ---------- Life-size export (for AR) ----------
  async function exportLifeSize() {
    const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
    const group = new THREE.Group();
    const left = houses.filter((h) => h.side < 0).slice(3, 7);
    left.forEach((h, i) => {
      const clone = h.group.clone(true);
      clone.rotation.set(0, 0, 0);
      clone.position.set((i - 1.5) * W, 0, 0);
      clone.traverse((o) => {
        if (o.isMesh) o.material = o.material.clone();
      });
      group.add(clone);
    });
    const exporter = new GLTFExporter();
    const glb = await exporter.parseAsync(group, { binary: true, maxTextureSize: 1024 });
    return URL.createObjectURL(new Blob([glb], { type: 'model/gltf-binary' }));
  }

  return {
    start() {
      if (running) return;
      running = true;
      clock.getDelta();
      frame();
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    setPaused(v) {
      paused = v;
    },
    isPaused: () => paused,
    jumpToEra(k) {
      loopT = k * ERA_SECONDS + 0.01;
      userYaw = 0;
      userPitch = 0;
    },
    progress: () => loopT / LOOP,
    async enableGyro(on) {
      if (!on) {
        window.removeEventListener('deviceorientation', onOrient);
        gyro = null;
        return true;
      }
      const DOE = window.DeviceOrientationEvent;
      if (DOE && typeof DOE.requestPermission === 'function') {
        const res = await DOE.requestPermission().catch(() => 'denied');
        if (res !== 'granted') return false;
      }
      gyro = { base: null, yaw: null, pitch: 0 };
      window.addEventListener('deviceorientation', onOrient);
      return true;
    },
    exportLifeSize,
    setPainted(v) {
      painted = v;
      canvas.style.filter = painted || eraIndex < 0 ? 'none' : ERAS[eraIndex].filter;
    },
    // Call after the user turns sound on, to start this era's ambience.
    refreshSound() {
      if (eraIndex >= 0) sfx.setAmbience({ '2020s': 'traffic', '1990s': 'town', '1980s': 'traffic', '1960s': 'birds', '1930s': 'birds' }[ERAS[eraIndex].id]);
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      sfx.stopAudio();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('deviceorientation', onOrient);
      canvas.removeEventListener('pointerdown', onDown);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (o.material.map) o.material.map.dispose();
          o.material.dispose();
        }
      });
      renderer.dispose();
    },
  };
}
