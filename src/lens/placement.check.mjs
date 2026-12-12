// node src/lens/placement.check.mjs - the Lens placement maths: card on a
// table, card or facade on a wall, free placement, the grow from the card to
// life size, re-anchoring, frame changes and the One-Euro pose filter.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import * as P from './placement.js';
import { CARDS, CARD_W } from '../ar/sim.js';
import { TARGET, LENS_VIEW, MIN_VIEW_Z, MAX_VIEW_Z, EYE_H, PRINT_W } from '../world/units.js';

const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} vs ${b}`);
const nearV = (a, b, eps, what) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= eps, `${what}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
const v = (x, y, z) => ({ x, y, z });
const m4 = (p) => new THREE.Matrix4().fromArray(P.placementElements(p, new Array(16)));

// 1. Matrix = T(x, y, z) Ry(yaw) S(s), and the point helpers agree with it.
{
  const p = P.placement(1.5, -0.2, 3, 0.7, 0.25);
  const ref = new THREE.Matrix4().compose(new THREE.Vector3(1.5, -0.2, 3), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7), new THREE.Vector3(0.25, 0.25, 0.25));
  assert.ok(m4(p).equals(ref) || m4(p).elements.every((x, i) => Math.abs(x - ref.elements[i]) < 1e-12), 'placementElements');
  const w = P.streetToWorld(p, 2, 3, -4, {});
  nearV(w, new THREE.Vector3(2, 3, -4).applyMatrix4(ref), 1e-12, 'streetToWorld');
  nearV(P.worldToStreet(p, w.x, w.y, w.z, {}), v(2, 3, -4), 1e-12, 'worldToStreet');
}

// 2. Headings: the street's -z (towards the facade) points along the heading.
for (const [dx, dz] of [[0, -1], [1, 0], [-0.6, 0.8], [0.3, 0.2]]) {
  const yaw = P.headingYaw(dx, dz);
  const f = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const l = Math.hypot(dx, dz);
  nearV(f, v(dx / l, 0, dz / l), 1e-12, `heading ${dx},${dz}`);
}

// 3. Viewer anchored: LENS_VIEW (on the street floor) lands on the viewer's feet.
{
  const feet = v(2, 0.1, -1);
  const p = P.viewerAnchored(feet, 1.1);
  nearV(P.streetToWorld(p, LENS_VIEW.x, 0, LENS_VIEW.z, {}), feet, 1e-12, 'viewer on LENS_VIEW');
  // and the facade is LENS_VIEW.z ahead along the heading.
  const fac = P.streetToWorld(p, LENS_VIEW.x, 0, 0, {});
  const f = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), 1.1);
  nearV(fac, v(feet.x + f.x * LENS_VIEW.z, feet.y, feet.z + f.z * LENS_VIEW.z), 1e-12, 'facade ahead');
}

// The simulator's cards, as a metric tracker reports them (1 unit = metres,
// the matrix scaled by the card width).
const cardMatrix = (pose) => pose.clone().multiply(new THREE.Matrix4().makeScale(CARD_W, CARD_W, CARD_W));
const cardOf = (pose, metresPerUnit = 1) => P.cardFromElements(cardMatrix(pose).elements, metresPerUnit);

