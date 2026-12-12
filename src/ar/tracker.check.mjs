// Pure maths behind the trackers. Run: node src/ar/tracker.check.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { coverProjection, emptyState, makeDebug, motionFlows, phoneFocal, slowLink, withTimeout } from './tracker.js';
import { mindarToTarget } from './mindar.js';
import { CARD_W, CARDS, fitFeedCamera, groundTruth, placeCamera } from './sim.js';
import { upFromOrientation } from './orientation.js';
import { TARGET } from '../world/units.js';

const near = (a, b, eps, what) => assert.ok(Math.abs(a - b) <= eps, `${what}: ${a} vs ${b}`);
const [W, H] = TARGET.pixels; // marker size in pixels
const HH = H / W / 2;

// Copied from MindAR 1.2.5 src/image-target/controller.js (_glModelViewMatrix),
// which builds the worldMatrix that onUpdate hands out.
function glModelViewMatrix(t, height) {
  return [
    t[0][0], -t[1][0], -t[2][0], 0,
    -t[0][1], t[1][1], t[2][1], 0,
    -t[0][2], t[1][2], t[2][2], 0,
    t[0][1] * height + t[0][3], -(t[1][1] * height + t[1][3]), -(t[2][1] * height + t[2][3]), 1,
  ];
}

// Overlay pixel (CSS px, y down) of a target-unit point.
function overlayPx(projection, view, point, vw, vh) {
  const v = point.clone().applyMatrix4(view).applyMatrix4(projection);
  return [((v.x + 1) / 2) * vw, ((1 - v.y) / 2) * vh];
}

// 1. MindAR worldMatrix -> target.matrix. MindAR estimates an OpenCV pose
// [R|t] taking marker pixels (x right, y down from the top-left, z into the
// image) to camera pixels-units (x right, y down, z forward), so marker point
// (px, py) appears at K [R|t] (px, py, 0). Our overlay must draw the matching
// target-unit corner on that same pixel.
{
  const fw = 720;
  const fh = 1280;
  const f = phoneFocal(fw, fh);
  const P = coverProjection(new THREE.Matrix4(), f, fw, fh, fw, fh);
  const poses = [
    [new THREE.Euler(0.2, -0.35, 0.1), new THREE.Vector3(-560, -235, 2400)],
    [new THREE.Euler(-0.9, 0.15, -0.3), new THREE.Vector3(-300, -100, 1500)],
    [new THREE.Euler(0.05, 0.6, 2.9), new THREE.Vector3(200, 300, 3000)],
  ];
  for (const [euler, t] of poses) {
    const R = new THREE.Matrix4().makeRotationFromEuler(euler).elements; // column-major
    const mv = [0, 1, 2].map((r) => [R[r], R[4 + r], R[8 + r], t.getComponent(r)]);
    const target = mindarToTarget(glModelViewMatrix(mv, H), W, H);

    // Rigid: orthonormal rotation, determinant +1.
    near(target.determinant(), 1, 1e-9, 'det');
    const corners = [
      [0, 0, -0.5, HH], // image top-left
      [W, 0, 0.5, HH], // top-right
      [W, H, 0.5, -HH], // bottom-right
      [0, H, -0.5, -HH], // bottom-left
      [W / 2, H / 2, 0, 0], // centre
    ];
    for (const [px, py, x, y] of corners) {
      const c = [0, 1, 2].map((r) => mv[r][0] * px + mv[r][1] * py + mv[r][3]);
      const u = (f * c[0]) / c[2] + fw / 2;
      const v = (f * c[1]) / c[2] + fh / 2;
      const [ou, ov] = overlayPx(P, target, new THREE.Vector3(x, y, 0), fw, fh);
      near(ou, u, 1e-6, `corner (${px},${py}) u`);
      near(ov, v, 1e-6, `corner (${px},${py}) v`);
    }
    // 1 unit = image width: the right edge minus the left edge, in camera space, is w pixels / w.
    const left = new THREE.Vector3(-0.5, 0, 0).applyMatrix4(target);
    const right = new THREE.Vector3(0.5, 0, 0).applyMatrix4(target);
    near(left.distanceTo(right), 1, 1e-9, 'unit width');
    // Camera-space distance in target widths matches |t| / w for the image centre.
    const centre = new THREE.Vector3().setFromMatrixPosition(target);
    const cv = [0, 1, 2].map((r) => mv[r][0] * (W / 2) + mv[r][1] * (H / 2) + mv[r][3]);
    near(centre.length(), Math.hypot(...cv) / W, 1e-9, 'centre distance');
    // +z leaves the printed face: the marker's own +z goes into the image, so
    // our +z must be its opposite.
    const zOut = new THREE.Vector3().setFromMatrixColumn(target, 2);
    const zInto = new THREE.Vector3(R[8], -R[9], -R[10]); // OpenCV (x, y, z) -> GL (x, -y, -z)
    near(zOut.dot(zInto), -1, 1e-9, '+z out of the image');
    // +y is image-up: from the bottom edge towards the top edge.
    const yAxis = new THREE.Vector3().setFromMatrixColumn(target, 1);
    const down = new THREE.Vector3(R[4], -R[5], -R[6]); // marker +y (down the image) in GL camera space
    near(yAxis.dot(down), -1, 1e-9, '+y image-up');
  }
}

