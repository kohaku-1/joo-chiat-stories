// Renderers for the Heritage Lens.
// createArEngine: the life-size street over the camera feed. It grows out of
// the printed card or the real facade when the tracker in src/ar finds one,
// and appears in front of the viewer anyway when it does not (or when the
// tracker or the camera fails): see placement.js for where it goes.
// createWalkEngine: no camera; walk the street on screen.
//
// Both pass street.pick() results to onPick unchanged ({ kind: 'fact', key },
// { kind: 'door', house } or null) and expose openDoor(house) -> Promise and
// closeDoor(house) for going inside.
import * as THREE from 'three';
import { createRenderer, addLights, easeInOut } from '../world/toon.js';
import { TARGET, EYE_H, FAR_KERB_Z, LENS_VIEW, PRINT_W } from '../world/units.js';
import { ERAS } from '../world/eras.js';
import { createTracker, coverProjection, phoneFocal } from '../ar/tracker.js';
// The Lens's start tap asks for motion sensors through this (one shared answer).
export { requestMotionAccess } from '../ar/tracker.js';
import { watchOrientation } from '../ar/orientation.js';
import * as PL from './placement.js';
import { createStreet, lerpOklab } from './street.js';

const GROW_MS = 3600; // card size to life size
const ANCHOR_MS = 1000; // moving onto a card found later, or after drift
const NEAR_M = 0.05;
const FAR_M = 400;
// 6DoF: only a large, lasting disagreement with the card moves the street.
const DRIFT_M = 0.5;
const DRIFT_RAD = (10 * Math.PI) / 180;
const DRIFT_MS = 1000;
// 3DoF: the card re-aligns the heading when it disagrees by more than this.
const REALIGN_RAD = (3 * Math.PI) / 180;
const REALIGN_MS = 500;

// World metres -> target units (1 = the target image's width, origin at its
// centre, +y image up, +z out of the image) for the old table and wall
// dioramas. Kept for street.check.mjs.
export function anchorMatrix(placement, out = new THREE.Matrix4()) {
  const k = 1 / TARGET.width;
  const s = new THREE.Matrix4().makeScale(k, k, k);
  if (placement === 'wall') return out.copy(s).multiply(new THREE.Matrix4().makeTranslation(0, -TARGET.centerY, 0));
  const h = TARGET.pixels[1] / TARGET.pixels[0];
  return out.makeTranslation(0, h / 2, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(s);
}

function overlayCanvas(container) {
  const c = document.createElement('canvas');
  c.className = 'lens-canvas';
  container.appendChild(c);
  return c;
}

function tapPicker(canvas, camera, getStreet, onPick) {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down = null;
  const onDown = (e) => (down = { x: e.clientX, y: e.clientY });
  const onUp = (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) return;
    const street = getStreet();
    if (!street) return;
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    onPick(street.pick(ray));
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  return () => {
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointerup', onUp);
  };
}

// The movement joystick (bottom-left; lens.css hides it on desktops, which
// walk with the keys). Both engines read stick.x and stick.y (-1..1, y down).
// Its touches stay its own: they neither look around nor reach the simulator.
function createStick(container) {
  const stick = { x: 0, y: 0 };
  const pad = document.createElement('div');
  pad.className = 'walk-stick';
  pad.innerHTML = '<span></span>';
  pad.setAttribute('aria-hidden', 'true');
  container.appendChild(pad);
  const knob = pad.firstChild;
  let id = null;
  const move = (e) => {
    const r = pad.getBoundingClientRect();
    let px = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let py = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const m = Math.hypot(px, py);
    if (m > 1) {
      px /= m;
      py /= m;
    }
    stick.x = px;
    stick.y = py;
    knob.style.transform = `translate(${px * 28}px, ${py * 28}px)`;
  };
  const down = (e) => {
    e.stopPropagation();
    id = e.pointerId;
    try {
      pad.setPointerCapture?.(e.pointerId);
    } catch {
      /* the pointer already went away: the stick still follows this press */
    }
    move(e);
  };
  const over = (e) => {
    if (e.pointerId !== id) return;
    e.stopPropagation();
    move(e);
  };
  const end = (e) => {
    if (e && e.pointerId !== id) return;
    id = null;
    stick.x = stick.y = 0;
    knob.style.transform = '';
  };
  pad.addEventListener('pointerdown', down);
  pad.addEventListener('pointermove', over);
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  return {
    stick,
    // Hidden: no movement, and a held stick lets go.
    show(on) {
      const d = on ? '' : 'none';
      if (pad.style.display === d) return;
      pad.style.display = d;
      if (!on) end();
    },
    dispose() {
      pad.remove();
    },
  };
}

// WASD and the arrow keys (Shift to hurry), ignored while typing or on a slider.
const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];
function moveKeys() {
  const keys = new Set();
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea, select')) return;
    const k = e.key.toLowerCase();
    if (!MOVE_KEYS.includes(k)) return;
    if (e.type === 'keydown') keys.add(k);
    else keys.delete(k);
  };
  const onBlur = () => keys.clear();
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', onBlur);
  return {
    keys,
    dispose() {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
    },
  };
}

// Stick and keys together: { mx (right), my (forward), m (0..1), speed (m/s) }.
const WALK_SPEED = 1.4;
function moveInput(stick, keys, out) {
  let mx = stick.x;
  let my = -stick.y;
  if (keys.has('w') || keys.has('arrowup')) my += 1;
  if (keys.has('s') || keys.has('arrowdown')) my -= 1;
  if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
  if (keys.has('d') || keys.has('arrowright')) mx += 1;
  out.mx = mx;
  out.my = my;
  out.m = Math.min(1, Math.hypot(mx, my));
  out.speed = out.m * WALK_SPEED * (keys.has('shift') ? 2 : 1);
  return out;
}

// OutlineEffect renders its first pass with renderer.autoClear = effect.autoClear,
// which it never sets, so nothing is cleared between frames. Leftover depth
// then hides parts of the next frame and people flash as pale ghosts (seen
// on era changes, when frames are slow).
function clearEachFrame(effect) {
  effect.autoClear = true;
}

