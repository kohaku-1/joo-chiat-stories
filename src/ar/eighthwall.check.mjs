// node src/ar/eighthwall.check.mjs
// Checks the 8th Wall image-target pose conversion against an independent
// pixel -> world mapping, and validates the shipped target JSON.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { targetMatrixFromDetail } from './eighthwall.js';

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

console.log('eighthwall.check: ok');
