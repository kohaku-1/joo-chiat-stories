// node src/world/vehicles.check.mjs - builds every vehicle and prop headless and
// checks the contract: triangle budgets, slots, crank motion, footprint, dispose.
import assert from 'node:assert/strict';
import * as THREE from 'three';

// Just enough canvas for canvasTexture() to run without a browser.
const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const V = await import('./vehicles.js');
const P = await import('./props.js');

const tris = (root) => {
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return n;
};
// Exact bounds of the solid parts (the soft blob shadow is wider on purpose).
const solidBounds = (root) => {
  root.updateMatrixWorld(true);
  const b = new THREE.Box3();
  root.traverse((o) => {
    if (o.isMesh && o.material.depthWrite !== false) b.union(new THREE.Box3().setFromObject(o, true));
  });
  return b;
};
const report = [];
const over = [];

const vehicles = {
  rickshaw: V.rickshaw(),
  trishaw: V.trishaw(),
  bicycle: V.bicycle(),
  pushcart: V.pushcart(),
  motorbike: V.motorbike(),
  ebike: V.ebike(),
};
for (const era of ['1930s', '1960s', '1980s', '1990s', '2020s']) {
  vehicles[`car ${era}`] = V.car({ era, seed: 0 });
  vehicles[`car ${era} taxi`] = V.car({ era, seed: 0, taxi: true });
}
for (const [name, v] of Object.entries(vehicles)) {
  const n = tris(v.root);
  report.push(`${name.padEnd(18)} ${n} tris`);
  if (n >= 3000) {
    const parts = [];
    v.root.traverse((o) => o.isMesh && parts.push(`${o.material.color?.getHexString()}:${o.geometry.attributes.position.count / 3}`));
    over.push(`${name}: ${n} triangles (budget 3000) ${parts.join(' ')}`);
  }
  assert.ok(v.length > 0 && v.width > 0, `${name}: length/width`);
  assert.equal(typeof v.update, 'function');
  assert.equal(typeof v.dispose, 'function');
  v.update(0.1, 0.1, 2);
  // Footprint is centred on the origin and sits on the ground.
  const b = solidBounds(v.root);
  assert.ok(Math.abs(b.min.y) < 0.03, `${name}: bottom at ${b.min.y.toFixed(3)}`);
  assert.ok(Math.abs(b.min.z + b.max.z) < 0.5, `${name}: z centre ${((b.min.z + b.max.z) / 2).toFixed(2)}`);
  assert.ok(Math.abs(b.min.x + b.max.x) < 0.3, `${name}: x centre ${((b.min.x + b.max.x) / 2).toFixed(2)}`);
  assert.ok(b.max.z - b.min.z <= v.length + 0.15, `${name}: length ${(b.max.z - b.min.z).toFixed(2)} > ${v.length}`);
}

for (const k of ['rickshaw', 'trishaw']) assert.ok(vehicles[k].seatSlot.isObject3D, `${k}.seatSlot`);
assert.ok(vehicles.rickshaw.pullerSlot.position.y === 0);
assert.ok(vehicles.pushcart.pusherSlot.isObject3D && vehicles.pushcart.steamAnchor.isObject3D);
for (const k of ['trishaw', 'bicycle', 'motorbike', 'ebike']) {
  const v = vehicles[k];
  for (const s of ['riderSlot', 'gripL', 'gripR', 'footL', 'footR']) assert.ok(v[s]?.isObject3D, `${k}.${s}`);
  assert.ok(v.gripL.position.x > v.gripR.position.x, `${k}: gripL is on +x`);
}

// Pedals: crankAngle advances with speed and the feet go round the crank.
const bike = V.bicycle();
const a0 = bike.crankAngle;
const f0 = bike.footL.position.clone();
bike.update(0.25, 0.25, 3);
assert.ok(bike.crankAngle > a0, 'crank turns forward');
assert.ok(bike.footL.position.distanceTo(f0) > 0.05, 'left pedal moves');
const c = new THREE.Vector3(0, 0.29, -0.08);
const r = Math.hypot(bike.footL.position.y - c.y, bike.footL.position.z - c.z);
assert.ok(Math.abs(r - 0.17) < 1e-6, 'pedal stays on the crank circle');
assert.ok(bike.footL.position.x > 0 && bike.footR.position.x < 0);

