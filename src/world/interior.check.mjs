// Checks the walk-in house: the camera route never enters furniture or walls,
// the hotspot data is complete, and the family's feet rest on the floor while
// what they hold (newspaper, spatula, fan, pestle) and their limbs stay out of
// their bodies and the furniture. Run: node src/world/interior.check.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';

// Just enough canvas for canvasTexture() to run without a browser.
const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const { ROOMS, HOTSPOTS, ROUTE, OBSTACLES, WALLS, createFamily, familyFurniture } = await import('./interior.js');
const { bodyShapes, shapeDepth, shapesUpdate, surfaceSamples } = await import('./people.js');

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

// --- The family: sample 20 s of every member at 15 Hz.
const fam = createFamily();
const people = fam.people;
const heights = Object.fromEntries(Object.entries(people).map(([id, f]) => [id, f.p.height]));
const { boxes, lesong } = familyFurniture(heights);
// What each one holds, and which of their own body parts hold it.
const HELD = { baba: ['newspaper', ['handL', 'handR']], nyonya: ['spatula', ['handR']], boy: ['fan', ['handR']], grandma: ['pestle', ['handL', 'handR']] };
const TOL = 0.005; // capsules are approximations: 5 mm
const shapes = Object.fromEntries(Object.entries(people).map(([id, f]) => [id, bodyShapes(f.p)]));
const fails = [];
const worstOf = new Map();
const note = (key, d, limit, t) => {
  if (d > (worstOf.get(key) ?? -Infinity)) worstOf.set(key, d);
  if (d > limit) fails.push(`${key} ${(d * 100).toFixed(1)} cm at t=${t.toFixed(1)}`);
};
const v = new THREE.Vector3();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const cylDepth = ([x, z, r, y0, y1], q) => {
  const dr = Math.hypot(q.x - x, q.z - z) - r;
  const dy = Math.max(y0 - q.y, q.y - y1);
  if (dr <= 0 && dy <= 0) return Math.min(-dr, -dy);
  return -Math.hypot(Math.max(dr, 0), Math.max(dy, 0));
};
const depthIn = (fb, q) => (fb.cyl ? cylDepth(fb.cyl, q) : boxDepth(fb.box, q));
const boxDepth = ([x0, y0, z0, x1, y1, z1], q) => {
  // Positive inside (distance to the nearest face), negative outside.
  const out = Math.hypot(Math.max(x0 - q.x, 0, q.x - x1), Math.max(y0 - q.y, 0, q.y - y1), Math.max(z0 - q.z, 0, q.z - z1));
  return out > 0 ? -out : Math.min(q.x - x0, x1 - q.x, q.y - y0, y1 - q.y, q.z - z0, z1 - q.z);
};
let tipLow = Infinity;
let tipOff = 0;
for (let i = 0; i < 600; i++) {
  const t = i / 30;
  fam.update(1 / 30, t);
  if (i < 15 || i % 2) continue;
  for (const [id, f] of Object.entries(people)) {
    f.p.root.updateMatrixWorld(true);
    const sh = shapesUpdate(shapes[id]);
    // Feet: everyone sits or stands with both soles on the floor (y = 0).
    sh.soles.forEach((sole, k) => {
      const pos = sole.geometry.attributes.position;
      let low = Infinity;
      for (let j = 0; j < pos.count; j++) low = Math.min(low, v.fromBufferAttribute(pos, j).applyMatrix4(sole.matrixWorld).y);
      note(`${id}: sole ${k ? 'R' : 'L'} below the floor`, -low, 0.01, t);
      note(`${id}: sole ${k ? 'R' : 'L'} above the floor`, low, 0.02, t);
    });
    // Limbs and body vs furniture (the sitter's pelvis and thighs rest on their seat).
    for (const c of sh.capsules) {
      for (let s = 0; s <= 4; s++) {
        a.copy(c.a).lerp(b.copy(c.b), s / 4).applyMatrix4(c.bone.matrixWorld);
        for (const fb of boxes) {
          if (fb.seat === id && /pelvis|thigh/.test(c.name)) continue;
          note(`${id}: ${c.name} in the ${fb.name}`, depthIn(fb, a) + c.r * c.bone.matrixWorld.getMaxScaleOnAxis(), 0.01, t);
        }
      }
    }
    // The held prop: out of the body (but for the holding hands) and the furniture.
    if (!HELD[id]) continue;
    const [name, hands] = HELD[id];
    const prop = f.p.root.getObjectByName(name);
    // The young Nyonya puts her spatula down to chat now and then.
    assert.ok(prop || (id === 'nyonya' && f.p.action === 'talk'), `${id}: no ${name}`);
    if (!prop) continue;
    prop.traverse((m) => {
      if (!m.isMesh || !m.parent.visible || !m.visible) return;
      const pts = surfaceSamples(m.geometry);
      for (let j = 0; j < pts.length; j += 3) {
        v.fromArray(pts, j).applyMatrix4(m.matrixWorld);
        for (const c of sh.capsules) if (!hands.includes(c.name)) note(`${id}: ${name} in the ${c.name}`, shapeDepth(c, v), TOL, t);
        for (const fb of boxes) if (!fb.noProp) note(`${id}: ${name} in the ${fb.name}`, depthIn(fb, v), TOL, t);
        if (name === 'pestle') {
          const r = Math.hypot(v.x - lesong.x, v.z - lesong.z);
          // Below the rim it must be inside the bowl's mouth.
          if (v.y < lesong.rim) note(`${id}: pestle through the lesong's wall`, r - (lesong.mouth - 0.005), 0, t);
          if (v.y < tipLow) {
            tipLow = v.y;
            tipOff = r;
          }
        }
      }
    });
  }
}
// The pestle comes down into the bowl, onto the rempah (top ~0.18 m).
assert.ok(tipLow < lesong.rim - 0.015 && tipLow > lesong.floor - 0.01, `grandma: the pestle bottoms out at ${tipLow.toFixed(3)} m (rim ${lesong.rim}, floor ${lesong.floor})`);
const kinds = new Map();
for (const f of fails) {
  const k = f.replace(/ [-\d.]+ cm at t=[\d.]+/, '');
  if (!kinds.has(k)) kinds.set(k, [f, 0]);
  kinds.get(k)[1]++;
}
for (const [f, n] of kinds.values()) console.log(`${n} x ${f}`);
assert.equal(fails.length, 0, `${fails.length} family problems`);
fam.dispose();

console.log(`family ok: feet within ${(Math.max(worstOf.get('baba: sole L below the floor'), 0) * 100).toFixed(1)} cm, pestle down to ${tipLow.toFixed(3)} m ${tipOff.toFixed(2)} m off the bowl's centre`);
console.log(`interior ok: route clear by ${worst.toFixed(2)} m at its tightest, ${HOTSPOTS.length} hotspots`);
