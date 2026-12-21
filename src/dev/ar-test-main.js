// Dev-only page (devtools/ar-test.html): starts a tracker on a tap and draws
// the target outline, its axes and a 1-unit-wide box on a transparent overlay
// so poses can be checked by eye. ?ar=sim | sim-mindar | mindar | 8thwall.
// With sim-mindar, a magenta outline shows the simulator's ground truth and the
// readout gives MindAR's corner error in screen pixels.
import * as THREE from 'three';
import { createTracker } from '../ar/tracker.js';
import { TARGET } from '../world/units.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const HH = TARGET.pixels[1] / TARGET.pixels[0] / 2; // half height in target units

const ENGINES = [
  ['sim', 'sim · table'],
  ['sim&card=wall', 'sim · wall'],
  ['sim-mindar', 'sim + MindAR · table'],
  ['sim-mindar&card=wall', 'sim + MindAR · wall'],
  ['mindar', 'MindAR camera'],
  ['8thwall', '8th Wall camera'],
  ['', 'auto'],
];
const current = [params.get('ar'), params.get('card')].filter(Boolean).join('&card=');
for (const [q, label] of ENGINES) {
  const a = document.createElement('a');
  a.href = q ? `?ar=${q}` : '?';
  a.textContent = label;
  if (q === current) a.setAttribute('aria-current', 'page');
  $('engines').append(a);
}

const flatMat = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });

function label(text, color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d');
  g.font = '600 34px system-ui, sans-serif';
  g.fillStyle = 'rgba(20,14,16,0.75)';
  g.beginPath();
  g.roundRect(0, 6, Math.min(256, g.measureText(text).width + 28), 52, 14);
  g.fill();
  g.fillStyle = color;
  g.fillText(text, 14, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.set(0.24, 0.06, 1);
  s.center.set(0, 0.5);
  return s;
}

// Rectangle outline built from thin bars so it reads at any distance.
function outline(color, t = 0.008) {
  const g = new THREE.Group();
  const m = flatMat(color);
  for (const [w, h, x, y] of [
    [1 + t, t, 0, HH],
    [1 + t, t, 0, -HH],
    [t, 2 * HH, 0.5, 0],
    [t, 2 * HH, -0.5, 0],
  ]) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    bar.position.set(x, y, 0.001);
    g.add(bar);
  }
  return g;
}

function arrow(dir, color, text) {
  const g = new THREE.Group();
  const len = 0.32;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, len, 10), flatMat(color));
  shaft.position.y = len / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 14), flatMat(color));
  tip.position.y = len + 0.025;
  const tag = label(text, color);
  tag.position.y = len + 0.08;
  g.add(shaft, tip, tag);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  return g;
}

const anchor = new THREE.Group();
anchor.matrixAutoUpdate = false;
anchor.add(outline('#3ee07a'));
anchor.add(arrow(new THREE.Vector3(1, 0, 0), '#ff5a5a', '+x right'));
anchor.add(arrow(new THREE.Vector3(0, 1, 0), '#4cff8a', '+y image up'));
anchor.add(arrow(new THREE.Vector3(0, 0, 1), '#5aa8ff', '+z out of image'));
const box = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 2 * HH, 0.25)),
  new THREE.LineBasicMaterial({ color: '#ffd23e' }),
);
box.position.z = 0.125;
anchor.add(box);

const truthAnchor = new THREE.Group();
truthAnchor.matrixAutoUpdate = false;
truthAnchor.add(outline('#ff3ec8', 0.004));
truthAnchor.visible = false;

const scene = new THREE.Scene();
scene.add(anchor, truthAnchor);
const camera = new THREE.PerspectiveCamera();
camera.matrixAutoUpdate = false;

// Dev experiments (devtools/lens-debug/run-mindar.mjs): ?debug=1&tuning={...}
// overrides MindAR's tuning for this page load.
if (params.has('tuning')) window.__mindarTuning = JSON.parse(params.get('tuning'));

const stage = $('stage');
const statusEl = $('status');
const tracker = await createTracker({
  container: stage,
  onStatus: ({ state, message, engine }) => {
    statusEl.textContent = `${engine}: ${state}${message ? `. ${message}` : ''}`;
  },
});

