// node src/lens/street.check.mjs - runs the living street headless in every
// layout and era and checks: no NaN after 30 s (and across era changes), no
// two movers in a lane closer than 1 m, nobody inside a lamp, tree, stall or
// parked car, pick() finds people and doors, and the AR anchor maths.
import assert from 'node:assert/strict';
import * as THREE from 'three';

// Just enough DOM for canvas textures and the texture loader.
const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
const el = () => ({ width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {}, removeEventListener() {}, setAttribute() {} });
globalThis.document = { createElement: el, createElementNS: el };
globalThis.self = globalThis;

const { createStreet } = await import('./street.js');
const { anchorMatrix } = await import('./engines.js');
const { ERAS } = await import('../world/eras.js');
const { TARGET } = await import('../world/units.js');

const DT = 1 / 30;
const problems = [];

function checkFrame(street, label) {
  const agents = street.debugAgents();
  for (const a of agents) {
    assert.ok(Number.isFinite(a.x) && Number.isFinite(a.z), `${label}: NaN position (${a.kind})`);
    a.node.updateWorldMatrix(true, false);
    const e = a.node.matrixWorld.elements;
    assert.ok(e.every(Number.isFinite), `${label}: NaN matrix (${a.kind})`);
  }
  // Lane gaps: centre to centre >= 1 m for walkers, bumper gap >= 1 m for vehicles.
  for (let i = 0; i < agents.length; i++) {
    for (let j = i + 1; j < agents.length; j++) {
      const a = agents[i];
      const b = agents[j];
      if (!a.lane || a.lane !== b.lane || a.side !== b.side) continue;
      if (Math.abs(a.x) > 26 || Math.abs(b.x) > 26) continue;
      const d = Math.abs(a.x - b.x);
      const min = a.road ? a.rl + b.rl + 1 : Math.max(1, a.rl + b.rl - 0.1);
      if (d < min - 1e-6) problems.push(`${label}: lane ${a.lane} gap ${d.toFixed(2)} m < ${min.toFixed(2)} (${a.kind}/${b.kind})`);
    }
  }
  // Nobody inside a solid prop (lamp, tree, stall, parked car).
  for (const a of agents) {
    if (a.road) continue;
    const p = new THREE.Vector3().setFromMatrixPosition(a.node.matrixWorld);
    for (const c of street.walkable.colliders.slice(street.walkable.colliders[1]?.minZ > 10 ? 2 : 1)) {
      if (p.x > c.minX + 0.05 && p.x < c.maxX - 0.05 && p.z > c.minZ + 0.05 && p.z < c.maxZ - 0.05) problems.push(`${label}: ${a.kind} inside a collider at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
    }
  }
}

function run(street, seconds, label, growFor = 0) {
  let t = 0;
  for (let f = 0; f < seconds / DT; f++) {
    t += DT;
    if (growFor) street.grow(Math.min(1, t / growFor));
    street.update(DT, t);
    if (f % 3 === 0) checkFrame(street, `${label} t=${t.toFixed(1)}`);
  }
}

const ray = new THREE.Raycaster();
for (const layout of ['walk', 'wall', 'table']) {
  for (let e = 0; e < ERAS.length; e++) {
    const label = `${layout}/${ERAS[e].id}`;
    const street = createStreet({ layout, eraIndex: e });
    street.root.updateMatrixWorld(true);
    if (layout !== 'walk') street.grow(0);
    run(street, 30, label, layout === 'walk' ? 0 : 4);

    // pick(): a ray at the chest of someone with a fact, from in front of them.
    street.root.updateMatrixWorld(true);
    let hits = 0;
    let tries = 0;
    for (const a of street.debugAgents()) {
      if (!a.fact || a.road) continue;
      tries++;
      const p = new THREE.Vector3().setFromMatrixPosition(a.node.matrixWorld);
      p.y = 1.0;
      const from = p.clone().add(new THREE.Vector3(0, 0.3, layout === 'walk' && p.z > 7.6 ? -2.5 : 2.5));
      ray.set(from, p.clone().sub(from).normalize());
      const hit = street.pick(ray);
      if (hit?.kind === 'fact') hits++;
    }
    assert.ok(tries === 0 || hits > 0, `${label}: pick() found nobody among ${tries} people`);

    // pick(): a door, from inside the yard (people at the gate would rightly be hit first).
    // House 0 is on the near side (z grows towards the road).
    const v = street.doorView(0);
    ray.set(new THREE.Vector3(v.x + 0.2, 1.4, v.z - 1.6), new THREE.Vector3(0, -0.05, -1).normalize());
    const door = street.pick(ray);
    assert.deepEqual(door, { kind: 'door', house: 0 }, `${label}: door pick gave ${JSON.stringify(door)}`);
    // The door view stands in the gateway, clear of the pavement lanes (3.12 and 3.57).
    assert.ok(v.z < 2.95 && v.back.z >= 2.95, `${label}: door view at z ${v.z}, back at ${v.back.z}`);
    if (layout === 'table') {
      // Looking down at the model from the front, a tap in the middle of an open
      // doorway (floor of the hall) opens the door. Door axis: x = cx - 0.39.
      const g = 2.8 - 0.39;
      const eye = new THREE.Vector3(g + 1.5, 9, 14);
      ray.set(eye, new THREE.Vector3(g, 0.6, -0.6).sub(eye).normalize());
      const hit = street.pick(ray);
      assert.deepEqual(hit, { kind: 'door', house: 2 }, `${label}: tap in the doorway from above gave ${JSON.stringify(hit)}`);
    }

    // Era changes: everyone leaves and arrives without NaN or lane overlaps.
    street.setEra((e + 1) % ERAS.length);
    run(street, 8, `${label}->next`);
    street.setEra((e + 3) % ERAS.length);
    run(street, 0.3, `${label}->quick`);
    street.setEra((e + 2) % ERAS.length);
    run(street, 2, `${label}->quicker`);
    street.setEra(e);
    run(street, 10, `${label}->back`);

    // Doors: openDoor resolves once open; closeDoor shuts it.
    let opened = false;
    street.openDoor(1).then(() => (opened = true));
    run(street, 1.2, `${label} door`);
    await Promise.resolve();
    assert.ok(opened, `${label}: openDoor did not resolve`);
    street.closeDoor(1);
    street.dispose();
  }
}

// Walk-mode collision: walking into a house front stops at the pavement.
{
  const street = createStreet({ layout: 'walk', eraIndex: 2 });
  const p = street.collide({ x: 1, z: 0.5 }, 0.3);
  assert.ok(p.z >= 2.9, `collide left the viewer inside a yard (z ${p.z})`);
  street.dispose();
}

// Anchor maths. Wall: target-local = anchor * world, image corners = TARGET corners.
{
  const m = anchorMatrix('wall');
  const h = TARGET.pixels[1] / TARGET.pixels[0];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sy] of corners) {
    const world = new THREE.Vector3((sx * TARGET.width) / 2, sy < 0 ? TARGET.bottom : TARGET.top, 0);
    const img = world.applyMatrix4(m);
    assert.ok(Math.abs(img.x - sx * 0.5) < 1e-9 && Math.abs(img.y - (sy * h) / 2) < 1e-9 && Math.abs(img.z) < 1e-9, `wall corner ${sx},${sy} -> ${img.toArray()}`);
  }
  // Table: world up is the card's normal (+z of the image), the facade on the far edge.
  const t = anchorMatrix('table');
  const up = new THREE.Vector3(0, 1, 0).transformDirection(t);
  assert.ok(up.distanceTo(new THREE.Vector3(0, 0, 1)) < 1e-9, `table up -> ${up.toArray()}`);
  const facadeMid = new THREE.Vector3(0, 0, 0).applyMatrix4(t);
  assert.ok(Math.abs(facadeMid.y - h / 2) < 1e-9, `table facade line at image y ${facadeMid.y}`);
  const kerb = new THREE.Vector3(TARGET.width / 2, 0, TARGET.height).applyMatrix4(t);
  assert.ok(Math.abs(kerb.x - 0.5) < 1e-9 && Math.abs(kerb.y + h / 2) < 1e-9, `table near edge -> ${kerb.toArray()}`);
}

if (problems.length) {
  // The first of each kind of problem, with a count.
  const kinds = new Map();
  for (const p of problems) {
    const k = p.replace(/ t=[\d.]+/, '').replace(/-?\d+\.\d+/g, '#');
    if (!kinds.has(k)) kinds.set(k, [p, 0]);
    kinds.get(k)[1]++;
  }
  for (const [p, n] of kinds.values()) console.log(`${n} x ${p}`);
  console.log(`${problems.length} problems`);
  process.exit(1);
}
console.log('street.check: ok');
