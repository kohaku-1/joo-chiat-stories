// node src/ar/eighthwall.check.mjs
// Checks the 8th Wall image-target pose conversion against an independent
// pixel -> world mapping, and validates the shipped target JSON.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { CAMERA_HEIGHT, finderPose, groundCard, reasonNames, slamMetresPerUnit, slamOrigin, targetMatrixFromDetail, widthSettler } from './eighthwall.js';
import { PRINT_W, TARGET } from '../world/units.js';

const pub = (p) => fileURLToPath(new URL(`../../public${p}`, import.meta.url));
const near = (a, b, msg) => assert.ok(a.distanceTo(b) < 1e-9, `${msg}: ${a.toArray()} vs ${b.toArray()}`);

// A pose the engine might report for the tracked crop.
const pose = {
  position: { x: 0.3, y: 1.2, z: -2.5 },
  rotation: new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.4, 0.7, 0.15)),
  scale: 0.8,
};
const cropMatrix = new THREE.Matrix4().compose(
  new THREE.Vector3(pose.position.x, pose.position.y, pose.position.z),
  pose.rotation,
  new THREE.Vector3(pose.scale, pose.scale, pose.scale),
);

// Independent model of what the engine does: a pixel of the upright image
// (x right, y down, size W x H) sits in the crop's frame at
// ((x - cx) / L, -(y - cy) / L, 0), where (cx, cy) is the crop centre in
// upright pixels and L the crop's height in the stored image (xr.js divides by
// it; for the CLI's 3:4 crops it is also the long side). For isRotated targets the stored
// image is the upright one turned 90 degrees clockwise, so stored (u, v) =
// (H - y, x) and the crop centre converts back the same way.
function uprightModel(props) {
  const { left, top, width, height, originalWidth, originalHeight, isRotated } = props;
  const L = height;
  const W = isRotated ? originalHeight : originalWidth;
  const H = isRotated ? originalWidth : originalHeight;
  const cu = left + width / 2;
  const cv = top + height / 2;
  const [cx, cy] = isRotated ? [cv, originalWidth - cu] : [cu, cv];
  const toWorld = (x, y) => new THREE.Vector3((x - cx) / L, -(y - cy) / L, 0).applyMatrix4(cropMatrix);
  return { W, H, toWorld };
}

function checkCase(name, properties) {
  const m = targetMatrixFromDetail({ ...pose, properties });
  const { W, H, toWorld } = uprightModel(properties);
  const at = (x, y, z = 0) => new THREE.Vector3(x, y, z).applyMatrix4(m);
  near(at(0, 0), toWorld(W / 2, H / 2), `${name}: centre`);
  near(at(0.5, 0), toWorld(W, H / 2), `${name}: right edge`);
  near(at(-0.5, 0), toWorld(0, H / 2), `${name}: left edge`);
  near(at(0, 0.5 * H / W), toWorld(W / 2, 0), `${name}: top edge`);
  near(at(-0.5, -0.5 * H / W), toWorld(0, H), `${name}: bottom-left corner`);
  // +z leaves the image on the side the crop frame calls +z, and keeps the width scale.
  const n = at(0, 0, 1).sub(at(0, 0, 0));
  const expectedN = new THREE.Vector3(0, 0, 1).applyQuaternion(pose.rotation);
  near(n.clone().normalize(), expectedN, `${name}: normal`);
  const widthWorld = at(0.5, 0).distanceTo(at(-0.5, 0));
  assert.ok(Math.abs(n.length() - widthWorld) < 1e-9, `${name}: uniform scale`);
  return widthWorld;
}

// Portrait target, whole image tracked: only the scale changes (480 / 640).
const w1 = checkCase('portrait full', {
  left: 0, top: 0, width: 480, height: 640, originalWidth: 480, originalHeight: 640, isRotated: false,
});
assert.ok(Math.abs(w1 - pose.scale * 0.75) < 1e-9, 'portrait full: width = 0.75 * scale');

