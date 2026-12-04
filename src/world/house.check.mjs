// node src/world/house.check.mjs - builds the house headless in every era and
// checks the contract: footprint, budgets, door tags, door motion, parts, dispose.
import assert from 'node:assert/strict';
import * as THREE from 'three';

// Just enough canvas for canvasTexture() to run without a browser.
const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const { createHouse } = await import('./house.js');
const { ERAS } = await import('./eras.js');
const { HOUSE_W, FACADE_H, YARD_D } = await import('./units.js');

const stats = (root) => {
  let tris = 0;
  let draws = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    draws++;
    tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });
  return { tris, draws };
};

for (const [k, era] of ERAS.entries()) {
  const h = createHouse({ era, index: k });
  const { tris, draws } = stats(h.root);
  assert.ok(tris <= 6400, `${era.id}: ${tris} triangles`);
  assert.ok(draws <= 20, `${era.id}: ${draws} meshes`); // x2 with outlines, still under 40

  // Footprint: frontage x in [-2.8, 2.8] (shutters and copings may not poke past the party line).
  h.root.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(h.root, true);
  const out = new Set();
  h.root.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) if (Math.abs(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).x) > HOUSE_W / 2 + 1e-3) out.add(`${o.name} @ y ${v.y.toFixed(2)} z ${v.z.toFixed(2)}`);
  });
  assert.equal(out.size, 0, `${era.id}: past the party line: ${[...out].slice(0, 6).join('; ')}`);
  assert.ok(b.min.y >= -1e-3, `${era.id}: below ground`);
  assert.ok(b.max.z <= YARD_D + 0.3, `${era.id}: yard too deep ${b.max.z}`);

  // Globe lamps only today.
  const lamp = h.root.getObjectByName('lamp');
  assert.equal(lamp.visible, era.lamps === 'modern', `${era.id}: lamp visibility`);
  h.dispose();
}

const h = createHouse({ era: ERAS[0] });
const doors = [];
h.root.traverse((o) => o.userData.door && doors.push(o));
assert.ok(doors.length >= 4, 'two main leaves and two pintu pagar are tappable');
for (const d of doors) assert.equal(d.parent.userData.fact, 'inside');
assert.deepEqual(h.doorAnchor.position.y, 0);
assert.ok(Math.abs(h.doorAnchor.position.x) < 1 && h.doorAnchor.position.z === 0, 'door anchor on the doorway');

// Closed at 0, every leaf swung a quarter turn inward at 1 (into the house = towards -z).
h.setDoorOpen(0);
for (const d of doors) assert.ok(Math.abs(d.rotation.y) < 1e-9, 'closed at 0');
h.setDoorOpen(1);
h.root.updateMatrixWorld(true);
for (const d of doors) {
  assert.ok(Math.abs(Math.abs(d.rotation.y) - Math.PI / 2) < 1e-6, `${d.parent.name} leaf fully open`);
  const c = new THREE.Box3().setFromObject(d, true).getCenter(new THREE.Vector3());
  assert.ok(c.z < d.position.z, `${d.parent.name} leaf swings inward`);
}

// Era change keeps the house standing (materials swap, no rebuild).
const before = h.root.children.length;
h.setEra(ERAS[4], 3);
assert.equal(h.root.children.length, before);
h.dispose();

// Wall mode: ground floor and yard only, nothing above the first-floor ledge zone.
const w = createHouse({ era: ERAS[2], parts: { upper: false, ground: true, yard: true, roof: false } });
w.root.updateMatrixWorld(true);
const wb = new THREE.Box3().setFromObject(w.root, true);
assert.ok(wb.max.y < 3.7, `wall mode reaches ${wb.max.y}`);
w.dispose();

const full = new THREE.Box3().setFromObject(createHouse({ era: ERAS[0] }).root, true);
assert.ok(full.max.y > FACADE_H, 'roof rises above the eaves');

console.log('house.check: ok', ERAS.map((e, k) => `${e.id} ${stats(createHouse({ era: e, index: k }).root).tris} tris`).join(', '));