// 2. coverProjection matches K followed by the object-fit: cover crop.
{
  const cases = [
    [720, 1280, 390, 844], // portrait phone feed on a portrait phone
    [1280, 720, 390, 844], // landscape feed in a portrait view (heavy crop)
    [720, 1280, 1280, 720],
    [640, 480, 640, 480], // no crop
  ];
  const pts = [new THREE.Vector3(0.1, 0.2, -1), new THREE.Vector3(-0.4, -0.1, -2.5), new THREE.Vector3(0.7, -0.6, -1.4)];
  for (const [fw, fh, vw, vh] of cases) {
    const f = phoneFocal(fw, fh);
    const P = coverProjection(new THREE.Matrix4(), f, fw, fh, vw, vh);
    const s = Math.max(vw / fw, vh / fh);
    for (const p of pts) {
      const uf = (f * p.x) / -p.z + fw / 2;
      const vf = (-f * p.y) / -p.z + fh / 2;
      const [ou, ov] = overlayPx(P, new THREE.Matrix4(), p, vw, vh);
      near(ou, (uf - fw / 2) * s + vw / 2, 1e-6, `cover u ${fw}x${fh} in ${vw}x${vh}`);
      near(ov, (vf - fh / 2) * s + vh / 2, 1e-6, `cover v ${fw}x${fh} in ${vw}x${vh}`);
    }
  }
  // A portrait phone stream sees 63 deg vertically.
  const vfov = THREE.MathUtils.radToDeg(2 * Math.atan(640 / phoneFocal(720, 1280)));
  near(vfov, 63, 1e-9, 'portrait vertical fov');
}

// 3. Sim ground truth: the overlay drawn from the reported state lands on the
// card corners as the sim's own camera renders them, and the pose survives a
// round trip through MindAR's worldMatrix format.
{
  const [fw, fh, vw, vh] = [720, 1280, 390, 844];
  const cam = new THREE.PerspectiveCamera(60, 1, 0.01, 30);
  fitFeedCamera(cam, fw, fh);
  const s = Math.max(vw / fw, vh / fh);
  for (const [name, look] of [['table', { a: 0.3, e: 0.95, d: 0.6 }], ['wall', { a: -0.4, e: 0.06, d: 0.9 }], ['table', { a: 2.5, e: 0.4, d: 1.1 }]]) {
    const aim = new THREE.Vector3().setFromMatrixPosition(CARDS[name]);
    placeCamera(cam, aim, 17.3, look);
    const d = cam.position.distanceTo(aim);
    assert.ok(d >= 0.3 * 0.99 && d <= 1.2 * 1.02, `phone distance ${d}`);
    const state = { projection: new THREE.Matrix4(), camera: new THREE.Matrix4(), target: { matrix: new THREE.Matrix4() } };
    groundTruth(state, cam.matrixWorld, CARDS[name], fw, fh, vw, vh);
    const view = state.camera.clone().invert().multiply(state.target.matrix);
    for (const [x, y] of [[-0.5, -HH], [0.5, -HH], [0.5, HH], [-0.5, HH]]) {
      const m = new THREE.Vector3(x * CARD_W, y * CARD_W, 0).applyMatrix4(CARDS[name]).project(cam);
      const uf = ((m.x + 1) / 2) * fw;
      const vf = ((1 - m.y) / 2) * fh;
      const [ou, ov] = overlayPx(state.projection, view, new THREE.Vector3(x, y, 0), vw, vh);
      near(ou, (uf - fw / 2) * s + vw / 2, 1e-4, `${name} corner u`);
      near(ov, (vf - fh / 2) * s + vh / 2, 1e-4, `${name} corner v`);
    }
    // Tracker units: camera position is metres / card width.
    near(new THREE.Vector3().setFromMatrixPosition(state.camera).distanceTo(cam.position.clone().divideScalar(CARD_W)), 0, 1e-9, 'camera units');

    // Round trip: express the camera-relative truth as MindAR would report it.
    // marker pixels -> target units: x/w - 1/2, 1/2 * h/w - y/w, -z/w.
    const A = new THREE.Matrix4().set(1 / W, 0, 0, -0.5, 0, -1 / W, 0, H / (2 * W), 0, 0, -1 / W, 0, 0, 0, 0, 1);
    const cv = new THREE.Matrix4().makeScale(W, -W, -W).multiply(view).multiply(A); // OpenCV camera, pixel units
    const e = cv.elements;
    const mv = [0, 1, 2].map((r) => [e[r], e[4 + r], e[8 + r], e[12 + r]]);
    const back = mindarToTarget(glModelViewMatrix(mv, H), W, H);
    back.elements.forEach((x, i) => near(x, view.elements[i], 1e-9, `${name} round trip [${i}]`));
  }
  // Card on the table: +z (out of the print) is world up, image-up points away from a viewer at +z.
  const zt = new THREE.Vector3().setFromMatrixColumn(CARDS.table, 2);
  const yt = new THREE.Vector3().setFromMatrixColumn(CARDS.table, 1);
  near(zt.y, 1, 1e-12, 'table card faces up');
  near(yt.z, -1, 1e-12, 'table card top points away');
}