checkCase('portrait offset crop', {
  left: 100, top: 200, width: 600, height: 800, originalWidth: 1000, originalHeight: 1600, isRotated: false,
});

// Landscape crops sitting in different corners, so a swapped sign would show.
checkCase('landscape offset crop', {
  left: 940, top: 0, width: 940, height: 1253, originalWidth: 1880, originalHeight: 2240, isRotated: true,
});
checkCase('landscape offset crop 2', {
  left: 0, top: 987, width: 940, height: 1253, originalWidth: 1880, originalHeight: 2240, isRotated: true,
});

// Cross-check with the planar branch of xr.js's own "cloudstudio-threejs-renderer"
// (copied with names spelled out). It moves the pose to the full image centre and
// rescales so 1 unit = the full image's long side, which for a landscape target
// (always isRotated) is our 1 unit = image width.
function engineCloudstudio({ position: r, rotation: n, scale: o, properties }) {
  const { left: g, top: C, width: e, height: Q, originalWidth: B, originalHeight: t, isRotated: i } = properties;
  const f = new THREE.Matrix4().compose(new THREE.Vector3(r.x, r.y, r.z), n, new THREE.Vector3(o, o, o));
  const A = (B / 2 - (g + e / 2)) / Q;
  const I = (-t / 2 - (-C - Q / 2)) / Q;
  const a = new THREE.Vector3(i ? -I : A, i ? A : I, 0).applyMatrix4(f);
  return { position: a, scale: o * (Math.max(t, B) / Q) };
}
for (const props of [
  { left: 0, top: 494, width: 940, height: 1253, originalWidth: 940, originalHeight: 2240, isRotated: true },
  { left: 300, top: 0, width: 940, height: 1253, originalWidth: 1500, originalHeight: 3000, isRotated: true },
]) {
  const ours = targetMatrixFromDetail({ ...pose, properties: props });
  const engine = engineCloudstudio({ ...pose, properties: props });
  const p0 = new THREE.Vector3(), q0 = new THREE.Quaternion(), s0 = new THREE.Vector3();
  ours.decompose(p0, q0, s0);
  near(p0, engine.position, 'matches xr.js: position');
  assert.ok(Math.abs(s0.x - engine.scale) < 1e-9, 'matches xr.js: scale');
  assert.ok(Math.abs(q0.angleTo(pose.rotation)) < 1e-9, 'matches xr.js: rotation untouched');
}

// The target we ship.
const data = JSON.parse(readFileSync(pub('/image-targets/koon-seng-facade.json'), 'utf8'));
assert.equal(data.type, 'PLANAR');
assert.equal(data.name, 'koon-seng-facade');
assert.ok(data.imagePath.startsWith('/image-targets/'), 'imagePath resolves from the site root');
const p = data.properties;
assert.equal(p.isRotated, true, 'landscape facade is stored rotated');
assert.ok(p.left >= 0 && p.top >= 0 && p.left + p.width <= p.originalWidth && p.top + p.height <= p.originalHeight, 'crop inside image');
assert.ok(Math.abs(p.width / p.height - 0.75) < 0.002, 'crop is 3:4 as the engine expects');
assert.ok(p.width >= 480 && p.height >= 640, 'crop meets the CLI minimum size');
// The stored image is the 1120 x 470 facade (upscaled 2x) turned on its side.
assert.ok(Math.abs(p.originalHeight / p.originalWidth - 1120 / 470) < 1e-9, 'same aspect as TARGET.pixels');
const shipped = checkCase('shipped target', p);
assert.ok(Math.abs(shipped - pose.scale * (2240 / 1253)) < 1e-9, 'shipped: full width from crop scale');

