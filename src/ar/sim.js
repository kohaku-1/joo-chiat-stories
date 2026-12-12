// Desktop stand-in for a phone camera, so the AR pipeline can be checked
// without one. It renders a small room into its own canvas as the "camera
// feed": a table with the printed facade card lying on it and the same card
// taped to the wall behind. A hand-held phone camera sways around the chosen
// card (?card=table|wall); drag to orbit, scroll to move closer or further.
//
// 'sim' reports ground truth like 8th Wall with SLAM: world-locked, gravity
// up, metric (metres, the floor at y = 0).
// 'sim-mindar' feeds the canvas to MindAR instead, so detection is tested end
// to end; its tracker also has truth() for comparing against ground truth.
//
// Test switches (query string, before the hash):
//   ?card=table|wall|none  which card the phone looks at; none: no card in
//                          the room at all, to test placement without a card
//   ?fail=camera           the camera is refused when the Lens starts
//   ?fail=tracker          the tracker cannot load (createTracker rejects)
import * as THREE from 'three';
import { TARGET } from '../world/units.js';
import { coverProjection, emptyState, phoneFocal } from './tracker.js';

export const CARD_W = 0.3; // printed card width, metres
const CARD_H = (CARD_W * TARGET.pixels[1]) / TARGET.pixels[0];
const TABLE_Y = 0.75;
const WALL_Z = -0.55;

function cardAt(x, y, z, tilt) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
}

// Card poses in the room (metres). Local axes are the target's: +x image
// right, +y image up, +z out of the print. Flat on the table the image top
// points away from a viewer standing at +z.
export const CARDS = {
  table: cardAt(-0.1, TABLE_Y + 0.0012, 0.08, -Math.PI / 2),
  wall: cardAt(0.38, 1.2, WALL_Z + 0.0012, 0),
};

// Where the hand-held camera hovers: elevation above the horizontal (rad) and distance (m).
const HOME = { table: { a: 0, e: 0.95, d: 0.6 }, wall: { a: 0, e: 0.06, d: 0.62 } };

// Room metres to tracker units (1 = card width). Rotations stay as they are.
export function toTrackerUnits(m, out = new THREE.Matrix4()) {
  out.copy(m);
  out.elements[12] /= CARD_W;
  out.elements[13] /= CARD_W;
  out.elements[14] /= CARD_W;
  return out;
}

// Ground truth for an overlay of viewW x viewH over the feedW x feedH feed.
export function groundTruth(out, cameraWorld, cardWorld, feedW, feedH, viewW, viewH) {
  coverProjection(out.projection, phoneFocal(feedW, feedH), feedW, feedH, viewW, viewH);
  toTrackerUnits(cameraWorld, out.camera);
  if (cardWorld) toTrackerUnits(cardWorld, out.target.matrix);
  return out;
}

// The virtual phone camera for a feedW x feedH stream (63 deg across the long side).
export function fitFeedCamera(cam, feedW, feedH) {
  cam.aspect = feedW / feedH;
  cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(feedH / 2 / phoneFocal(feedW, feedH)));
  cam.updateProjectionMatrix();
}

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const aimPoint = new THREE.Vector3();

// A phone in a hand: slow sway around the card, distance drifting in and out
// (kept within 0.3-1.2 m), a little roll and a faint tremor.
export function placeCamera(cam, aim, t, look) {
  const a = look.a + 0.38 * Math.sin(0.11 * t) + 0.1 * Math.sin(0.41 * t + 2);
  const e = look.e + 0.12 * Math.sin(0.17 * t + 1);
  const d = clamp(look.d * (1 + 0.22 * Math.sin(0.083 * t) + 0.04 * Math.sin(0.53 * t)), 0.3, 1.2);
  const ce = Math.cos(e);
  cam.position.set(aim.x + d * Math.sin(a) * ce, aim.y + d * Math.sin(e), aim.z + d * Math.cos(a) * ce);
  aimPoint.set(
    aim.x + 0.012 * Math.sin(0.7 * t) + 0.0012 * Math.sin(9.1 * t),
    aim.y + 0.008 * Math.sin(0.9 * t + 1) + 0.0012 * Math.sin(7.3 * t + 1),
    aim.z + 0.01 * Math.sin(0.6 * t + 2),
  );
  cam.up.set(0, 1, 0);
  cam.lookAt(aimPoint);
  cam.rotateZ(0.05 * Math.sin(0.23 * t));
  cam.updateMatrixWorld();
}

