// Checks the walk-in house: the camera route never enters furniture or walls,
// and the hotspot data is complete. Run: node src/world/interior.check.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ROOMS, HOTSPOTS, ROUTE, OBSTACLES, WALLS } from './interior.js';

const R = 0.22; // camera clearance (near plane plus a margin)

// Same curve as createInterior.
const curve = new THREE.CatmullRomCurve3(ROUTE.map(([x, z]) => new THREE.Vector3(x, 1.55, z)), false, 'centripetal');
const p = new THREE.Vector3();
let worst = Infinity;
for (let i = 0; i <= 4000; i++) {
  curve.getPointAt(i / 4000, p);
  for (const [x0, z0, x1, z1] of OBSTACLES) {
    const dx = Math.max(x0 - p.x, 0, p.x - x1);
    const dz = Math.max(z0 - p.z, 0, p.z - z1);
    const d = Math.hypot(dx, dz);
    worst = Math.min(worst, d);
    assert.ok(d >= R, `route at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) is ${d.toFixed(2)} m from obstacle [${[x0, z0, x1, z1]}]`);
  }
  for (const [z, gaps] of WALLS) {
    if (Math.abs(p.z - z) > 0.1 + R) continue;
    const ok = gaps.some(([a, b]) => p.x >= a + R && p.x <= b - R);
    assert.ok(ok, `route at (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) clips the wall at z = ${z}`);
  }
  assert.ok(Math.abs(p.x) <= 2.8 - R, `route at x = ${p.x.toFixed(2)} clips a side wall`);
}

// Every stop is a route point.
for (const r of ROOMS) assert.ok(ROUTE.some(([x, z]) => x === r.at[0] && z === r.at[1]), `${r.id} stop is not on the route`);

// Hotspots: twelve, unique, in a known room, each with text and a source.
assert.equal(HOTSPOTS.length, 12);
assert.equal(new Set(HOTSPOTS.map((h) => h.id)).size, 12);
const rooms = new Set(ROOMS.map((r) => r.id));
for (const h of HOTSPOTS) {
  assert.ok(rooms.has(h.room), `${h.id}: unknown room ${h.room}`);
  assert.ok(h.title && h.text.length > 60 && h.source, `${h.id}: incomplete`);
}

console.log(`interior ok: route clear by ${worst.toFixed(2)} m at its tightest, ${HOTSPOTS.length} hotspots`);