// Luminance image: the 480 x 640 JPEG the engine extracts features from (read its SOF header).
const jpg = readFileSync(pub(data.imagePath));
assert.equal(jpg.readUInt16BE(0), 0xffd8, 'luminance image is a JPEG');
let i = 2;
let size = null;
while (i < jpg.length) {
  const marker = jpg.readUInt16BE(i);
  if (marker >= 0xffc0 && marker <= 0xffc3) {
    size = { h: jpg.readUInt16BE(i + 5), w: jpg.readUInt16BE(i + 7) };
    break;
  }
  i += 2 + jpg.readUInt16BE(i + 2);
}
assert.deepEqual(size, { w: 480, h: 640 }, 'luminance image is 480x640');

// SLAM origin: the camera starts CAMERA_HEIGHT above the floor (y = 0), facing
// -z. Mirrors xr-slam.js updateCameraProjectionMatrix in 'responsive' scale:
// position = origin, scale = origin.y (so the start height is origin.y units).
{
  const { origin, facing } = slamOrigin();
  assert.deepEqual(origin, { x: 0, y: CAMERA_HEIGHT, z: 0 });
  assert.deepEqual(facing, { w: 1, x: 0, y: 0, z: 0 });
  assert.ok(CAMERA_HEIGHT > 1.2 && CAMERA_HEIGHT < 1.6, 'a hand-held phone height');
  const engineScale = (o, absolute) => (absolute ? 1 : o.y); // xA: a ? (P.y = 1, d = 1) : d = P.y
  assert.equal(engineScale(origin, false), CAMERA_HEIGHT);
  // A phone that really starts h metres up: 1 world unit = h / CAMERA_HEIGHT metres.
  for (const h of [1.2, 1.45, 1.6]) {
    const metresPerUnit = h / engineScale(origin, false);
    assert.ok(Math.abs(metresPerUnit - 1) < 0.2, `about metres at ${h} m: ${metresPerUnit}`);
  }
}

// Metres per SLAM unit from the target's measured width.
{
  const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);
  // Headless run on #/lens (fakecam: card on a table, camera 1.88 card widths
  // above it): SLAM took the table as its ground, the card measured 0.758 units.
  close(slamMetresPerUnit(0.758), PRINT_W / 0.758, 'card on a table');
  // The same scene in card widths: camera 2.3 widths out at 55 deg = 1.88 widths
  // above the table, which SLAM called CAMERA_HEIGHT units: 0.770 predicted.
  assert.ok(Math.abs(CAMERA_HEIGHT / (2.3 * Math.sin((55 * Math.PI) / 180)) - 0.758) < 0.015, 'responsive scale = camera height above the seen plane');
  // Card on the floor, phone 1.45 m up: units are metres already.
  close(slamMetresPerUnit(PRINT_W), 1, 'card on the floor');
  // Real facade seen from the road: about 11 units across.
  close(slamMetresPerUnit(TARGET.width * 0.9), 1 / 0.9, 'facade');
  assert.equal(slamMetresPerUnit(0), null);
  assert.equal(slamMetresPerUnit(NaN), null);
  assert.equal(slamMetresPerUnit(0.001), null, 'implausible');
  // Settles only after 10 widths within 8 %; the first, pre-SLAM reading (1.64) is ignored.
  const settle = widthSettler();
  const seq = [1.638, 0.758, 0.757, 0.76, 0.758, 0.761, 0.759, 0.76, 0.758, 0.757];
  seq.forEach((w) => assert.equal(settle(w), null));
  close(settle(0.756), 0.758, 'median once steady');
}

// Incompatibility reasons: engine numbers -> names (unknown numbers kept).
assert.deepEqual(reasonNames([2, 3, 9], { UNSPECIFIED: 0, UNSUPPORTED_OS: 1, UNSUPPORTED_BROWSER: 2, MISSING_DEVICE_ORIENTATION: 3 }), ['UNSUPPORTED_BROWSER', 'MISSING_DEVICE_ORIENTATION', '9']);