// After the street appears a person lifts the phone from the card to look
// along the street: the virtual phone rises to LIFT_Y and levels out over
// LIFT_MS, keeping where it stands and the way it faces. Then it sways a
// little; dragging looks around.
const LIFT_Y = 1.5;
const LIFT_MS = 1400;
const liftEase = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const _liftEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _liftQ = new THREE.Quaternion();
export function liftedPose(lift, t, look, outPos, outQuat) {
  const yaw = lift.yaw + (look.a - lift.a) + 0.12 * Math.sin(0.11 * t) + 0.04 * Math.sin(0.41 * t + 2);
  const pitch = clamp(0.05 - (look.e - lift.e) + 0.03 * Math.sin(0.17 * t + 1), -1.2, 1.2);
  _liftEuler.set(pitch, yaw, 0.03 * Math.sin(0.23 * t));
  outQuat.setFromEuler(_liftEuler);
  outPos.set(lift.x + 0.01 * Math.sin(0.6 * t), LIFT_Y + 0.008 * Math.sin(0.9 * t + 1), lift.z + 0.01 * Math.sin(0.7 * t + 2));
}

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#9c6b45';
  g.fillRect(0, 0, c.width, c.height);
  // Long grain lines with a slow wobble, plus planks.
  for (let i = 0; i < 260; i++) {
    const y0 = Math.random() * c.height;
    g.strokeStyle = `rgba(${60 + Math.random() * 40},${35 + Math.random() * 20},${20},${0.08 + Math.random() * 0.18})`;
    g.lineWidth = 0.6 + Math.random() * 2.2;
    g.beginPath();
    for (let x = 0; x <= c.width; x += 16) g.lineTo(x, y0 + 6 * Math.sin(x / 140 + i) + 2 * Math.sin(x / 37 + i * 3));
    g.stroke();
  }
  g.fillStyle = 'rgba(40,24,14,0.5)';
  for (let y = 128; y < c.height; y += 128) g.fillRect(0, y, c.width, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildRoom(print, anisotropy, withCards = true) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cfc6b6');
  const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), std('#7d7266'));
  floor.rotation.x = -Math.PI / 2;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), std('#e9e2d4'));
  wall.position.set(0, 2, WALL_Z);
  scene.add(floor, wall);

  const wood = woodTexture();
  wood.anisotropy = anisotropy;
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.85), std('#ffffff', { map: wood, roughness: 0.6 }));
  top.position.set(0, TABLE_Y - 0.02, 0);
  scene.add(top);
  const legMat = std('#5e4029');
  for (const [x, z] of [[-0.68, -0.36], [0.68, -0.36], [-0.68, 0.36], [0.68, 0.36]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, TABLE_Y - 0.04, 0.05), legMat);
    leg.position.set(x, (TABLE_Y - 0.04) / 2, z);
    scene.add(leg);
  }

  // The print sits on white card stock with a thin margin.
  print.colorSpace = THREE.SRGBColorSpace;
  print.anisotropy = anisotropy;
  const paper = std('#f4f1ea', { roughness: 0.9 });
  const ink = new THREE.MeshStandardMaterial({ map: print, roughness: 0.7 });
  const tape = new THREE.MeshStandardMaterial({ color: '#f2ebc9', roughness: 0.5, transparent: true, opacity: 0.7 });
  for (const [name, pose] of Object.entries(withCards ? CARDS : {})) {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    g.matrix.copy(pose);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(CARD_W + 0.014, CARD_H + 0.014, 0.001), paper);
    stock.position.z = -0.0006;
    const image = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H), ink);
    g.add(stock, image);
    if (name === 'wall') {
      for (const side of [-1, 1]) {
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.02), tape);
        strip.position.set(side * (CARD_W / 2 + 0.002), CARD_H / 2 + 0.002, 0.0004);
        strip.rotation.z = -side * 0.7;
        g.add(strip);
      }
    }
    scene.add(g);
  }

  scene.add(new THREE.HemisphereLight('#fffaf0', '#6f655a', 1.4));
  const sun = new THREE.DirectionalLight('#fff3df', 1.8);
  sun.position.set(1.2, 3, 2);
  scene.add(sun);
  return scene;
}

const TARGET_NAME = 'koon-seng-facade';
const CAMERA_BLOCKED = 'Camera access is blocked. Allow the camera for this site in your browser settings, then try again.';
const TRACKER_FAILED = 'The tracking data could not load. Check the connection and reload.';