// 4. Card flat on the table.
{
  const card = cardOf(CARDS.table);
  near(card.w, CARD_W, 1e-12, 'card width');
  assert.equal(P.cardKind(card), 'table');
  const yaw = P.cardYaw(card, 'table');
  // Image up on the table points away from the viewer (-z in the sim room).
  const f = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  nearV(f, v(0, 0, -1), 1e-9, 'table heading = image up');
  const mini = P.miniAtCard(card, 'table', yaw);
  // Facade line through the card centre, the two card houses as wide as the card.
  nearV(P.streetToWorld(mini, 0, 0, 0, {}), card.c, 1e-12, 'mini facade at card centre');
  const l = P.streetToWorld(mini, -TARGET.width / 2, 0, 0, {});
  const r = P.streetToWorld(mini, TARGET.width / 2, 0, 0, {});
  near(Math.hypot(r.x - l.x, r.z - l.z), CARD_W, 1e-12, 'mini houses span the card');
  near(r.x - l.x, CARD_W, 1e-12, 'mini row runs along image right');
  // Life size: viewer at their feet in LENS_VIEW; the card sits between them and the row.
  const cam = v(-0.1, 1.24, 0.6);
  const feet = v(cam.x, 0, cam.z);
  const life = P.viewerAnchored(feet, yaw);
  const cardInStreet = P.worldToStreet(life, card.c.x, card.c.y, card.c.z, {});
  assert.ok(cardInStreet.z > 0 && cardInStreet.z < LENS_VIEW.z, `card between viewer and row (street z ${cardInStreet.z})`);
  near(life.y, 0, 0, 'life on the floor');

  // 5. The grow, for the table card: scale rises steadily, the viewer's spot
  // travels in a straight line from the small model's to the feet, and the camera
  // stays behind the viewer's plane (street z > LENS_VIEW.z), where the
  // engine clips the street during the grow, so it never passes through a house.
  let lastS = 0;
  const spot = {};
  const camS = {};
  const s0 = P.streetToWorld(mini, LENS_VIEW.x, 0, LENS_VIEW.z, {});
  for (let i = 0; i <= 200; i++) {
    const k = i / 200;
    const p = P.blendPlacement(mini, life, k);
    assert.ok(p.s >= lastS - 1e-15, 'scale never shrinks');
    lastS = p.s;
    P.streetToWorld(p, LENS_VIEW.x, 0, LENS_VIEW.z, spot);
    // On the segment (small model's viewer spot) -> feet:
    const a = new THREE.Vector3(spot.x - s0.x, spot.y - s0.y, spot.z - s0.z);
    const b = new THREE.Vector3(feet.x - s0.x, feet.y - s0.y, feet.z - s0.z);
    assert.ok(a.clone().cross(b).length() < 1e-9 && a.dot(b) >= -1e-12 && a.length() <= b.length() + 1e-9, `viewer spot off the line at k=${k}`);
    P.worldToStreet(p, cam.x, cam.y, cam.z, camS);
    if (k < 1) assert.ok(camS.z > LENS_VIEW.z - 1e-9, `camera ahead of the viewer plane during the grow (k ${k}, z ${camS.z})`);
  }
  nearV(P.blendPlacement(mini, life, 0), mini, 0, 'grow starts at the card');
  near(P.blendPlacement(mini, life, 1).s, 1, 0, 'grow ends life size');
}

// 6. Card (or the real facade) on a wall.
{
  const card = cardOf(CARDS.wall);
  assert.equal(P.cardKind(card), 'wall');
  const yaw = P.cardYaw(card, 'wall');
  const mini = P.miniAtCard(card, 'wall', yaw);
  // The photo's corners land on the facade's (TARGET) corners.
  const m = cardMatrix(CARDS.wall);
  const h = TARGET.pixels[1] / TARGET.pixels[0];
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const world = P.streetToWorld(mini, (sx * TARGET.width) / 2, sy < 0 ? TARGET.bottom : TARGET.top, 0, {});
    const img = new THREE.Vector3(sx * 0.5, (sy * h) / 2, 0).applyMatrix4(m);
    nearV(world, img, 1e-9, `wall corner ${sx},${sy}`);
  }
  // Life, 6DoF: facade in the wall plane; the viewer keeps their distance within limits.
  for (const dist of [0.6, 6, 10.5, 30]) {
    const cam = v(card.c.x + 0.4, 1.5, card.c.z + dist);
    const life = P.lifeOnWall(card, cam, 0);
    const viewer = P.worldToStreet(life, cam.x, cam.y, cam.z, {});
    near(viewer.z, Math.min(MAX_VIEW_Z, Math.max(MIN_VIEW_Z, dist)), 1e-9, `viewer z for a wall ${dist} m away`);
    near(life.viewZ, viewer.z, 1e-9, 'viewZ');
    if (dist >= MIN_VIEW_Z && dist <= MAX_VIEW_Z) {
      const c = P.worldToStreet(life, card.c.x, card.c.y, card.c.z, {});
      near(c.z, 0, 1e-9, 'card in the facade plane');
      near(c.x, 0, 1e-9, 'card centred on the row');
    }
  }
}

