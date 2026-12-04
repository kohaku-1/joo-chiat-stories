// node src/world/people.check.mjs - builds every person preset headless and
// checks the contract: budgets, no NaN after every action, feet that do not
// slide while walking, and the turntable showcase.
import assert from 'node:assert/strict';
import * as THREE from 'three';

// Just enough canvas for canvasTexture() to run without a browser.
const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const { PRESETS, createPerson, showcase } = await import('./people.js');

const TRI_BUDGET = 2000; // the person, dressed, with what they carry
const TOOL_BUDGET = 300; // plus the tool their action puts in their hands
const MESH_BUDGET = 28;
const ACTIONS = ['idle', 'walk', 'run', 'wave', 'talk', 'sit', 'read', 'pound', 'stir', 'fan', 'pedal', 'push', 'pull', 'carry-pole', 'carry', 'photo', 'chapteh', 'five-stones', 'clap-tok', 'sweep', 'paint'];

const tris = (root) => {
  let n = 0;
  let m = 0;
  let tool = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const t = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    if (o.parent.userData.tool) tool += t;
    else {
      n += t;
      m++;
    }
  });
  return [n, m, tool];
};
const finite = (root) => {
  root.updateMatrixWorld(true);
  let ok = true;
  root.traverse((o) => {
    for (const v of o.matrixWorld.elements) if (!Number.isFinite(v)) ok = false;
  });
  return ok;
};

const report = [];
for (const name of Object.keys(PRESETS)) {
  const p = createPerson(name, { seed: 3 });
  assert.ok(p.root.isObject3D && p.root.userData.person, `${name}: root`);
  assert.ok(Math.abs(p.height - PRESETS[name].height) < 1e-9, `${name}: height`);
  p.setAction(PRESETS[name].action || 'idle');
  for (let i = 0; i < 20; i++) p.update(1 / 30, i / 30, 1.2);
  const [n, m, tool] = tris(p.root);
  report.push(`${name.padEnd(20)} ${String(n).padStart(5)} tris + ${String(tool).padStart(3)} tool, ${String(m).padStart(3)} meshes`);
  assert.ok(n < TRI_BUDGET, `${name}: ${n} triangles (budget ${TRI_BUDGET})`);
  assert.ok(tool < TOOL_BUDGET, `${name}: tool ${tool} triangles (budget ${TOOL_BUDGET})`);
  assert.ok(m <= MESH_BUDGET, `${name}: ${m} meshes (budget ${MESH_BUDGET})`);

  // Feet on the ground when idle; head at about the stated height.
  p.setAction('idle');
  for (let i = 0; i < 20; i++) p.update(1 / 30, i / 30, 0);
  const box = new THREE.Box3().setFromObject(p.root);
  assert.ok(box.min.y > -0.03 && box.min.y < 0.03, `${name}: lowest point ${box.min.y.toFixed(3)}`);
  const hat = PRESETS[name].headwear;
  if (!hat) assert.ok(Math.abs(box.max.y - p.height) < 0.08 * p.height, `${name}: top ${box.max.y.toFixed(2)} vs height ${p.height}`);

  // Every action for 10 s with no NaN anywhere.
  for (const a of ACTIONS) {
    p.setAction(a);
    for (let i = 0; i < 300; i++) p.update(1 / 30, i / 30, a === 'run' ? 2.4 : a === 'idle' ? 0 : 1.2);
    assert.ok(finite(p.root), `${name}/${a}: NaN in matrices`);
  }
  p.dispose();
}

// Walk: while a foot is planted its world speed is ~0, i.e. it moves back
// relative to the hips at the root speed. Checked over several cycles.
const foot = new THREE.Vector3();
for (const [name, speed, act] of [['baba1930s', 1.1, 'walk'], ['nyonya1930s', 0.9, 'walk'], ['kid1960s', 2.4, 'run'], ['jogger2020s', 2.6, 'run'], ['local1990s', 0.5, 'walk'], ['rickshawPuller1930s', 1.3, 'pull']]) {
  const p = createPerson(name, { seed: 1 });
  const scene = new THREE.Group();
  scene.add(p.root);
  p.setAction(act);
  const dt = 1 / 120;
  let z = 0;
  for (let i = 0; i < 240; i++) {
    z += speed * dt;
    p.root.position.z = z;
    p.update(dt, i * dt, speed);
  }
  const f = p.root.getObjectByName('thighL').getObjectByName('foot');
  let slip = 0;
  let planted = 0;
  let minY = Infinity;
  const samples = [];
  for (let i = 0; i < 720; i++) {
    z += speed * dt;
    p.root.position.z = z;
    p.update(dt, i * dt, speed);
    scene.updateMatrixWorld(true);
    f.getWorldPosition(foot);
    samples.push([foot.y, foot.z]);
    minY = Math.min(minY, foot.y);
  }
  for (let i = 1; i < samples.length; i++) {
    // Planted: ankle within 3 mm of its lowest height on both samples.
    if (samples[i][0] < minY + 0.003 && samples[i - 1][0] < minY + 0.003) {
      planted++;
      slip += Math.abs(samples[i][1] - samples[i - 1][1]) / dt;
    }
  }
  assert.ok(planted > 60, `${name}: foot never planted`);
  const relSpeed = speed - slip / planted; // foot speed backwards relative to the root
  report.push(`${name.padEnd(20)} ${act} at ${speed} m/s: planted foot moves back at ${relSpeed.toFixed(3)} m/s relative to the root (${planted} samples)`);
  assert.ok(Math.abs(relSpeed - speed) < 0.1 * speed, `${name}: foot slides (${(slip / planted).toFixed(3)} m/s)`);
}

// Crossfade: switching action blends instead of snapping.
{
  const p = createPerson('hawker1960s');
  p.setAction('idle');
  p.update(0.5, 0.5, 0);
  const a = p.root.getObjectByName('shoulderR').children[0].rotation.x;
  p.setAction('stir');
  p.update(1 / 60, 0.52, 0);
  const b = p.root.getObjectByName('shoulderR').children[0].rotation.x;
  for (let i = 0; i < 30; i++) p.update(1 / 60, 0.52 + i / 60, 0);
  const c = p.root.getObjectByName('shoulderR').children[0].rotation.x;
  assert.ok(Math.abs(b - a) < Math.abs(c - a) * 0.5, 'crossfade starts near the old pose');
}

// Geometry is shared between people of the same preset.
{
  const g = (p) => {
    const out = [];
    p.root.traverse((o) => o.isMesh && out.push(o.geometry));
    return out;
  };
  const a = g(createPerson('local2020s', { seed: 1 }));
  const b = g(createPerson('local2020s', { seed: 2 }));
  assert.ok(a.filter((x) => b.includes(x)).length >= a.length - 1, 'people share geometry');
}

const sc = showcase();
assert.ok(sc.isObject3D);
const ups = [];
sc.traverse((o) => o.userData.update && ups.push(o.userData.update));
assert.ok(ups.length >= Object.keys(PRESETS).length, 'every showcase person animates');
for (let i = 0; i < 60; i++) for (const u of ups) u(1 / 30, i / 30);
assert.ok(finite(sc), 'showcase finite');

console.log(report.join('\n'));
console.log('people: all checks passed');