// Dusk (1950s-60s evening) dims the sun and warms it.
const DAY_SUN = new THREE.Color(0xfff1d6);
const DUSK_SUN = new THREE.Color('#F2A066');
function lightFor(lights, dusk) {
  lights.hemi.intensity = 1.6 * (1 - 0.2 * dusk);
  lights.dir.intensity = 2.2 * (1 - 0.35 * dusk);
  lights.dir.color.copy(DAY_SUN).lerp(DUSK_SUN, dusk);
}

// Sky without a camera: a vertical gradient (on `el`, behind the transparent
// canvas) that eases to each era's colours (and to dusk), plus a haze of the
// same colour. CSS keeps the era change smooth without re-uploading a texture
// every frame. on(level): 1 full sky, 0 cleared for the camera feed (the haze
// moves out of reach); in between (the Lens's blend) the haze thins out.
function makeSky(el, scene, street, eraIndex) {
  const fog = new THREE.Fog(new THREE.Color(), 9, 25);
  scene.fog = fog;
  const skyTop = new THREE.Color(ERAS[eraIndex].sky[0]);
  const skyLow = new THREE.Color(ERAS[eraIndex].sky[1]);
  const wantTop = new THREE.Color();
  const wantLow = new THREE.Color();
  // The era's colours, parsed once per era (Color.set(string) allocates).
  const eraTop = new THREE.Color();
  const eraLow = new THREE.Color();
  const duskTop = new THREE.Color();
  const duskLow = new THREE.Color();
  let parsedEra = null;
  let lastTop = -1;
  let lastLow = -1;
  let level = 1;
  function step(dt) {
    const e = street.era;
    const d = street.dusk;
    if (e !== parsedEra) {
      parsedEra = e;
      eraTop.set(e.sky[0]);
      eraLow.set(e.sky[1]);
      if (e.dusk) {
        duskTop.set(e.dusk[0]);
        duskLow.set(e.dusk[1]);
      }
    }
    wantTop.copy(eraTop);
    wantLow.copy(eraLow);
    if (e.dusk && d > 0) {
      wantTop.lerp(duskTop, d);
      wantLow.lerp(duskLow, d);
    }
    const k = dt < 0 ? 1 : Math.min(1, dt * 2.5);
    lerpOklab(skyTop, skyTop, wantTop, k);
    lerpOklab(skyLow, skyLow, wantLow, k);
    // The haze keeps most of the day colour so dusk never greys the street.
    fog.color.copy(eraLow).lerp(skyLow, 0.4);
    if (!(level > 0)) return;
    const top = skyTop.getHex();
    const low = skyLow.getHex();
    if (top === lastTop && low === lastLow) return;
    lastTop = top;
    lastLow = low;
    // The ground meets the sky at about mid-screen; below that the sky is never seen.
    el.style.background = `linear-gradient(#${skyTop.getHexString()}, #${skyLow.getHexString()} 60%)`;
  }
  step(-1);
  return {
    step,
    get visible() {
      return level > 0;
    },
    get level() {
      return level;
    },
    on(show) {
      const k = show === true ? 1 : show === false ? 0 : Math.max(0, Math.min(1, show));
      if (k === level) return;
      const was = level > 0;
      level = k;
      // Without the sky the haze would tint the street against the camera
      // picture; with some of it, a thinner haze.
      fog.near = k > 0 ? 9 / k : 1e4;
      fog.far = k > 0 ? 25 / k : 2e4;
      if (!(k > 0)) {
        lastTop = -1;
        el.style.background = 'transparent';
      } else if (!was) {
        lastTop = -1;
        step(0);
      }
    },
  };
}