// 7. MindAR-style (no metric scale): 1 unit = the card width; PRINT_W assumed.
{
  const e = CARDS.table.clone().multiply(new THREE.Matrix4().makeScale(1, 1, 1)).elements.slice();
  const card = P.cardFromElements(e, PRINT_W);
  near(card.w, PRINT_W, 1e-12, 'non-metric card width');
}

// 8. Free placement: the row faces the viewer, about 5 m and more ahead.
{
  const cam = v(0, EYE_H, 0);
  // Looking along -x, tilted down a little.
  const fwd = new THREE.Vector3(-1, -0.3, 0).normalize();
  const upv = new THREE.Vector3(-0.3, 1, 0).normalize();
  const yaw = P.cameraHeading(fwd, upv);
  const life = P.viewerAnchored(v(0, 0, 0), yaw);
  const fac = P.streetToWorld(life, LENS_VIEW.x, 0, 0, {});
  assert.ok(fac.x < -5 && Math.abs(fac.z) < 1e-9, `facade ahead along the view (${fac.x}, ${fac.z})`);
  const mini = P.miniInFront(cam, yaw, 0);
  near(mini.x, -1, 1e-12, 'mini 1 m ahead');
  near(mini.y, EYE_H - 0.5, 1e-12, 'mini below the eyes');
  // Looking straight down: the top of the phone sets the heading.
  const down = P.cameraHeading(v(0, -1, 0), v(0, 0, -1));
  near(P.angleDiff(down, P.headingYaw(0, -1)), 0, 1e-12, 'straight down uses the phone top');
}

// 9. Card-relative placements (6DoF drift) and frame changes.
{
  const p = P.placement(3, 0, -2, 0.4, 1);
  const rel = P.relativeTo(1, 1, -0.3, p);
  const back = P.applyRelative(1, 1, -0.3, rel);
  nearV(back, p, 1e-12, 'relative round trip');
  near(P.angleDiff(back.yaw, p.yaw), 0, 1e-12, 'relative yaw');
  // The frame turns and moves: the viewer keeps their spot and relative heading.
  const oldCam = v(0, EYE_H, 0);
  const life = P.viewerAnchored(v(0, 0, 0), 0.2);
  const n = P.reframe(life, oldCam, 0.5, v(4, 1.3, -7), 2.0, -0.2);
  const spot = P.worldToStreet(n, 4, -0.2, -7, {});
  near(spot.x, LENS_VIEW.x, 1e-9, 'reframe keeps street x');
  near(spot.z, LENS_VIEW.z, 1e-9, 'reframe keeps street z');
  near(P.angleDiff(n.yaw, 2.0), P.angleDiff(0.2, 0.5), 1e-12, 'reframe keeps relative yaw');
  near(n.y, -0.2, 0, 'reframe floor');
  const [d, a] = P.placementGap(life, n);
  assert.ok(d > 1 && a > 1, 'placementGap');
  // A grow in progress carries through the frame change: the small street
  // keeps its place relative to the life-size one (so the grow continues).
  assert.deepEqual(P.carry(life, n, P.placement(life.x, life.y, life.z, life.yaw, life.s)), n, 'carry maps before to after');
  const mini = P.miniInFront(oldCam, 0.2, 0);
  const rel0 = P.worldToStreet(life, mini.x, mini.y, mini.z, {});
  const carried = P.carry(life, n, { ...mini });
  nearV(P.worldToStreet(n, carried.x, carried.y, carried.z, {}), rel0, 1e-9, 'carry keeps the mini where it was in the street');
  near(P.angleDiff(carried.yaw - mini.yaw, n.yaw - life.yaw), 0, 1e-12, 'carry turns the mini with the street');
  near(carried.s, mini.s, 0, 'carry keeps scale');
}

