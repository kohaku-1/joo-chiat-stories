// Shared look for every 3D thing: flat toon shading with three tones, drawn
// with ink outlines by OutlineEffect (see createRenderer), plus soft contact
// shadows so people and props sit on the ground instead of floating.
import * as THREE from 'three';
import { OutlineEffect } from 'three/examples/jsm/effects/OutlineEffect.js';

export const INK = '#2B2226';

let gradient = null;
function gradientMap() {
  if (gradient) return gradient;
  // Shadow, mid, lit. Nearest filtering keeps the bands crisp.
  const data = new Uint8Array([150, 150, 150, 255, 205, 205, 205, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = THREE.NearestFilter;
  gradient.magFilter = THREE.NearestFilter;
  gradient.generateMipmaps = false;
  gradient.needsUpdate = true;
  return gradient;
}

const cache = new Map();

// One shared material per colour (and options), so draw state is reused.
// opts: { map, side, transparent, opacity, outline: false | thickness }
export function toon(color, opts = {}) {
  const key = `${color}|${opts.map?.uuid || ''}|${opts.side || 0}|${opts.transparent ? 1 : 0}|${opts.opacity ?? 1}|${opts.outline ?? 'd'}`;
  if (cache.has(key)) return cache.get(key);
  const m = new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: gradientMap(),
    map: opts.map || null,
    side: opts.side ?? THREE.FrontSide,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity ?? 1,
  });
  if (opts.outline === false) m.userData.outlineParameters = { visible: false };
  else if (typeof opts.outline === 'number') m.userData.outlineParameters = { thickness: opts.outline };
  cache.set(key, m);
  return m;
}

// A fresh (unshared) toon material, for things whose colour animates.
export function toonUnique(color, opts = {}) {
  const m = new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: gradientMap(), map: opts.map || null, side: opts.side ?? THREE.FrontSide, transparent: Boolean(opts.transparent), opacity: opts.opacity ?? 1 });
  if (opts.outline === false) m.userData.outlineParameters = { visible: false };
  return m;
}

// Unlit flat colour (sky cards, glows, paper), no outline.
export function flat(color, opts = {}) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), ...opts });
  m.userData.outlineParameters = { visible: false };
  return m;
}

let shadowTex = null;
function shadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(30,22,26,0.55)');
  g.addColorStop(0.6, 'rgba(30,22,26,0.22)');
  g.addColorStop(1, 'rgba(30,22,26,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

// Soft oval shadow on the ground (y = 0.01). rx along x, rz along z.
export function blobShadow(rx = 0.35, rz = rx) {
  const mat = new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false });
  mat.userData.outlineParameters = { visible: false };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2, rz * 2), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.01;
  m.renderOrder = -1;
  return m;
}

// Standard lights for toon shading: soft sky fill plus a warm sun.
export function addLights(scene, { sun = 0xfff1d6, sky = 0xdcecff, ground = 0xd8c3a5, intensity = 1 } = {}) {
  const hemi = new THREE.HemisphereLight(sky, ground, 1.6 * intensity);
  const dir = new THREE.DirectionalLight(sun, 2.2 * intensity);
  dir.position.set(-6, 12, 9);
  scene.add(hemi, dir);
  return { hemi, dir };
}

// Renderer wrapped in OutlineEffect. Call effect.render(scene, camera).
// thickness is relative to screen size, so outlines look the same at any scale
// (a full street or a palm-sized AR card).
export function createRenderer(canvas, { alpha = false, thickness = 0.0032 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (alpha) renderer.setClearColor(0x000000, 0);
  const effect = new OutlineEffect(renderer, { defaultThickness: thickness, defaultColor: new THREE.Color(INK).toArray(), defaultAlpha: 0.9, defaultKeepAlive: true });
  // OutlineEffect's first pass uses renderer.autoClear = effect.autoClear but never
  // sets it, so without this frames are drawn over the previous one (pale ghosts).
  effect.autoClear = true;
  return { renderer, effect };
}

// Small helpers used by many builders.
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const easeOut = (t) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeInOut = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

// Canvas texture helper (sRGB, mipmapped).
export function canvasTexture(draw, w, h, { repeat } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

// Dispose everything under an object (geometries, unique materials, textures).
// Shared toon() materials are left alone.
const shared = () => new Set(cache.values());
export function disposeTree(root) {
  const keep = shared();
  root.traverse((o) => {
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (keep.has(m)) continue;
      m.map?.dispose();
      m.dispose();
    }
  });
}