// The MindAR finder's pose into SLAM world. A camera 1.45 units up looks down
// at a card lying on the SLAM ground; MindAR sees it in camera space, in card
// widths. finderPose must put it back exactly, scale included, from the ground.
{
  const cam = new THREE.Matrix4().compose(
    new THREE.Vector3(0.2, CAMERA_HEIGHT, 0.1),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.95, 0.3, 0.05, 'YXZ')),
    new THREE.Vector3(1, 1, 1),
  );
  // Card flat on y = 0 (image +z up), 0.74 units wide, in front of the camera, turned a little.
  const w = 0.74;
  const card = new THREE.Matrix4().compose(
    new THREE.Vector3(-0.35, 0, -1.1),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0.4, 'YXZ')),
    new THREE.Vector3(w, w, w),
  );
  const camFromCard = new THREE.Matrix4().makeScale(1 / w, 1 / w, 1 / w).multiply(cam.clone().invert().multiply(card));
  const out = new THREE.Matrix4();
  assert.equal(finderPose(cam, camFromCard, 0, 0.26, out), 'ground');
  out.elements.forEach((v, i) => assert.ok(Math.abs(v - card.elements[i]) < 1e-9, `ground pose element ${i}: ${v} vs ${card.elements[i]}`));
  // Same card, but the ground is unknown: the fallback width is used, along the same ray.
  assert.equal(finderPose(cam, camFromCard, null, 0.26, out), 'assumed');
  const p = new THREE.Vector3().setFromMatrixPosition(out);
  const c = new THREE.Vector3().setFromMatrixPosition(cam);
  const truth = new THREE.Vector3().setFromMatrixPosition(card);
  assert.ok(Math.abs(new THREE.Vector3().setFromMatrixScale(out).x - 0.26) < 1e-9, 'fallback width');
  assert.ok(p.clone().sub(c).normalize().distanceTo(truth.clone().sub(c).normalize()) < 1e-9, 'same direction');
  // A card upright on a wall: never forced onto the ground.
  const wall = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.2, -1), new THREE.Quaternion(), new THREE.Vector3(w, w, w));
  const camFromWall = new THREE.Matrix4().makeScale(1 / w, 1 / w, 1 / w).multiply(cam.clone().invert().multiply(wall));
  assert.equal(finderPose(cam, camFromWall, 0, 0.26, out), 'assumed');
  // A flat card seen above the camera's height (a shelf): the ground does not apply.
  const high = new THREE.Matrix4().compose(new THREE.Vector3(0, 2, -1), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(w, w, w));
  const camFromHigh = new THREE.Matrix4().makeScale(1 / w, 1 / w, 1 / w).multiply(cam.clone().invert().multiply(high));
  assert.equal(finderPose(cam, camFromHigh, 0, 0.26, out), 'assumed');

  // groundCard: 8th Wall's early pose, the same card pushed 2.2x farther
  // along the camera ray (so below the floor), comes back onto the ground.
  const camPos = new THREE.Vector3().setFromMatrixPosition(cam);
  const k = 2.2;
  const early = new THREE.Matrix4().makeTranslation(camPos.x, camPos.y, camPos.z).multiply(new THREE.Matrix4().makeScale(k, k, k)).multiply(new THREE.Matrix4().makeTranslation(-camPos.x, -camPos.y, -camPos.z)).multiply(card);
  assert.ok(early.elements[13] < -1, 'early pose is below the floor');
  assert.equal(groundCard(cam, early, 0), true);
  early.elements.forEach((v, i) => assert.ok(Math.abs(v - card.elements[i]) < 1e-9, `grounded element ${i}: ${v} vs ${card.elements[i]}`));
  // A card already on the ground, or above it, or upright, is left alone.
  const same = card.clone();
  assert.equal(groundCard(cam, same, 0), false);
  assert.ok(same.equals(card));
  const above = card.clone().premultiply(new THREE.Matrix4().makeTranslation(0, 0.6, 0));
  assert.equal(groundCard(cam, above, 0), false);
  const wallLow = wall.clone().premultiply(new THREE.Matrix4().makeTranslation(0, -2, 0));
  assert.equal(groundCard(cam, wallLow, 0), false, 'upright card');
  assert.equal(groundCard(cam, early, null), false, 'no ground known');
}

console.log('eighthwall.check: ok');