const canvas = document.createElement('canvas');
canvas.className = 'overlay';
stage.append(canvas);
const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0x000000, 0);

function fit() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  tracker.resize(w, h);
}
new ResizeObserver(fit).observe(stage);
fit();

$('start').addEventListener('click', async () => {
  $('start').disabled = true;
  try {
    await tracker.start();
    $('start').hidden = true;
  } catch (err) {
    console.error(err);
    $('start').disabled = false;
  }
});
if ('paused' in tracker) {
  $('freeze').hidden = false;
  $('freeze').addEventListener('click', () => {
    tracker.paused = !tracker.paused;
    $('freeze').textContent = tracker.paused ? 'Move camera' : 'Freeze camera';
  });
}

const CORNERS = [
  [-0.5, -HH],
  [0.5, -HH],
  [0.5, HH],
  [-0.5, HH],
].map(([x, y]) => new THREE.Vector3(x, y, 0));
const tmp = new THREE.Matrix4();
const v = new THREE.Vector3();

// Corner positions in CSS pixels for a state.
function cornersPx(state, w, h) {
  tmp.copy(state.camera).invert().premultiply(state.projection).multiply(state.target.matrix);
  return CORNERS.map((c) => {
    v.copy(c).applyMatrix4(tmp);
    return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
  });
}

const relTarget = (state) => tmp.copy(state.camera).invert().multiply(state.target.matrix);

window.__ar = { tracker, readout: {} };

function loop() {
  const state = tracker.frame();
  camera.projectionMatrix.copy(state.projection);
  camera.projectionMatrixInverse.copy(state.projection).invert();
  camera.matrix.copy(state.camera);
  camera.matrixWorldNeedsUpdate = true; // the camera has no parent to push it
  anchor.matrix.copy(state.target.matrix);
  anchor.visible = state.target.visible || (tracker.worldTracking && state.target.everSeen);

  const r = { engine: tracker.engine, visible: state.target.visible };
  const lines = [];
  if (state.target.everSeen) {
    const rel = relTarget(state);
    const pos = new THREE.Vector3().setFromMatrixPosition(rel);
    const normal = new THREE.Vector3().setFromMatrixColumn(rel, 2).normalize();
    r.distance = pos.length();
    r.facing = THREE.MathUtils.radToDeg(normal.angleTo(pos.clone().negate()));
    lines.push(`distance ${r.distance.toFixed(2)} target widths (${(r.distance * 0.3).toFixed(2)} m for a 30 cm card)   view angle ${r.facing.toFixed(0)}°`);
    if (state.up) {
      const z = new THREE.Vector3().setFromMatrixColumn(state.target.matrix, 2).normalize();
      r.tilt = THREE.MathUtils.radToDeg(z.angleTo(state.up));
      lines.push(`target normal vs up ${r.tilt.toFixed(0)}° (${r.tilt < 35 ? 'lying flat' : r.tilt > 55 ? 'upright' : 'tilted'})`);
    }
  }
  const truth = tracker.truth?.();
  truthAnchor.visible = Boolean(truth?.target.visible);
  if (truthAnchor.visible) {
    // MindAR's camera sits at the origin, so the truth goes in camera-relative.
    truthAnchor.matrix.copy(relTarget(truth));
    if (state.target.visible) {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const a = cornersPx(state, w, h);
      const b = cornersPx(truth, w, h);
      r.cornerErrorPx = a.reduce((s, p, i) => s + Math.hypot(p[0] - b[i][0], p[1] - b[i][1]), 0) / 4;
      const dTruth = new THREE.Vector3().setFromMatrixPosition(relTarget(truth)).length();
      r.depthErrorPct = ((r.distance - dTruth) / dTruth) * 100;
      lines.push(`vs ground truth: corners off by ${r.cornerErrorPx.toFixed(1)} px, depth ${r.depthErrorPct.toFixed(1)}%`);
    }
  }
  window.__ar.readout = r;
  $('readout').textContent = lines.join('\n');
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
