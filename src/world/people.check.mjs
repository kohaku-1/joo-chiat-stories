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
  // The left sole's lowest vertex: while the same vertex stays on the ground
  // (within 3 mm) it must not move over it.
  const sole = p.root.getObjectByName('thighL').getObjectByName('foot').children.find((o) => o.isMesh);
  const pos = sole.geometry.attributes.position;
  let slip = 0;
  let planted = 0;
  const samples = [];
  for (let i = 0; i < 720; i++) {
    z += speed * dt;
    p.root.position.z = z;
    p.update(dt, i * dt, speed);
    scene.updateMatrixWorld(true);
    let low = 0;
    let lowY = Infinity;
    for (let j = 0; j < pos.count; j++) {
      foot.fromBufferAttribute(pos, j).applyMatrix4(sole.matrixWorld);
      if (foot.y < lowY) {
        lowY = foot.y;
        low = j;
      }
    }
    foot.fromBufferAttribute(pos, low).applyMatrix4(sole.matrixWorld);
    samples.push([foot.y, foot.z, low]);
  }
  for (let i = 1; i < samples.length; i++) {
    if (samples[i][0] < 0.003 && samples[i - 1][0] < 0.003 && samples[i][2] === samples[i - 1][2]) {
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

// ---------------------------------------------------------------------------
// Clipping audit: every action of every preset (so every era's people),
// sampled 48 times over 12 s, on flat ground and astride a kerb edge.
//   - Feet: no sole vertex more than 1 cm into the surface under it; a planted
//     foot (one that is not moving over the ground) has its lowest point
//     within -1..+2 cm of the surface.
//   - Props: what the action holds stays out of the body's capsules (torso,
//     pelvis, head, thighs, shins, the other arm), only the holding hands may
//     touch it.
//   - Hands and forearms stay out of the torso, head and thighs.
// Riders (pedal, push, pull with real vehicles) are checked in vehicles.check.mjs.
{
  const { bodyShapes, shapeDepth, shapesUpdate, surfaceSamples, chestTop } = await import('./people.js');
  // What each action holds, and which capsules may touch it (the hands holding it).
  const HOLD = {
    read: [['newspaper'], ['handL', 'handR']],
    pound: [['pestle'], ['handL', 'handR']],
    stir: [['spatula'], ['handR']],
    fan: [['fan'], ['handR']],
    // The pole rests on the shoulder, inside the torso capsule's round top
    // (which stands 3-6 cm above the real shoulder there): it is checked
    // against the chest's own meshes instead (see "rests on the shoulder").
    'carry-pole': [['pole'], ['handR', 'upperR', 'torso']],
    carry: [['box'], ['handL', 'handR']],
    photo: [['camera', 'phone'], ['handL', 'handR']],
    chapteh: [['chapteh'], []],
    'five-stones': [['stone'], ['handR']],
    'clap-tok': [['tube', 'stick'], ['handL', 'handR']],
    sweep: [['broom'], ['handL', 'handR']],
    paint: [['roller'], ['handL', 'handR']],
  };
  // Carried things (baskets, tingkat, phones) are checked whenever they show.
  const CARRIED_HANDS = ['handL', 'handR'];
  const SEATED = new Set(['sit', 'read', 'pound', 'fan', 'five-stones']);
  const GAIT = new Set(['walk', 'run', 'push', 'pull', 'carry-pole', 'carry']);
  const SKIP = new Set(['pedal']); // feet on pedals: vehicles.check.mjs
  // A kerb: x > 0 is the pavement (0.12), x < 0 the road (0.01); the root is
  // on the road side, the left foot (+x) up on the kerb.
  const grounds = {
    flat: () => 0,
    kerb: (x) => (x > 0 ? 0.12 : 0.01),
  };
  const fails = [];
  const worst = new Map();
  const note = (key, d, limit, at) => {
    if (d > (worst.get(key)?.[0] ?? -Infinity)) worst.set(key, [d, at]);
    if (d > limit) fails.push(`${key} ${(d * 100).toFixed(1)} cm at ${at}`);
  };
  const v = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const world = [];
  const inv = new THREE.Matrix4();
  const low = new Map();
  const LIMB_IN = { torso: 1, head: 1, pelvis: 1 }; // hands and forearms vs these
  for (const name of Object.keys(PRESETS)) {
    for (const act of ACTIONS) {
      if (SKIP.has(act)) continue;
      for (const [gname, surf] of Object.entries(grounds)) {
        const gait = GAIT.has(act);
        const p = createPerson(name, { seed: 2 });
        const scene = new THREE.Group();
        scene.add(p.root);
        const speed = act === 'run' ? 2.4 : gait ? 1.1 : 0;
        // Gaits walk across a kerb edge at z = 3 (pavement 0.12 before it,
        // road 0.01 after); standers stand astride the edge at x = 0.
        const S = gname === 'flat' ? surf : gait ? (x, z) => (z < 3 ? 0.12 : 0.01) : surf;
        p.setGround?.((x, z) => S(p.root.position.x + x, p.root.position.z + z) - p.root.position.y);
        p.setAction(act);
        const shapes = bodyShapes(p);
        const dt = 1 / 60;
        let z = 0;
        const prev = [null, null];
        for (let i = 0; i < 720; i++) {
          if (gait) {
            z += speed * dt;
            p.root.position.z = z;
          }
          p.root.position.y = S(p.root.position.x, p.root.position.z);
          p.update(dt, i * dt, speed);
          if (i < 60 || i % 15) continue;
          scene.updateMatrixWorld(true);
          shapesUpdate(shapes);
          const at = `${name}/${act}/${gname} t=${(i * dt).toFixed(2)}`;
          const label = `${name}/${act}/${gname}`;
          // Feet.
          shapes.soles.forEach((sole, k) => {
            const pos = sole.geometry.attributes.position;
            let deep = -Infinity; // deepest vertex into the surface under it
            let gap = Infinity; // lowest point above the surface under it
            let cx = 0;
            let cz = 0;
            for (let j = 0; j < pos.count; j++) {
              v.fromBufferAttribute(pos, j).applyMatrix4(sole.matrixWorld);
              const d = v.y - S(v.x, v.z);
              deep = Math.max(deep, -d);
              gap = Math.min(gap, d);
              cx += v.x / pos.count;
              cz += v.z / pos.count;
            }
            const kicking = act === 'chapteh' && k === 1;
            note(`${label}: sole ${k ? 'R' : 'L'} into the ground`, deep, 0.01, at);
            // Planted: barely moving over the ground since the last sample.
            const moved = prev[k] ? Math.hypot(cx - prev[k][0], cz - prev[k][1]) / (15 * dt) : Infinity;
            prev[k] = [cx, cz];
            const planted = gait ? moved < 0.08 : !kicking;
            if (planted) note(`${label}: planted sole ${k ? 'R' : 'L'} floating`, gap, 0.02, at);
          });
          // Held props.
          const held = [];
          if (HOLD[act]) for (const n of HOLD[act][0]) {
            const o = p.root.getObjectByName(n);
            if (o) held.push([n, o, HOLD[act][1]]);
          }
          p.root.traverse((o) => {
            if (o.userData.carried && o.visible) held.push([o.name || 'carried', o, CARRIED_HANDS]);
          });
          for (const [n, o, hands] of held) {
            const meshes = [];
            o.traverse((m) => m.isMesh && m.visible && m.parent.visible && meshes.push(m));
            // The prop's points in world space, once per sample.
            let cnt = 0;
            for (const m of meshes) {
              const pts = surfaceSamples(m.geometry);
              if (world.length < cnt + pts.length) world.length = cnt + pts.length;
              for (let j = 0; j < pts.length; j += 3, cnt += 3) {
                v.fromArray(pts, j).applyMatrix4(m.matrixWorld);
                world[cnt] = v.x;
                world[cnt + 1] = v.y;
                world[cnt + 2] = v.z;
              }
            }
            for (const c of shapes.capsules) {
              if (hands.includes(c.name)) continue;
              let deep = -Infinity;
              for (let j = 0; j < cnt; j += 3) deep = Math.max(deep, shapeDepth(c, v.set(world[j], world[j + 1], world[j + 2])));
              // A handle through a fist runs past the wrist end of that forearm.
              const wrist = c.name.startsWith('fore') && hands.includes(`hand${c.name.slice(4)}`);
              note(`${label}: prop ${n} in the ${c.name}`, deep, wrist ? 0.01 : 0.005, at);
            }
            // The shoulder pole lies on the shoulder (or the towel on it):
            // nowhere under the chest's meshes, and not floating above them.
            if (n === 'pole') {
              const chest = p.root.getObjectByName('chest');
              inv.copy(chest.matrixWorld).invert();
              low.clear();
              for (let j = 0; j < cnt; j += 3) {
                v.set(world[j], world[j + 1], world[j + 2]).applyMatrix4(inv);
                if (Math.abs(v.z) > 0.2) continue;
                const key = Math.round(v.x * 100) * 1000 + Math.round(v.z * 100);
                if (!low.has(key) || low.get(key)[1] > v.y) low.set(key, [v.x, v.y, v.z]);
              }
              let sunk = -Infinity;
              let gap = Infinity;
              for (const [x, y, z] of low.values()) {
                const top = chestTop(chest, x, z);
                if (!Number.isFinite(top)) continue;
                sunk = Math.max(sunk, top - y);
                gap = Math.min(gap, y - top);
              }
              note(`${label}: prop pole in the shoulder`, sunk, 0.005, at);
              note(`${label}: pole above the shoulder`, gap, 0.01, at);
            }
          }
          // Hands and forearms vs torso, head, pelvis (and thighs while standing).
          for (const c of shapes.capsules) {
            if (!/^(hand|fore)/.test(c.name)) continue;
            for (let s = 0; s <= 3; s++) {
              a.copy(c.a).lerp(b.copy(c.b), s / 3).applyMatrix4(c.bone.matrixWorld);
              for (const d of shapes.capsules) {
                if (!(LIMB_IN[d.name] || (/^thigh/.test(d.name) && !SEATED.has(act)))) continue;
                note(`${label}: limb ${c.name} in the ${d.name}`, shapeDepth(d, a) + c.r, 0.015, at);
              }
            }
          }
        }
        p.dispose();
      }
    }
  }
  const kinds = new Map();
  for (const f of fails) {
    const k = f.replace(/ [-\d.]+ cm at .*/, '');
    if (!kinds.has(k)) kinds.set(k, [f, 0]);
    kinds.get(k)[1]++;
  }
  for (const [f, n] of kinds.values()) console.log(`${n} x ${f}`);
  const top = (re) => [...worst].filter(([k]) => re.test(k)).sort((x, y) => y[1][0] - x[1][0])[0];
  for (const [what, re] of [['deepest sole', /into the ground/], ['highest planted sole', /floating/], ['deepest prop', /: prop /], ['deepest limb', /: limb /]]) {
    const w = top(re);
    if (w) report.push(`audit: ${what} ${(w[1][0] * 100).toFixed(1)} cm (${w[1][1]})`);
  }
  assert.equal(fails.length, 0, `${fails.length} clipping problems in ${kinds.size} kinds`);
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