// 4. Gravity up from device orientation, in the rear camera's frame.
{
  const check = (beta, gamma, angle, expected, what) => {
    const up = upFromOrientation(beta, gamma, angle);
    near(up.distanceTo(new THREE.Vector3(...expected)), 0, 1e-9, what);
  };
  check(0, 0, 0, [0, 0, 1], 'flat, screen up');
  check(90, 0, 0, [0, 1, 0], 'upright portrait');
  check(60, 0, 0, [0, Math.sin(Math.PI / 3), 0.5], 'portrait tipped back, camera looking down');
  check(0, -90, 90, [0, 1, 0], 'landscape, home button right');
  check(0, 90, 270, [0, 1, 0], 'landscape, home button left');
  check(-90, 0, 180, [0, 1, 0], 'upside-down portrait');
}

// 5. Contract additions: every state carries metric, groundY and targetName.
{
  const st = emptyState();
  assert.equal(st.metric, false);
  assert.equal(st.groundY, null);
  assert.equal(st.targetName, null);
}

// 6. Debug snapshot: a plain object, nulls dropped, fractions rounded, live counters.
{
  const dbg = makeDebug('mindar');
  dbg.d.found = 2;
  dbg.d.feed = '720x1280';
  const snap = dbg.snapshot({ fps: 12.345678, why: null, rotated: false });
  assert.equal(snap.engine, 'mindar');
  assert.equal(snap.found, 2);
  assert.equal(snap.fps, 12.346);
  assert.equal(snap.rotated, false);
  assert.ok(!('why' in snap) && !('error' in snap), 'nulls dropped');
  assert.ok(Number.isInteger(snap.ms) && snap.ms >= 0);
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap, 'plain JSON');
}

// 7. 'auto' skips 8th Wall on slow links (navigator.connection, Android Chrome).
{
  assert.equal(slowLink(null), false, 'no Network Information API (iOS): try 8th Wall');
  assert.equal(slowLink({ effectiveType: '4g' }), false);
  assert.equal(slowLink({ effectiveType: '3g' }), true);
  assert.equal(slowLink({ effectiveType: '2g' }), true);
  assert.equal(slowLink({ effectiveType: 'slow-2g' }), true);
  assert.equal(slowLink({ effectiveType: '4g', saveData: true }), true);
}

// 8. withTimeout settles both ways and never hangs.
{
  assert.equal(await withTimeout(Promise.resolve(7), 50, 'x'), 7);
  await assert.rejects(withTimeout(new Promise(() => {}), 20, 'slow'), (err) => err.code === 'timeout' && err.message === 'slow');
  await assert.rejects(withTimeout(Promise.reject(new Error('boom')), 50, 'x'), /boom/);
}

// 9. motionFlows: a real devicemotion reading counts as permission; an empty
// one (desktop Chrome sends nulls) or silence does not, and listeners go away.
{
  const fakeWindow = () => {
    const ls = new Set();
    return { ls, addEventListener: (t, f) => t === 'devicemotion' && ls.add(f), removeEventListener: (t, f) => ls.delete(f), fire: (e) => [...ls].forEach((f) => f(e)) };
  };
  const w1 = fakeWindow();
  const p1 = motionFlows(200, w1);
  w1.fire({ rotationRate: { alpha: null }, accelerationIncludingGravity: { x: null } });
  w1.fire({ rotationRate: { alpha: 0.4 }, accelerationIncludingGravity: { x: 0.1 } });
  assert.equal(await p1, true);
  assert.equal(w1.ls.size, 0, 'listener removed');
  const w2 = fakeWindow();
  const p2 = motionFlows(30, w2);
  w2.fire({ rotationRate: null, accelerationIncludingGravity: null });
  assert.equal(await p2, false);
  assert.equal(w2.ls.size, 0, 'listener removed after the timeout');
  assert.equal(await motionFlows(10, null), false, 'no window (Node)');
}

console.log('tracker.check: all good');