// 10. Easing.
{
  const e = P.easeTravel;
  near(e(0), 0, 0, 'ease 0');
  near(e(1), 1, 0, 'ease 1');
  near(e(0.5), 0.5, 1e-4, 'travel is symmetric');
  let last = -1;
  for (let i = 0; i <= 100; i++) {
    const y = e(i / 100);
    assert.ok(y >= last - 1e-9, 'ease monotonic');
    last = y;
  }
  assert.ok(e(0.1) < 0.05, 'travel starts slowly');
}

// 11. One-Euro pose filter: jitter on a still card shrinks; a real jump is caught within a second.
{
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  const f = P.poseFilter();
  let rawVar = 0;
  let outVar = 0;
  const n = 300;
  for (let i = 0; i < n; i++) {
    const t = i / 30;
    const p = v(0.01 * rand(), 0, 1 + 0.01 * rand());
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.02 * rand(), 0.02 * rand(), 0));
    const raw = p.x;
    f.filter(p, q, t);
    if (i > 30) {
      rawVar += raw * raw;
      outVar += p.x * p.x;
    }
    near(Math.hypot(q.x, q.y, q.z, q.w), 1, 1e-9, 'filtered quaternion is unit');
  }
  assert.ok(outVar < rawVar / 4, `jitter cut at rest (variance ${outVar / rawVar})`);
  // Jump 0.5 m: within 1 s the filtered pose is within 2 cm.
  let x = 0;
  for (let i = 0; i < 30; i++) {
    const p = v(0.5, 0, 1);
    f.filter(p, new THREE.Quaternion(), 10 + i / 30);
    x = p.x;
  }
  near(x, 0.5, 0.02, 'jump caught within 1 s');
  // q and -q are the same: the filter must not swing through zero.
  const g = P.poseFilter();
  const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 3.1, 0));
  g.filter(v(0, 0, 0), q1.clone(), 0);
  const q2 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -3.1, 0)); // close to q1 but opposite sign
  const out = q2.clone();
  g.filter(v(0, 0, 0), out, 1 / 30);
  assert.ok(Math.abs(out.angleTo(q1)) < 0.1, `quaternion sign flip handled (${out.angleTo(q1)})`);
}

// 12. The search timer: 3 s once the camera is live, else 8 s after the tap.
{
  near(P.searchLeft(5000, 0, 0), P.NO_CAMERA_MS - 5000, 0, 'no camera yet');
  near(P.searchLeft(5000, 0, 4000), P.SEARCH_MS - 1000, 0, 'camera live');
  near(P.searchLeft(20000, 0, 4000), 0, 0, 'never negative');
}


// 13. Gyroscope -> camera orientation (src/ar/orientation.js).
{
  const { cameraFromOrientation } = await import('../ar/orientation.js');
  const look = (a, b, g, s) => new THREE.Vector3(0, 0, -1).applyQuaternion(cameraFromOrientation(a, b, g, s));
  const top = (a, b, g, s) => new THREE.Vector3(0, 1, 0).applyQuaternion(cameraFromOrientation(a, b, g, s));
  nearV(look(0, 90, 0, 0), v(0, 0, -1), 1e-9, 'upright portrait looks ahead');
  nearV(top(0, 90, 0, 0), v(0, 1, 0), 1e-9, 'upright portrait is upright');
  nearV(look(0, 0, 0, 0), v(0, -1, 0), 1e-9, 'flat on its back looks down');
  nearV(look(90, 90, 0, 0), v(-1, 0, 0), 1e-9, 'alpha turns left');
  nearV(look(0, 45, 0, 0), v(0, -Math.SQRT1_2, -Math.SQRT1_2), 1e-9, 'tipped back looks down');
  // Landscape (home button right, screen angle 90): gamma -90 holds it upright.
  near(look(0, 0, -90, 90).y, 0, 1e-9, 'landscape looks level');
  nearV(top(0, 0, -90, 90), v(0, 1, 0), 1e-9, 'landscape is upright');
}

console.log('placement.check: ok');