export async function createSimTracker({ container, onStatus = () => {}, detect = false }) {
  const query = new URLSearchParams(location.search);
  const cardParam = query.get('card');
  const cardName = cardParam === 'wall' ? 'wall' : cardParam === 'none' ? 'none' : 'table';
  const fail = query.get('fail');
  const t0 = performance.now();
  const dbg = { engine: detect ? 'sim-mindar' : 'sim', phase: 'loading', card: cardName, fail: fail || null, camera: 'idle', feed: null, error: null, found: 0, lost: 0 };
  let lastState = '';
  const status = (state, message) => {
    if (detect || (state === lastState && !message)) return; // MindAR reports its own status
    lastState = state;
    onStatus({ state, message, engine: 'sim' });
  };
  status('loading');

  if (fail === 'tracker') {
    // Like MindAR failing to fetch its .mind file: nothing opens, createTracker rejects.
    onStatus({ state: 'error', message: TRACKER_FAILED, engine: detect ? 'mindar' : 'sim' });
    throw new Error(TRACKER_FAILED);
  }

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;background:#111;visibility:hidden';
  container.prepend(canvas);
  // preserveDrawingBuffer: MindAR reads this canvas from its own loop, after
  // the frame that drew it.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  const print = await new THREE.TextureLoader().loadAsync(TARGET.printUrl);
  const scene = buildRoom(print, renderer.capabilities.getMaxAnisotropy(), cardName !== 'none');
  const cam = new THREE.PerspectiveCamera(60, 1, 0.01, 30);

  // Ground truth in metres (like 8th Wall with its origin set so the floor is y = 0).
  const truth = emptyState();
  truth.up = new THREE.Vector3(0, 1, 0);
  truth.metric = true;
  truth.groundY = 0;
  truth.targetName = null;
  const cards = cardName === 'none' ? [] : Object.values(CARDS);
  const aim = cardName === 'none' ? new THREE.Vector3(0.1, TABLE_Y, 0) : new THREE.Vector3().setFromMatrixPosition(CARDS[cardName]);
  const look = { ...HOME[cardName === 'wall' ? 'wall' : 'table'] };
  const cardScale = new THREE.Matrix4().makeScale(CARD_W, CARD_W, CARD_W);
  // Tracker-unit truth for sim-mindar's truth() (the same as before: 1 unit = card width).
  const unitTruth = emptyState();
  unitTruth.up = truth.up;
  let feed = [0, 0];
  let view = [1, 1];
  let running = false;
  let simTime = 0;
  let lastNow = 0;
  let dragging = null;
  let lift = null; // { at, x, z, yaw, a, e, from: {pos, quat} } once the phone lifts
  const liftPos = new THREE.Vector3();
  const liftQuat = new THREE.Quaternion();
  const liftFwd = new THREE.Vector3();

  function resize(width, height) {
    view = [Math.max(1, width), Math.max(1, height)];
    // A phone streams 1280x720, turned to match how it is held.
    const next = view[1] >= view[0] ? [720, 1280] : [1280, 720];
    if (next[0] === feed[0] && next[1] === feed[1]) return;
    feed = next;
    dbg.feed = `${feed[0]}x${feed[1]}`;
    renderer.setSize(feed[0], feed[1], false);
    fitFeedCamera(cam, feed[0], feed[1]);
  }
  resize(container.clientWidth, container.clientHeight);

  const centre = new THREE.Vector3();
  const normal = new THREE.Vector3();
  // The card nearest the middle of the view, facing the camera, or null.
  function cardInView() {
    const s = Math.max(view[0] / feed[0], view[1] / feed[1]);
    const kx = (feed[0] * s) / view[0];
    const ky = (feed[1] * s) / view[1];
    let best = null;
    let bestD = Infinity;
    for (const pose of cards) {
      centre.setFromMatrixPosition(pose);
      normal.setFromMatrixColumn(pose, 2);
      if (normal.dot(cam.position) - normal.dot(centre) <= 0) continue;
      centre.project(cam);
      const x = centre.x * kx;
      const y = centre.y * ky;
      if (Math.abs(x) > 1 || Math.abs(y) > 1 || centre.z > 1) continue;
      if (x * x + y * y < bestD) {
        bestD = x * x + y * y;
        best = pose;
      }
    }
    return best;
  }

  function step() {
    const now = performance.now();
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
    lastNow = now;
    if (!running) return;
    if (!api.paused && !dragging) simTime += dt;
    if (lift) {
      liftedPose(lift, simTime, look, liftPos, liftQuat);
      const k = liftEase(Math.min(1, (now - lift.at) / LIFT_MS));
      cam.position.lerpVectors(lift.from.pos, liftPos, k);
      cam.quaternion.slerpQuaternions(lift.from.quat, liftQuat, k);
      cam.updateMatrixWorld();
    } else placeCamera(cam, aim, simTime, look);
    renderer.render(scene, cam);
    const card = cardInView();
    groundTruth(unitTruth, cam.matrixWorld, card, feed[0], feed[1], view[0], view[1]);
    coverProjection(truth.projection, phoneFocal(feed[0], feed[1]), feed[0], feed[1], view[0], view[1], 0.05, 300);
    truth.camera.copy(cam.matrixWorld);
    const t = truth.target;
    if (card) {
      t.matrix.multiplyMatrices(card, cardScale);
      unitTruth.target.visible = true;
      if (!t.visible) dbg.found++;
      t.visible = true;
      t.stable = true; // ground truth: placeable at once (tracker.js contract)
      t.everSeen = true;
      t.lastSeenAt = now;
      truth.targetName = TARGET_NAME;
      status('tracking');
    } else {
      if (t.visible) dbg.lost++;
      t.visible = false;
      t.stable = false;
      unitTruth.target.visible = false;
      status(t.everSeen ? 'lost' : 'searching');
    }
  }

  const onDown = (e) => {
    dragging = { x: e.clientX, y: e.clientY };
  };
  const onMove = (e) => {
    if (!dragging) return;
    look.a -= (e.clientX - dragging.x) * 0.006;
    look.e = clamp(look.e + (e.clientY - dragging.y) * 0.005, -0.5, 1.45);
    dragging = { x: e.clientX, y: e.clientY };
  };
  const onUp = () => {
    dragging = null;
  };
  const onWheel = (e) => {
    if (!lift) look.d = clamp(look.d * Math.exp(e.deltaY * 0.0012), 0.3, 1.2);
  };
  container.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  container.addEventListener('wheel', onWheel, { passive: true });

  dbg.phase = 'ready';
  dbg.loadMs = Math.round(performance.now() - t0);
  const api = {
    engine: 'sim',
    worldTracking: true,
    paused: false, // dev: freeze the virtual camera
    async start() {
      if (fail === 'camera') {
        dbg.camera = 'failed: denied';
        dbg.error = CAMERA_BLOCKED;
        dbg.phase = 'failed';
        onStatus({ state: 'error', message: CAMERA_BLOCKED, engine: detect ? 'mindar' : 'sim' });
        throw Object.assign(new Error(CAMERA_BLOCKED), { name: 'NotAllowedError' });
      }
      running = true;
      canvas.style.visibility = '';
      dbg.camera = 'live';
      dbg.phase = 'live';
      status(truth.target.visible ? 'tracking' : 'searching');
    },
    stop() {
      running = false;
      dbg.phase = 'stopped';
    },
    // The Lens calls this when the street appears: the phone lifts off the card (once).
    lift() {
      if (lift || !running) return;
      liftFwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
      if (Math.hypot(liftFwd.x, liftFwd.z) < 0.2) liftFwd.set(0, 1, 0).applyQuaternion(cam.quaternion);
      lift = {
        at: performance.now(),
        x: cam.position.x,
        z: cam.position.z,
        yaw: Math.atan2(-liftFwd.x, -liftFwd.z),
        a: look.a,
        e: look.e,
        from: { pos: cam.position.clone(), quat: cam.quaternion.clone() },
      };
      // liftedPose's sway is relative to simTime: start it from the current pose's yaw.
      lift.yaw -= 0.12 * Math.sin(0.11 * simTime) + 0.04 * Math.sin(0.41 * simTime + 2);
      dbg.lifted = true;
    },
    dispose() {
      running = false;
      container.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      container.removeEventListener('wheel', onWheel);
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
      });
      renderer.dispose();
      canvas.remove();
    },
    resize,
    frame() {
      step();
      return truth;
    },
    get debug() {
      return { ms: Math.round(performance.now() - t0), ...dbg };
    },
  };
  status('needs-permission');
  if (!detect) return api;

  const { createMindarTracker } = await import('./mindar.js');
  const mind = await createMindarTracker({ container, onStatus, source: canvas });
  return {
    engine: 'mindar',
    worldTracking: false,
    get paused() {
      return api.paused;
    },
    set paused(v) {
      api.paused = v;
    },
    async start() {
      await api.start();
      step(); // MindAR warms up on the first rendered frame
      await mind.start();
    },
    stop() {
      mind.stop();
      api.stop();
    },
    dispose() {
      mind.dispose();
      api.dispose();
    },
    resize(width, height) {
      resize(width, height);
      mind.resize(width, height);
    },
    frame() {
      step();
      return mind.frame();
    },
    truth: () => unitTruth,
    get debug() {
      return { ...(mind.debug || {}), sim: api.debug };
    },
  };
}