// Riders, as the street seats them (street.js 'ride'): over 6 s at riding
// speed, the ball of each foot stays on its pedal or footrest, a passenger's
// soles rest on the vehicle's floor and a puller's feet stay out of the road.
{
  const { createPerson, surfaceSamples } = await import('./people.js');
  const RIDES = [
    ['bicycle', () => V.bicycle(), 3.2, [['local1990s', 'riderSlot', 'pedal']]],
    ['bicycle 1930s', () => V.bicycle(), 2.6, [['babaLokchuan1930s', 'riderSlot', 'pedal']]],
    ['trishaw', () => V.trishaw(), 1.9, [['trishawRider1960s', 'riderSlot', 'pedal'], ['nyonya1960s', 'seatSlot', 'sit', { seat: 0 }]]],
    ['rickshaw', () => V.rickshaw(), 1.3, [['rickshawPuller1930s', 'pullerSlot', 'pull'], ['baba1930s', 'seatSlot', 'sit', { seat: 0 }]]],
    ['motorbike', () => V.motorbike(), 5, [['uncle1980s', 'riderSlot', 'pedal']]],
    ['ebike', () => V.ebike(), 4.2, [['deliveryRider2020s', 'riderSlot', 'pedal']]],
    ['pushcart', () => V.pushcart(), 0.8, [['hawker1960s', 'pusherSlot', 'push']]],
  ];
  const v = new THREE.Vector3();
  const q = new THREE.Vector3();
  const n = new THREE.Vector3();
  const worst = [];
  for (const [name, make, speed, riders] of RIDES) {
    const veh = make();
    const scene = new THREE.Group();
    scene.add(veh.root);
    const people = riders.map(([preset, slot, action, opts]) => {
      const p = createPerson(preset, { seed: 3 });
      veh[slot].add(p.root);
      p.setAction(action, { gripL: veh.gripL, gripR: veh.gripR, footL: veh.footL, footR: veh.footR, floor: veh.footrest, ...(opts || {}) });
      return { p, action, soles: ['thighL', 'thighR'].map((s) => p.root.getObjectByName(s).getObjectByName('foot').children.find((o) => o.isMesh)) };
    });
    let pedalGap = 0;
    let floorLo = Infinity;
    let floorHi = -Infinity;
    let groundLo = Infinity;
    const dt = 1 / 60;
    for (let i = 0; i < 360; i++) {
      veh.root.position.z += speed * dt;
      veh.update(dt, i * dt, speed);
      for (const r of people) r.p.update(dt, i * dt, speed);
      if (i < 60 || i % 3) continue;
      scene.updateMatrixWorld(true);
      for (const r of people) {
        r.soles.forEach((sole, k) => {
          const pts = surfaceSamples(sole.geometry, 0.008);
          const at = (j) => v.fromArray(pts, j * 3).applyMatrix4(sole.matrixWorld);
          const count = pts.length / 3;
          if (r.action === 'pedal') {
            // The pedal's top face (or the footrest's): the nearest sole point to it.
            (k ? veh.footR : veh.footL).getWorldPosition(q);
            q.y += 0.015;
            let d = Infinity;
            for (let j = 0; j < count; j++) d = Math.min(d, at(j).distanceTo(q));
            pedalGap = Math.max(pedalGap, d);
          } else if (r.action === 'sit' && veh.footrest) {
            // Height of the soles above the floor's (sloping) plane.
            veh.footrest.getWorldPosition(q);
            const pitch = veh.footrest.userData.pitch || 0;
            n.set(0, Math.cos(pitch), Math.sin(pitch)).transformDirection(veh.root.matrixWorld);
            let lo = Infinity;
            for (let j = 0; j < count; j++) lo = Math.min(lo, at(j).sub(q).dot(n));
            floorLo = Math.min(floorLo, lo);
            floorHi = Math.max(floorHi, lo);
          } else {
            for (let j = 0; j < count; j++) groundLo = Math.min(groundLo, at(j).y);
          }
        });
      }
    }
    const parts = [];
    if (pedalGap) parts.push(`feet within ${(pedalGap * 100).toFixed(1)} cm of the pedals`);
    if (floorLo < Infinity) parts.push(`passenger's soles ${(floorLo * 100).toFixed(1)}..${(floorHi * 100).toFixed(1)} cm off the floor`);
    if (groundLo < Infinity) parts.push(`walker's soles down to ${(groundLo * 100).toFixed(1)} cm`);
    worst.push(`${name}: ${parts.join(', ')}`);
    assert.ok(pedalGap < 0.015, `${name}: a foot ${(pedalGap * 100).toFixed(1)} cm off its pedal`);
    if (floorLo < Infinity) assert.ok(floorLo > -0.01 && floorHi < 0.02, `${name}: passenger's soles ${(floorLo * 100).toFixed(1)}..${(floorHi * 100).toFixed(1)} cm off the floor`);
    if (groundLo < Infinity) assert.ok(groundLo > -0.01, `${name}: a sole ${(-groundLo * 100).toFixed(1)} cm into the road`);
  }
  report.push(...worst);
}

// Shared geometry: a second car of the same era reuses the first one's.
const g1 = [];
V.car({ era: '1980s', seed: 0 }).root.traverse((o) => o.isMesh && g1.push(o.geometry));
const g2 = [];
V.car({ era: '1980s', seed: 1 }).root.traverse((o) => o.isMesh && g2.push(o.geometry));
assert.ok(g1.filter((g) => g2.includes(g)).length >= g1.length - 2, 'cars share geometry');

// Dispose detaches.
const parent = new THREE.Group();
const t = V.trishaw();
parent.add(t.root);
t.dispose();
assert.equal(t.root.parent, null);

// Props.
const propList = Object.entries(P).filter(([k, f]) => typeof f === 'function' && k !== 'showcase');
for (const [name, f] of propList) {
  const it = f({});
  assert.ok(it.root?.isObject3D, `${name}: root`);
  assert.equal(typeof it.dispose, 'function', `${name}: dispose`);
  it.update?.(0.1, 0.5);
  const n = tris(it.root);
  report.push(`${name.padEnd(18)} ${n} tris`);
  if (n >= 1500) over.push(`${name}: ${n} triangles (budget 1500)`);
  it.dispose();
}
for (const style of ['lantern', 'pole', 'sodium', 'modern']) {
  const n = tris(P.streetLamp({ style }).root);
  report.push(`lamp ${style.padEnd(13)} ${n} tris`);
  if (n >= 1500) over.push(`lamp ${style}: ${n}`);
}
assert.ok(V.showcase().isObject3D && P.showcase().isObject3D, 'showcases build');

console.log(report.join('\n'));
assert.deepEqual(over, [], 'triangle budgets');
console.log('vehicles + props: all checks passed');