// Pause the render loop while the page is hidden.
function loop(frame) {
  let raf = 0;
  let running = false;
  let last = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame(dt, now);
  };
  const onVis = () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && running) {
      last = performance.now();
      tick();
    }
  };
  document.addEventListener('visibilitychange', onVis);
  return {
    start() {
      if (running) return;
      running = true;
      last = performance.now();
      tick();
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    dispose() {
      this.stop();
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}

// A perspective matrix with the Lens's own near and far planes (metres),
// keeping the focal lengths and principal point of the tracker's.
function setNearFar(m, near, far) {
  const e = m.elements;
  e[10] = -(far + near) / (far - near);
  e[14] = (-2 * far * near) / (far - near);
  return m;
}

// A portrait phone would see a 34 degree slice of the street; widen the
// vertical angle so about 60 degrees fit across, short of fisheye.
function screenFov(aspect) {
  return Math.min(92, Math.max(68, (2 * Math.atan(Math.tan((31 * Math.PI) / 180) / aspect) * 180) / Math.PI));
}

// Camera errors (the tracker's English messages): the same camera would fail
// again, so the street goes up over the sky. Anything else is the tracker's
// own trouble, and the Lens opens the camera itself.
const CAMERA_TROUBLE = /blocked|denied|not allowed|no (rear )?camera|cannot open the camera|camera (could|did) not start|close other apps/i;

// The Lens's own camera (opened when the tracker failed) could not start. In
// the trackers' wording, so Lens.jsx translates them like theirs.
const OWN_CAMERA = {
  blocked: 'Camera access is blocked. Allow the camera for this site in your browser settings, then try again.',
  none: 'No camera was found on this device.',
  other: 'The camera could not start. Close other apps using it, then try again.',
};

const UP = new THREE.Vector3(0, 1, 0);

// The live AR street. Renders from the start; the tracker attaches when it
// has loaded (8th Wall is 6.5 MB) and the street never waits for it.
// onState(snapshot) runs whenever the Lens UI should change (see `snap`),
// onLock() when the card or facade is first found (the stamp).
// blend (0..1): how much of the era's sky covers the camera picture behind
// the street once it stands (the Lens's Camera / Old street slider).
export async function createArEngine({ container, engine = 'auto', eraIndex = 0, startedAt = 0, blend = 0, onState = () => {}, onLock = () => {}, onPick = () => {} }) {
  const phone = window.matchMedia?.('(pointer: coarse)').matches;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // The virtual backdrop (sky) sits between the camera feed (the trackers
  // prepend theirs) and the street's canvas.
  const backdrop = document.createElement('div');
  backdrop.className = 'lens-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');
  backdrop.style.opacity = '0';
  container.appendChild(backdrop);
  let blendLevel = Math.max(0, Math.min(1, +blend || 0));
  const canvas = overlayCanvas(container);
  const { renderer, effect } = createRenderer(canvas, { alpha: true });
  clearEachFrame(effect);
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.localClippingEnabled = true;
  // During the grow everything behind the viewer's spot is cut away, so the
  // camera, coming down out of the sky into the street, never passes through
  // a house. One plane always (a far-away no-op otherwise): changing the count
  // would recompile every material.
  const growPlane = new THREE.Plane(UP.clone(), 1e6);
  renderer.clippingPlanes = [growPlane];
  const scene = new THREE.Scene();
  const lights = addLights(scene);
  // The street root sits in `holder`, whose matrix is the placement. The sun
  // turns with the street so the houses are always lit the same way.
  const holder = new THREE.Group();
  holder.matrixAutoUpdate = false;
  holder.visible = false;
  scene.add(holder);
  holder.add(lights.dir, lights.dir.target);
  const street = createStreet({ layout: 'walk', eraIndex, quality: phone ? 'low' : 'high' });
  holder.add(street.root);
  const sky = makeSky(backdrop, scene, street, eraIndex);
  sky.on(false);
  const camera = new THREE.PerspectiveCamera(60, 1, NEAR_M, FAR_M);
  camera.matrixAutoUpdate = false;
  // The stick (and WASD) moves the viewer through the standing street.
  const pad = createStick(container);
  pad.show(false);
  const moves = moveKeys();
  const input = {};
  let parked = false; // a door is open

  // ---- what the Lens UI shows (onState gets a copy when anything changes).
  const snap = {
    phase: 'idle', // idle | searching | growing | placed
    placement: null, // card | free
    reason: null, // card | timeout (no card within 3 s) | slow (no camera within 8 s) | camera | tracker | found after <one of those>
    problem: null, // camera | tracker: something failed (also after placement)
    message: '', // the tracker's last error (English)
    kind: null, // table | wall, for a card
    dof: 3, // 6: world tracking, walk through the street
    look: 'drag', // 6dof | gyro | drag: how to look around
    sky: false, // no camera feed: the street stands over a sky
    cameraLive: false,
    countdown: null, // seconds until the street appears without the card
    trackerState: 'loading',
    found: 0, // times the card took over the placement
    down: false, // the camera points well below the horizon (at a card on a table): the houses are above the view
  };
  let dirty = true;
  const set = (k, v) => {
    if (snap[k] !== v) {
      snap[k] = v;
      dirty = true;
    }
  };

  // ---- tracker and camera ------------------------------------------------
  let tracker = null;
  let trackerLive = false; // its camera feed is up
  let liveAt = 0;
  let startAt = 0;
  let started = false;
  let disposed = false;
  let lastError = null;
  let own = null; // { video, stream, live }: the Lens's own camera when the tracker failed
  let gyro = null;
  let trackerTry = 0;

  function onTrackerStatus(s, my) {
    if (disposed || my !== trackerTry) return;
    set('trackerState', s.state);
    if (s.state === 'searching' || s.state === 'tracking' || s.state === 'lost') trackerLive = true;
    if (s.state === 'error') fail(s.message);
  }

  function fail(message) {
    lastError = message || 'error';
    set('message', lastError);
    const cam = CAMERA_TROUBLE.test(lastError);
    set('problem', cam ? 'camera' : 'tracker');
    trackerLive = false;
    const t = tracker;
    tracker = null;
    trackerTry++;
    t?.dispose();
    if (!cam) openOwnCamera();
    dirty = true;
  }

  async function attachTracker() {
    const my = ++trackerTry;
    try {
      const t = await createTracker({ container, engine, onStatus: (s) => onTrackerStatus(s, my) });
      if (disposed || my !== trackerTry) return t.dispose();
      tracker = t;
      resize();
      await t.start();
      // The street already stands (it did not wait for the tracker): the simulator's phone lifts now.
      if (!disposed && my === trackerTry && (snap.phase === 'growing' || snap.phase === 'placed')) t.lift?.();
    } catch (err) {
      console.error(err);
      if (!disposed && my === trackerTry) fail(err?.message);
    }
  }

  // The tracker could not run but the camera may: show the street over it,
  // turned by the gyroscope.
  async function openOwnCamera() {
    if (own || disposed || !navigator.mediaDevices?.getUserMedia) return;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.setAttribute('muted', '');
    video.setAttribute('aria-hidden', 'true');
    video.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block';
    own = { video, stream: null, live: false };
    const mine = own;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (disposed || own !== mine) return stream.getTracks().forEach((tr) => tr.stop());
      mine.stream = stream;
      container.prepend(video);
      video.srcObject = stream;
      await video.play();
      if (!video.videoWidth) await new Promise((r) => video.addEventListener('loadedmetadata', r, { once: true }));
      if (disposed || own !== mine) return;
      mine.live = true;
      dirty = true;
    } catch (err) {
      console.warn('[lens] camera unavailable', err);
      if (own === mine) {
        video.remove();
        mine.stream?.getTracks().forEach((tr) => tr.stop());
        mine.failed = err?.name || 'error';
        // No camera either: the note says so (the street is already over the sky).
        if (!disposed) {
          const why = /NotAllowed|Security/.test(mine.failed) ? OWN_CAMERA.blocked : /NotFound|Overconstrained/.test(mine.failed) ? OWN_CAMERA.none : OWN_CAMERA.other;
          lastError = `${lastError ? lastError + ' / ' : ''}${why}`;
          set('message', why);
          set('problem', 'camera');
        }
      }
    }
  }
  function closeOwnCamera() {
    if (!own) return;
    own.stream?.getTracks().forEach((tr) => tr.stop());
    own.video.srcObject = null;
    own.video.remove();
    own = null;
  }

  // ---- looking around (3DoF): gyroscope, or dragging ------------------------
  const drag = { yaw: 0, pitch: 0, id: null, x: 0, y: 0 };
  const canDrag = () => snap.dof === 3 && !(gyro?.has && feedLive());
  const onDragDown = (e) => {
    drag.id = e.pointerId;
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  const onDragMove = (e) => {
    if (e.pointerId !== drag.id) return;
    if (canDrag() && snap.phase !== 'searching' && snap.phase !== 'idle') {
      drag.yaw += (e.clientX - drag.x) * 0.005;
      if (!gyro?.has) drag.pitch = Math.max(-1.2, Math.min(1.2, drag.pitch + (e.clientY - drag.y) * 0.004));
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
  };
  const onDragUp = (e) => {
    if (e.pointerId === drag.id) drag.id = null;
  };
  canvas.addEventListener('pointerdown', onDragDown);
  window.addEventListener('pointermove', onDragMove);
  window.addEventListener('pointerup', onDragUp);
  window.addEventListener('pointercancel', onDragUp);

  const offPick = tapPicker(canvas, camera, () => (snap.phase === 'growing' || snap.phase === 'placed' ? street : null), onPick);

  function feedLive() {
    return trackerLive || !!own?.live;
  }

  let view = [1, 1];
  function resize() {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    view = [w, h];
    renderer.setSize(w, h, false);
    tracker?.resize(w, h);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // ---- placement state ---------------------------------------------------
  const P = PL.placement(); // current
  const animFrom = PL.placement();
  const animTo = PL.placement();
  const anim = { on: false, kind: '', t0: 0, ms: 0 };
  let growViewZ = LENS_VIEW.z;
  let cardRel = null; // 6DoF: the placement relative to the card's frame
  const relScratch = {};
  const candidate = PL.placement();
  let disagreeSince = 0;

  // Scratch, so the frame loop allocates nothing.
  const camPos = new THREE.Vector3();
  const camQuat = new THREE.Quaternion();
  const camScl = new THREE.Vector3();
  const camFwd = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const lastCam = new THREE.Vector3();
  let lastYaw = 0;
  let frameKey = '';
  const feet = new THREE.Vector3();
  const qDrag = new THREE.Quaternion();
  const qPitch = new THREE.Quaternion();
  const eYaw = new THREE.Euler(0, 0, 0, 'YXZ');
  const relM = new THREE.Matrix4();
  const invCam = new THREE.Matrix4();
  const cardM = new THREE.Matrix4();
  const cardPos = new THREE.Vector3();
  const cardQuat = new THREE.Quaternion();
  const cardScl = new THREE.Vector3();
  const card = PL.makeCard();
  const cardFilter = PL.poseFilter();
  let cardKnown = false; // a filtered card pose in the current frame
  let cardKind = 'table';
  const tmpV = {};
  const toFacade = new THREE.Vector3();

  // Where the stick has taken the viewer: an offset in street metres from
  // where the phone itself stands (6DoF: on top of real walking). It lives in
  // the street's frame, so a re-anchor carries it along. A new placement or
  // Replay starts from zero; moving onto a card found later fades it out
  // during the move.
  const walkOff = { x: 0, z: 0 };
  const walkFade = { on: false, x: 0, z: 0 };
  const walkTo = { x: 0, z: 0 };
  const viewSt = {};
  function resetWalk() {
    walkOff.x = walkOff.z = 0;
    walkFade.on = false;
  }
  function stepWalk(dt) {
    if (snap.phase !== 'placed' || anim.on || parked) return;
    const { mx, my, m } = moveInput(pad.stick, moves.keys, input);
    if (m < 0.01) return;
    // Forward is where the phone faces, flat on the ground, in street axes
    // (street -z is heading 0: forward (-sin h, -cos h), right (cos h, -sin h)).
    const h = PL.cameraHeading(camFwd, camUp) - P.yaw;
    const fx = -Math.sin(h) * my + Math.cos(h) * mx;
    const fz = -Math.cos(h) * my - Math.sin(h) * mx;
    const len = Math.hypot(fx, fz) || 1;
    const d = (input.speed * dt) / P.s;
    PL.worldToStreet(P, camPos.x, camPos.y, camPos.z, viewSt);
    walkTo.x = viewSt.x + walkOff.x + (fx / len) * d;
    walkTo.z = viewSt.z + walkOff.z + (fz / len) * d;
    // The same bounds as walk mode: the road and pavements, never into a
    // front yard or a house, and around lamps, trees, stalls, cars and people.
    street.collide(walkTo, 0.3);
    walkOff.x = walkTo.x - viewSt.x;
    walkOff.z = walkTo.z - viewSt.z;
  }
  // The rendering (and tap) camera stands where the stick took the viewer.
  // Everything else (placement, the card) works from the phone's own pose.
  function applyWalk() {
    if (!walkOff.x && !walkOff.z) return;
    const c = Math.cos(P.yaw) * P.s;
    const sn = Math.sin(P.yaw) * P.s;
    const e = camera.matrixWorld.elements;
    e[12] += c * walkOff.x + sn * walkOff.z;
    e[14] += -sn * walkOff.x + c * walkOff.z;
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  }

  // 6DoF: metres per tracker unit. 8th Wall's SLAM units are metres only when
  // the phone started about 1.45 m above the surface SLAM took as its ground;
  // over a card on a table that is the table and a unit is about 0.3-0.5 m.
  // The tracker measures it from the target's known width (metresPerUnit);
  // until then units are taken as metres. Every tracker pose is scaled by it,
  // which leaves the picture unchanged (the whole world scales about the
  // origin) and makes a real step one street metre.
  let mpu = 1;
  function floorY(st) {
    if (snap.dof !== 6) return 0;
    // SLAM's ground is the floor only when the units came out as metres.
    if (st && st.groundY != null && Math.abs(mpu - 1) < 0.25) return st.groundY * mpu;
    return camPos.y - EYE_H;
  }

  // ---- the camera, per frame ---------------------------------------------
  function placeCamera(st) {
    const six = snap.dof === 6;
    if (six) {
      camera.matrixWorld.copy(st.camera);
      const e = camera.matrixWorld.elements;
      e[12] *= mpu;
      e[13] *= mpu;
      e[14] *= mpu;
      camera.projectionMatrix.copy(st.projection);
    } else {
      // Rotation: SLAM (gravity aligned) if the tracker has it, else the gyroscope, else dragging.
      if (st && tracker?.worldTracking && trackerLive) {
        st.camera.decompose(camPos, camQuat, camScl);
      } else if (gyro?.has) camQuat.copy(gyro.quaternion);
      else camQuat.identity();
      if (drag.yaw) {
        qDrag.setFromAxisAngle(UP, -drag.yaw);
        camQuat.premultiply(qDrag);
      }
      if (!gyro?.has && drag.pitch) {
        eYaw.set(-drag.pitch, 0, 0);
        camQuat.multiply(qPitch.setFromEuler(eYaw));
      }
      camPos.set(0, EYE_H, 0);
      camScl.set(1, 1, 1);
      camera.matrixWorld.compose(camPos, camQuat, camScl);
      if (st && trackerLive) camera.projectionMatrix.copy(st.projection);
      else if (own?.live) coverProjection(camera.projectionMatrix, phoneFocal(own.video.videoWidth, own.video.videoHeight), own.video.videoWidth, own.video.videoHeight, view[0], view[1], NEAR_M, FAR_M);
      else {
        camera.aspect = view[0] / view[1];
        camera.fov = screenFov(camera.aspect);
        camera.near = NEAR_M;
        camera.far = FAR_M;
        camera.updateProjectionMatrix();
      }
    }
    setNearFar(camera.projectionMatrix, NEAR_M, FAR_M);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    camera.matrixWorld.decompose(camPos, camQuat, camScl);
    camFwd.set(0, 0, -1).applyQuaternion(camQuat);
    camUp.set(0, 1, 0).applyQuaternion(camQuat);
  }

  // ---- the card, in the current frame (metres), filtered ------------------
  function readCard(st, now) {
    // A tracker may say its card pose is not trustworthy yet (target.stable
    // false: 8th Wall's first seconds). Such poses are not read at all, so the
    // filter and the remembered card only ever hold placeable poses. Trackers
    // that do not say (undefined) are trusted.
    if (!st || !trackerLive || !st.target.visible || st.target.stable === false) return false;
    if (snap.dof === 6) {
      cardM.copy(st.target.matrix);
      const e = cardM.elements;
      for (let i = 0; i < 15; i++) if (i % 4 !== 3) e[i] *= mpu;
    } else {
      // Card relative to the tracker's camera, in metres, then into our frame.
      const e = st.target.matrix.elements;
      const units = Math.hypot(e[0], e[1], e[2]) || 1;
      const unitM = st.metresPerUnit > 0 ? st.metresPerUnit : st.metric ? 1 : PRINT_W / units;
      invCam.copy(st.camera).invert();
      relM.multiplyMatrices(invCam, st.target.matrix);
      const r = relM.elements;
      for (let i = 0; i < 15; i++) if (i % 4 !== 3) r[i] *= unitM;
      cardM.multiplyMatrices(camera.matrixWorld, relM);
    }
    cardM.decompose(cardPos, cardQuat, cardScl);
    cardFilter.filter(cardPos, cardQuat, now / 1000);
    cardM.compose(cardPos, cardQuat, cardScl);
    PL.cardFromElements(cardM.elements, 1, card);
    cardKind = PL.cardKind(card, UP);
    cardKnown = true;
    return true;
  }

  // ---- placements --------------------------------------------------------
  function lifeForCard(out) {
    const yaw = PL.cardYaw(card, cardKind);
    if (snap.dof === 6 && cardKind === 'wall') return PL.lifeOnWall(card, camPos, floorY(lastSt), out);
    feet.set(camPos.x, floorY(lastSt), camPos.z);
    return PL.viewerAnchored(feet, yaw, LENS_VIEW, out);
  }
  function lifeFree(out) {
    feet.set(camPos.x, floorY(lastSt), camPos.z);
    return PL.viewerAnchored(feet, PL.cameraHeading(camFwd, camUp), LENS_VIEW, out);
  }
  function rememberCardRel() {
    cardRel = snap.dof === 6 ? PL.relativeTo(card.c.x, card.c.z, PL.cardYaw(card, cardKind), animTo, relScratch) : null;
  }

  function beginGrow(now) {
    // animFrom: the small street; animTo: life size. The viewer's street z
    // decides where the grow cuts the street off behind them.
    growViewZ = Math.max(0.5, PL.worldToStreet(animTo, camPos.x, camPos.y, camPos.z, tmpV).z);
    PL.copyPlacement(P, animFrom);
    anim.on = true;
    anim.kind = 'grow';
    anim.t0 = now;
    anim.ms = reduce ? 0 : GROW_MS;
    street.grow(0);
    holder.visible = true;
    set('phase', 'growing');
  }
  function beginAnchor(now) {
    PL.copyPlacement(animFrom, P);
    anim.on = true;
    // 3DoF: both ends stand the viewer on LENS_VIEW, so the street turns about them.
    anim.kind = snap.dof === 3 ? 'turn' : 'anchor';
    anim.t0 = now;
    anim.ms = reduce ? 0 : ANCHOR_MS;
  }
  function finishAnim() {
    if (!anim.on) return;
    PL.copyPlacement(P, animTo);
    if (anim.kind === 'grow') {
      street.grow(1);
      set('phase', 'placed');
    }
    anim.on = false;
    if (walkFade.on) resetWalk();
    growPlane.normal.copy(UP);
    growPlane.constant = 1e6;
  }

  function placeOnCard(now) {
    lifeForCard(animTo);
    PL.miniAtCard(card, cardKind, animTo.yaw, animFrom);
    rememberCardRel();
    set('placement', 'card');
    set('reason', 'card');
    set('kind', cardKind);
    set('found', snap.found + 1);
    resetWalk();
    beginGrow(now);
    onLock(cardKind);
    // The simulator's virtual phone then lifts up to look along the street, as a person would.
    tracker?.lift?.();
  }
  function placeFree(reason, now) {
    lifeFree(animTo);
    PL.miniInFront(camPos, animTo.yaw, floorY(lastSt), animFrom);
    cardRel = null;
    set('placement', 'free');
    set('reason', reason);
    resetWalk();
    beginGrow(now);
    tracker?.lift?.();
  }

  // Placed: follow the card when it is in view (see the DRIFT and REALIGN limits).
  function followCard(now) {
    if (anim.on) return;
    if (snap.placement === 'free') {
      // Found after a free placement: move onto it.
      lifeForCard(animTo);
      beginAnchor(now);
      // The viewer goes back to where the phone stands, along with the move.
      walkFade.on = !!(walkOff.x || walkOff.z);
      walkFade.x = walkOff.x;
      walkFade.z = walkOff.z;
      rememberCardRel();
      set('placement', 'card');
      set('reason', `found after ${snap.reason}`);
      set('kind', cardKind);
      set('found', snap.found + 1);
      onLock(cardKind);
      tracker?.lift?.();
      return;
    }
    let far = false;
    if (snap.dof === 6) {
      if (!cardRel) {
        PL.copyPlacement(animTo, P);
        rememberCardRel();
        return;
      }
      PL.applyRelative(card.c.x, card.c.z, PL.cardYaw(card, cardKind), cardRel, candidate);
      const d = Math.hypot(candidate.x - P.x, candidate.y - P.y, candidate.z - P.z);
      far = d > DRIFT_M || Math.abs(PL.angleDiff(candidate.yaw, P.yaw)) > DRIFT_RAD;
      if (far && disagreeSince && now - disagreeSince > DRIFT_MS) {
        PL.copyPlacement(animTo, candidate);
        disagreeSince = 0;
        return beginAnchor(now);
      }
    } else {
      // 3DoF: the viewer stays on LENS_VIEW; only the heading follows the card.
      lifeForCard(candidate);
      far = Math.abs(PL.angleDiff(candidate.yaw, P.yaw)) > REALIGN_RAD;
      if (far && disagreeSince && now - disagreeSince > REALIGN_MS) {
        PL.copyPlacement(animTo, candidate);
        disagreeSince = 0;
        return beginAnchor(now);
      }
    }
    if (!far) disagreeSince = 0;
    else if (!disagreeSince) disagreeSince = now;
  }

  // The frame changed (3DoF <-> 6DoF, or the gyroscope woke up): keep the
  // street where it is relative to the viewer. keepEye (a new SLAM scale):
  // the eye height in the street stays too, so nothing moves on screen.
  const before = PL.placement();
  function reframe(keepEye) {
    if (snap.phase !== 'growing' && snap.phase !== 'placed') return;
    // The end state is what has to stand the viewer on the street (a grow or
    // re-anchor in progress then carries on from where it is, in the new frame).
    const end = anim.on ? animTo : P;
    let floor = floorY(lastSt);
    if (keepEye) floor = camPos.y - PL.worldToStreet(end, lastCam.x, lastCam.y, lastCam.z, tmpV).y * end.s;
    PL.copyPlacement(before, end);
    PL.reframe(end, lastCam, lastYaw, camPos, PL.cameraHeading(camFwd, camUp), floor, end);
    if (anim.on) {
      PL.carry(before, end, animFrom);
      PL.carry(before, end, P);
    }
    cardRel = null;
    cardFilter.reset();
    cardKnown = false;
  }

  // ---- frame -------------------------------------------------------------
  let lastSt = null;
  let shownLevel = 0;
  let fpsDt = 1 / 60;
  let t = 0;
  const runner = loop((dt, now) => {
    t += dt;
    fpsDt += (Math.max(dt, 1e-3) - fpsDt) * 0.05;
    const st = tracker ? tracker.frame() : null;
    lastSt = st;
    const live = feedLive();
    if (live && !liveAt) liveAt = now;
    set('cameraLive', live);

    // Which frame the street lives in.
    const six = !!(st && tracker.worldTracking && st.metric && trackerLive);
    set('dof', six ? 6 : 3);
    // A new scale waits for the grow or a re-anchor to finish (the picture is
    // the same at any scale; only walking during it is off).
    const k = six && st.metresPerUnit > 0 ? st.metresPerUnit : 1;
    let rescaled = false;
    if (!six) mpu = 1;
    else if (!anim.on && Math.abs(k / mpu - 1) > 0.05) {
      rescaled = true;
      mpu = k;
    }
    const key = six ? '6dof' : st && tracker?.worldTracking && trackerLive ? 'slam' : gyro?.has ? 'gyro' : 'drag';
    set('look', six ? '6dof' : gyro?.has ? 'gyro' : 'drag');
    placeCamera(st);
    if (frameKey && key !== frameKey) reframe(false);
    else if (rescaled) reframe(true);
    frameKey = key;

    // Only a found, stable card pose counts (see readCard); until then the 3 s
    // free placement still applies.
    const trusted = readCard(st, now);
    if (!trusted && st) cardFilter.reset();

    if (snap.phase === 'searching') {
      const left = PL.searchLeft(now, startAt, liveAt);
      set('countdown', Math.ceil(left / 1000));
      if (trusted) placeOnCard(now);
      else if (snap.problem) placeFree(snap.problem, now);
      else if (left <= 0) placeFree(liveAt ? 'timeout' : 'slow', now);
    } else if (trusted && (snap.phase === 'placed' || (snap.phase === 'growing' && !anim.on))) followCard(now);

    // Animate the grow or a re-anchor.
    if (anim.on) {
      const k = anim.ms > 0 ? Math.min(1, (now - anim.t0) / anim.ms) : 1;
      if (anim.kind === 'turn') {
        feet.set(camPos.x, floorY(lastSt), camPos.z);
        PL.viewerAnchored(feet, animFrom.yaw + PL.angleDiff(animTo.yaw, animFrom.yaw) * PL.easeTravel(k), LENS_VIEW, P);
      } else PL.blendPlacement(animFrom, animTo, PL.easeTravel(k), P);
      if (walkFade.on) {
        const left = 1 - PL.easeTravel(k);
        walkOff.x = walkFade.x * left;
        walkOff.z = walkFade.z * left;
      }
      if (anim.kind === 'grow') {
        street.grow(k);
        PL.streetToWorld(P, LENS_VIEW.x, 0, growViewZ, tmpV);
        toFacade.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
        growPlane.normal.copy(toFacade);
        growPlane.constant = -(toFacade.x * tmpV.x + toFacade.z * tmpV.z);
      }
      if (k >= 1) finishAnim();
    }
    pad.show(snap.phase === 'placed');
    stepWalk(dt);
    applyWalk();
    if (holder.visible) {
      PL.placementElements(P, holder.matrix.elements);
      holder.matrixWorldNeedsUpdate = true;
      // People stop for the viewer (and nobody walks into the camera).
      if (snap.phase === 'placed') {
        if (snap.dof === 6) {
          PL.worldToStreet(P, camPos.x, camPos.y, camPos.z, tmpV);
          street.setViewer(tmpV.x + walkOff.x, tmpV.z + walkOff.z);
        } else street.setViewer(LENS_VIEW.x + walkOff.x, LENS_VIEW.z + walkOff.z);
      }
      street.update(dt, t);
      lightFor(lights, street.dusk);
    }
    // The backdrop: none while searching; the blend over a live camera; all
    // sky without one.
    const level = holder.visible ? (live ? blendLevel : 1) : 0;
    sky.on(level);
    if (level !== shownLevel) {
      shownLevel = level;
      backdrop.style.opacity = String(level);
    }
    sky.step(dt);

    // Below about 30 degrees down the houses are out of view (hysteresis: 25).
    if (camFwd.y < -0.5) set('down', true);
    else if (camFwd.y > -0.42) set('down', false);

    lastCam.copy(camPos);
    lastYaw = PL.cameraHeading(camFwd, camUp);
    scene.updateMatrixWorld();
    street.syncClip();
    effect.render(scene, camera);

    if (dirty) {
      dirty = false;
      onState({ ...snap });
    }
  });

  return {
    get tracker() {
      return tracker; // for devtools/lens-debug/probe.js
    },
    async start() {
      if (started || disposed) return;
      started = true;
      startAt = startedAt || performance.now();
      set('phase', 'searching');
      gyro = watchOrientation();
      resize();
      runner.start();
      // Compile the street's materials while the camera starts, not on the first grow.
      setTimeout(() => {
        if (!disposed) street.warm(() => renderer.compile(scene, camera));
      }, 0);
      await attachTracker();
    },
    stop() {
      runner.stop();
    },
    resize,
    setEra(i, opts) {
      street.setEra(i, opts);
      street.warm(() => renderer.compile(scene, camera));
    },
    // Grow again, from the card (or a small street in front).
    replay() {
      if (snap.phase !== 'placed' && snap.phase !== 'growing') return;
      const now = performance.now();
      if (anim.on) finishAnim();
      // Back to where the phone stands, then grow again.
      resetWalk();
      PL.copyPlacement(animTo, P);
      if (snap.placement === 'card' && cardKnown) PL.miniAtCard(card, cardKind, P.yaw, animFrom);
      else PL.miniInFront(camPos, P.yaw, floorY(lastSt), animFrom);
      beginGrow(now);
    },
    openDoor(house) {
      parked = true;
      return street.openDoor(house);
    },
    closeDoor(house) {
      parked = false;
      street.closeDoor(house);
    },
    // 0..1: how much of the era's sky covers the camera picture (0: none).
    setBlend(v) {
      blendLevel = Math.max(0, Math.min(1, +v || 0));
    },
    get placement() {
      return snap.placement;
    },
    get street() {
      return street; // for checks and the dev console
    },
    get state() {
      return { ...snap };
    },
    // For the ?debug readout (src/lens/debug.js), about 4 times a second.
    debugInfo() {
      const st = lastSt;
      const tg = st?.target;
      const now = performance.now();
      const out = {
        engine: tracker?.engine ?? (snap.problem ? 'none' : 'loading'),
        status: snap.trackerState,
        worldTracking: tracker ? tracker.worldTracking : null,
        metric: st ? !!st.metric : null,
        groundY: st?.groundY ?? null,
        target: tg ? `${tg.visible ? 'VISIBLE' : 'hidden'} everSeen=${tg.everSeen} age=${tg.lastSeenAt ? ((now - tg.lastSeenAt) / 1000).toFixed(1) + 's' : '-'} name=${st.targetName ?? '-'}` : 'no tracker',
        phase: snap.phase,
        placement: snap.placement ? `${snap.placement}${snap.kind && snap.placement === 'card' ? ' ' + snap.kind : ''} (${snap.reason})` : `none (${snap.countdown ?? '-'} s left)`,
        dof: `${snap.dof}DoF ${frameKey}${snap.dof === 6 ? ` ${mpu.toFixed(2)} m/unit` : ''}`,
        look: `heading ${Math.round((PL.cameraHeading(camFwd, camUp) * 180) / Math.PI)} deg, pitch ${Math.round((Math.asin(Math.max(-1, Math.min(1, camFwd.y))) * 180) / Math.PI)} deg (${snap.look})`,
        camera: own ? `own ${own.live ? 'live' : own.failed ? 'failed ' + own.failed : 'opening'}` : trackerLive ? 'tracker live' : 'not live',
        sky: sky.visible ? `on ${Math.round(sky.level * 100)}% (blend ${Math.round(blendLevel * 100)}%)` : `off (blend ${Math.round(blendLevel * 100)}%)`,
        stick: `offset x=${walkOff.x.toFixed(2)} z=${walkOff.z.toFixed(2)} m${parked ? ' (door open)' : ''}`,
      };
      if (holder.visible) {
        PL.streetToWorld(P, 0, 0, 0, tmpV);
        const v = new THREE.Vector3(tmpV.x, tmpV.y, tmpV.z).applyMatrix4(camera.matrixWorldInverse);
        out.street = `origin from camera x=${v.x.toFixed(2)} y=${v.y.toFixed(2)} z=${v.z.toFixed(2)} m, scale ${P.s.toFixed(3)}`;
        PL.worldToStreet(P, camPos.x, camPos.y, camPos.z, tmpV);
        out.viewer = `street x=${tmpV.x.toFixed(2)} z=${tmpV.z.toFixed(2)} eye=${tmpV.y.toFixed(2)} m`;
      }
      out.fps = Math.round(1 / fpsDt);
      const vid = own?.video?.isConnected ? own.video : container.querySelector('video');
      const feed = vid?.videoWidth ? `${vid.videoWidth}x${vid.videoHeight}` : [...container.children].find((c) => c.tagName === 'CANVAS' && c !== canvas)?.width ? 'canvas' : '-';
      out.feed = `${feed} / canvas ${canvas.width}x${canvas.height} (${view[0]}x${view[1]} css, dpr ${renderer.getPixelRatio()})`;
      out.gyro = gyro ? (gyro.has ? `${gyro.events} events` : 'no events') : '-';
      out.error = lastError;
      const td = tracker?.debug;
      if (td) for (const [k, val] of Object.entries(td)) out[`tracker.${k}`] = val;
      return out;
    },
    dispose() {
      disposed = true;
      runner.dispose();
      ro.disconnect();
      offPick();
      canvas.removeEventListener('pointerdown', onDragDown);
      window.removeEventListener('pointermove', onDragMove);
      window.removeEventListener('pointerup', onDragUp);
      window.removeEventListener('pointercancel', onDragUp);
      pad.dispose();
      moves.dispose();
      backdrop.remove();
      gyro?.stop();
      trackerTry++;
      tracker?.dispose();
      tracker = null;
      closeOwnCamera();
      street.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

// Walk the street on screen: drag to look, joystick or WASD to move.
export async function createWalkEngine({ container, onPick = () => {}, eraIndex = 0 }) {
  const phone = window.matchMedia?.('(pointer: coarse)').matches;
  const canvas = overlayCanvas(container);
  // Transparent canvas over a CSS sky: the gradient eases between eras
  // without re-uploading a texture every frame.
  const { renderer, effect } = createRenderer(canvas, { alpha: true });
  clearEachFrame(effect);
  renderer.setPixelRatio(Math.min(phone ? 1.5 : 2, window.devicePixelRatio || 1));
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const lights = addLights(scene);
  const street = createStreet({ layout: 'walk', eraIndex, quality: phone ? 'low' : 'high' });
  scene.add(street.root);

  // Sky: a vertical gradient that eases to each era's colours (and to dusk).
  const sky = makeSky(canvas, scene, street, eraIndex);

  const camera = new THREE.PerspectiveCamera(68, 1, 0.05, 120);
  camera.rotation.order = 'YXZ';
  // Start on the far pavement, facing the near houses, a little up the street.
  // At yaw 0 the camera looks down -z; forward = (sin yaw, -cos yaw).
  const me = { x: -4.5, z: FAR_KERB_Z + 0.75, yaw: 0.42, pitch: -0.05, bob: 0 };
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let glide = null; // camera move to or from a doorway
  let parked = false; // controls off while looking in at a door
  let back = null; // where to step out to after a door
  function glideTo(x, z, yaw, pitch, secs = 0.8) {
    if (glide) glide.done(); // a newer move replaces the old one
    return new Promise((done) => {
      glide = { t: 0, secs, x0: me.x, z0: me.z, x1: x, z1: z, yaw0: me.yaw, dyaw: Math.atan2(Math.sin(yaw - me.yaw), Math.cos(yaw - me.yaw)), p0: me.pitch, p1: pitch, done };
    });
  }

  // Joystick (bottom-left) for touch; drag anywhere else to look.
  const pad = createStick(container);
  const { stick } = pad;
  const moves = moveKeys();
  const { keys } = moves;
  const input = {};

  let look = null;
  const onDown = (e) => (look = { id: e.pointerId, x: e.clientX, y: e.clientY });
  const onMove = (e) => {
    if (!look || e.pointerId !== look.id || glide || parked) return;
    me.yaw += (e.clientX - look.x) * 0.005;
    me.pitch = Math.max(-0.6, Math.min(0.6, me.pitch + (e.clientY - look.y) * 0.004));
    look.x = e.clientX;
    look.y = e.clientY;
  };
  const onUp = () => (look = null);
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  const offPick = tapPicker(canvas, camera, () => street, onPick);

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = screenFov(camera.aspect);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  let t = 0;
  const want = { x: 0, z: 0 };
  const runner = loop((dt) => {
    t += dt;
    let speed = 0;
    if (glide) {
      glide.t = Math.min(1, glide.t + dt / glide.secs);
      const k = easeInOut(glide.t);
      me.x = glide.x0 + (glide.x1 - glide.x0) * k;
      me.z = glide.z0 + (glide.z1 - glide.z0) * k;
      me.yaw = glide.yaw0 + glide.dyaw * k;
      me.pitch = glide.p0 + (glide.p1 - glide.p0) * k;
      if (glide.t >= 1) {
        const done = glide.done;
        glide = null;
        done();
      }
    } else if (!parked) {
      const { mx, my, m } = moveInput(stick, keys, input);
      if (m > 0.01) {
        const s = Math.sin(me.yaw);
        const c = Math.cos(me.yaw);
        const fx = s * my + c * mx;
        const fz = -c * my + s * mx;
        const len = Math.hypot(fx, fz) || 1;
        speed = input.speed;
        want.x = me.x + (fx / len) * speed * dt;
        want.z = me.z + (fz / len) * speed * dt;
        // Slide along houses, walls, lamps, trees, stalls, cars and people.
        street.collide(want, 0.3);
        speed = Math.hypot(want.x - me.x, want.z - me.z) / Math.max(dt, 1e-4);
        me.x = want.x;
        me.z = want.z;
        me.bob += dt * speed * 4.2;
      }
    }
    street.setViewer(me.x, me.z);
    const bob = reduce ? 0 : Math.sin(me.bob) * 0.02 * Math.min(1, speed);
    camera.position.set(me.x, EYE_H + bob, me.z);
    camera.rotation.set(-me.pitch, -me.yaw, 0);
    street.update(dt, t);
    sky.step(dt);
    lightFor(lights, street.dusk);
    street.root.updateMatrixWorld();
    street.syncClip();
    effect.render(scene, camera);
  });

  return {
    street, // for checks and the dev console
    start: () => runner.start(),
    stop: () => runner.stop(),
    resize,
    setEra(i, opts) {
      street.setEra(i, opts);
      // Compile the new era's materials now, not one by one as people appear.
      street.warm(() => renderer.compile(scene, camera));
    },
    // Swing the door open while the camera glides into the gateway to face it.
    openDoor(house) {
      parked = true;
      const v = street.doorView(house);
      back = v.back;
      const moved = glideTo(v.x, v.z, v.yaw, v.pitch);
      return Promise.all([moved, street.openDoor(house)]).then(() => {});
    },
    // Step back out onto the pavement, then walking resumes.
    closeDoor(house) {
      street.closeDoor(house);
      const to = back || me;
      back = null;
      glideTo(to.x, to.z, me.yaw, me.pitch, 0.5).then(() => {
        if (!back) parked = false; // unless another door was opened meanwhile
      });
    },
    dispose() {
      runner.dispose();
      ro.disconnect();
      offPick();
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      moves.dispose();
      street.dispose();
      renderer.dispose();
      canvas.remove();
      pad.dispose();
    },
  };
}
