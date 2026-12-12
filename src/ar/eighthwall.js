// 8th Wall engine (self-hosted binary) behind the shared Tracker interface.
// SLAM keeps content world-locked after the facade leaves the frame, which
// is what lets people walk around the houses. See brief-ar.md for the contract.
//
// The engine draws the camera feed on its own canvas (GlTextureRenderer);
// a small pipeline module copies the camera pose, the projection and the
// image target pose into the state that frame() returns. Nothing is rendered
// with XR8.Threejs: the renderer owns its overlay canvas.
//
// World units: with SLAM on, the engine runs in its default 'responsive'
// scale. In xr-slam.js, updateCameraProjectionMatrix({ origin, facing }) sets
// the scale to origin.y (`d = P.y` unless scale is 'absolute'), so the camera
// starts at origin.y above the ground plane y = 0. Starting it at a hand-held
// phone's height (CAMERA_HEIGHT) makes world units about metres, floor at 0.
import * as THREE from 'three';
import { PRINT_W, TARGET } from '../world/units.js';
import { makeDebug, poseGate, requestMotionAccess, withTimeout } from './tracker.js';

const XR_SRC = '/external/xr/xr.js'; // copied there by scripts/copy-xr.mjs
const TARGET_JSON = '/image-targets/koon-seng-facade.json';
const LOAD_TIMEOUT_MS = 60000; // xr.js + xr-slam.js are ~6.5 MB on a phone connection
export const CAMERA_HEIGHT = 1.45; // m, a phone held at chest height by a standing adult
const MOTION_WAIT_MS = 30000; // the iOS motion prompt: treat no answer as "no"
const CAMERA_STATUS_WAIT_MS = 10000; // XR8.run with no camera status at all: it is not going to start
// Failures where MindAR would fail too: no point switching engines.
const CAMERA_FAILED = {
  DENY_CAMERA: 'Camera access is blocked. Allow it in your browser settings, then try again.',
  NO_CAMERA: 'No camera was found on this device.',
};

const ONE = new THREE.Vector3(1, 1, 1);
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();

// Image target pose -> interface pose (origin at the centre of the FULL image,
// +x right, +y image-up, +z out of the image, 1 unit = full image width).
//
// The engine reports the centre of the tracked crop, scaled so 1 unit is the
// crop's height in the stored image (the long side of the 3:4 crops the CLI
// makes). Crop numbers in `properties` are in the stored image, which the
// image-target CLI rotates 90 degrees clockwise when the target is landscape
// (isRotated). The engine's pose is already in the upright (visual) frame, so
// only the crop offset has to be swapped into it. Same maths as the
// "cloudstudio-threejs-renderer" module inside xr.js.
export function targetMatrixFromDetail({ position, rotation, scale, properties }, out = new THREE.Matrix4()) {
  const { left, top, width, height, originalWidth, originalHeight, isRotated } = properties;
  // Stored-image offset from the crop centre to the full image centre, y up.
  const dx = (originalWidth / 2 - (left + width / 2)) / height;
  const dy = (-originalHeight / 2 + (top + height / 2)) / height;
  const fullWidth = (isRotated ? originalHeight : originalWidth) / height;
  out.compose(
    _p.set(position.x, position.y, position.z),
    _q.set(rotation.x, rotation.y, rotation.z, rotation.w),
    _s.set(scale, scale, scale),
  );
  _m.makeTranslation(isRotated ? -dy : dx, isRotated ? dx : dy, 0);
  out.multiply(_m);
  return out.multiply(_m.makeScale(fullWidth, fullWidth, fullWidth));
}

// Origin and facing for updateCameraProjectionMatrix: the phone starts at
// (0, height, 0) looking down -z, so the SLAM floor is y = 0. In 'responsive'
// scale 1 world unit is (the phone's real starting height / height) metres:
// 1 m when the phone really starts that far above the floor.
export function slamOrigin(height = CAMERA_HEIGHT) {
  return { origin: { x: 0, y: height, z: 0 }, facing: { w: 1, x: 0, y: 0, z: 0 } };
}

// Metres per SLAM unit from the target's width in SLAM units. In 'responsive'
// scale the camera starts CAMERA_HEIGHT units above whatever surface SLAM
// takes as the ground, which is the table when the phone starts out looking
// at a card on a table (seen in headless Chrome: the card lay at y = 0.003 and
// measured 0.76 units with the camera 1.88 card widths above it). The target's
// real width settles it: under 4 units it is the printed card (PRINT_W), above
// that the real facade (TARGET.width). null when implausible.
export function slamMetresPerUnit(targetWidthUnits) {
  if (!(targetWidthUnits > 0)) return null;
  const metres = targetWidthUnits < 4 ? PRINT_W : TARGET.width;
  const k = metres / targetWidthUnits;
  return k > 0.05 && k < 20 ? k : null;
}

// Tracks the target's width in SLAM units and says when it has settled (the
// first detections come before SLAM has its ground and can be 2x off).
export function widthSettler(count = 10, spread = 1.08) {
  const recent = [];
  return (w) => {
    recent.push(w);
    if (recent.length > count) recent.shift();
    if (recent.length < count) return null;
    const lo = Math.min(...recent);
    const hi = Math.max(...recent);
    if (!(lo > 0) || hi / lo > spread) return null;
    return [...recent].sort((a, b) => a - b)[count >> 1];
  };
}

// The MindAR finder (see FINDER below) reports the card in the camera's own
// frame, in card widths (mindarToTarget). Into SLAM world it goes through the
// SLAM camera pose and a scale s (world units per card width). Distance is
// what a single image cannot tell, so: a card lying flat (normal within 40 deg
// of up) sits on the SLAM ground, which fixes s along the camera ray. Anything
// else gets fallbackScale (the printed card's width in world units).
// Returns how s was chosen: 'ground' | 'assumed'.
const FLAT_COS = Math.cos((40 * Math.PI) / 180);
const _fq = new THREE.Quaternion();
const _fn = new THREE.Vector3();
const _fd = new THREE.Vector3();
const _fc = new THREE.Vector3();
const _fm = new THREE.Matrix4();
export function finderPose(camera, camFromCard, groundY, fallbackScale, out = new THREE.Matrix4()) {
  camera.decompose(_fc, _fq, _s);
  const e = camFromCard.elements;
  _fd.set(e[12], e[13], e[14]).applyQuaternion(_fq); // camera -> card, world axes, card widths
  _fn.set(e[8], e[9], e[10]).normalize().applyQuaternion(_fq); // card normal, world
  let s = fallbackScale;
  let how = 'assumed';
  if (groundY != null && Math.abs(_fn.y) > FLAT_COS && _fd.y < -0.05 * _fd.length()) {
    const k = (groundY - _fc.y) / _fd.y;
    if (k > 0.02 && k < 20) {
      s = k;
      how = 'ground';
    }
  }
  _fm.makeScale(s, s, s).multiply(camFromCard);
  out.multiplyMatrices(camera, _fm);
  return how;
}

// 8th Wall's own image pose before SLAM knows the depth: in headless runs the
// card first came out 1.638 units wide and below the floor (y -0.3 to -1.7),
// for 1-3 s at 60 cm and for the whole 10 s run at 30-40 cm, though in the
// right direction from the camera. A flat card found clearly below the SLAM
// ground (by over 10 % of the camera's height) is moved along that ray onto the
// ground. Cards on or above the ground (a table when SLAM took the floor) and
// upright cards are left alone. Returns true when it moved the card.
const _gi = new THREE.Matrix4();
const _gm = new THREE.Matrix4();
export function groundCard(camera, card, groundY, out = card) {
  if (groundY == null) return false;
  const camY = _fc.setFromMatrixPosition(camera).y;
  const cardY = card.elements[13];
  if (!(cardY < groundY - 0.1 * (camY - groundY))) return false;
  const w = _s.setFromMatrixScale(card).x;
  _gi.copy(camera).invert().multiply(card);
  _gi.premultiply(_fm.makeScale(1 / w, 1 / w, 1 / w));
  const tmp = _gm.copy(card);
  if (finderPose(camera, _gi, groundY, w, tmp) !== 'ground') return false;
  out.copy(tmp);
  return true;
}

// Engine IncompatibilityReasons numbers -> names.
export function reasonNames(reasons, table) {
  const names = Object.fromEntries(Object.entries(table || {}).map(([k, v]) => [v, k]));
  return reasons.map((r) => names[r] ?? String(r));
}

const looksLikePhoneOrTablet = () =>
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // iPadOS

const unsupported = (message) => Object.assign(new Error(message), { code: 'unsupported' });
const aborted = () => Object.assign(new Error('8th Wall start was abandoned'), { code: 'aborted' });

let xrPromise = null;
let xrLoadMs = null;
function loadXR8(timeoutMs) {
  if (window.XR8) return Promise.resolve(window.XR8);
  xrPromise ??= new Promise((resolve, reject) => {
    const t0 = performance.now();
    const script = document.createElement('script');
    // xr.js loads xr-slam.js with import(); if that fails it only shows up as
    // an unhandled rejection, and xrloaded never fires. Fail at once then.
    const onRejection = (e) => {
      const text = String(e.reason?.message || e.reason || '');
      if (/external\/xr\//.test(text)) fail(`The 8th Wall engine could not load (${text}).`);
    };
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('xrloaded', onLoaded);
    };
    const fail = (message) => {
      done();
      script.remove();
      xrPromise = null;
      reject(new Error(message));
    };
    // xrloaded fires once xr.js has initialised and the preloaded slam chunk is in.
    const onLoaded = () => {
      done();
      xrLoadMs = Math.round(performance.now() - t0);
      resolve(window.XR8);
    };
    const timer = setTimeout(() => fail('The 8th Wall engine took too long to load.'), timeoutMs);
    window.addEventListener('xrloaded', onLoaded);
    window.addEventListener('unhandledrejection', onRejection);
    script.src = XR_SRC;
    script.async = true;
    script.setAttribute('data-preload-chunks', 'slam');
    script.onerror = () => fail('Could not download the 8th Wall engine.');
    document.head.append(script);
  });
  return xrPromise;
}

// The image target's JSON and its luminance image. The engine loads the image
// itself, but a failure there is silent (the camera runs and the card is never
// found), so it is loaded here first: if it cannot load, creation fails and
// 'auto' uses MindAR. Fetched once per page; a failure is forgotten.
let targetPromise = null;
function loadTargetData() {
  targetPromise ??= fetch(TARGET_JSON)
    .then((r) => {
      if (!r.ok) throw new Error(`Image target missing (${r.status})`);
      return r.json();
    })
    .then(
      (data) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(data);
          img.onerror = () => reject(new Error(`Image target picture missing (${data.imagePath})`));
          img.src = data.imagePath;
        }),
    )
    .catch((err) => {
      targetPromise = null;
      throw err;
    });
  return targetPromise;
}

// Start downloading the engine (6.5 MB; 2.1 MB brotli) and the target early,
// e.g. while the Lens intro is read, so create8thWallTracker finds them ready.
export function preload8thWall() {
  if (!looksLikePhoneOrTablet()) return;
  loadXR8(LOAD_TIMEOUT_MS).catch(() => {});
  loadTargetData().catch(() => {});
}

// signal: AbortSignal; once aborted, creation stops before touching the page.
// onFail(reason): in 'auto' mode, called instead of reporting an error when
// 8th Wall cannot start here after all, so tracker.js can switch to MindAR.
export async function create8thWallTracker({ container, onStatus = () => {}, signal = null, onFail = null, loadTimeoutMs = LOAD_TIMEOUT_MS }) {
  const report = (state, message) => onStatus({ state, message, engine: '8thwall' });
  const dbg = makeDebug('8thwall');
  const d = dbg.d;

  if (!looksLikePhoneOrTablet()) throw unsupported('8th Wall world tracking needs a phone or tablet.');
  report('loading', 'Loading AR');

  const [XR8, targetData] = await Promise.all([loadXR8(loadTimeoutMs), withTimeout(loadTargetData(), loadTimeoutMs, 'The image target took too long to load.')]);
  if (signal?.aborted) throw aborted();
  d.loadMs = xrLoadMs ?? dbg.since();

  const allowedDevices = XR8.XrConfig.device().MOBILE;
  if (!XR8.XrDevice.isDeviceBrowserCompatible({ allowedDevices })) {
    const reasons = reasonNames(XR8.XrDevice.incompatibleReasons({ allowedDevices }), XR8.XrDevice.IncompatibilityReasons);
    let details = '';
    try {
      details = JSON.stringify(XR8.XrDevice.incompatibleReasonDetails?.({ allowedDevices }) ?? {});
    } catch {
      /* details are a nicety */
    }
    throw unsupported(`This browser cannot run 8th Wall AR (${reasons.join(', ')}${details && details !== '{}' ? ` ${details}` : ''}).`);
  }

  XR8.XrController.configure({ imageTargetData: [targetData], disableWorldTracking: false });

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
  container.prepend(canvas);

  // Shown before the first camera frame arrives, so the renderer always has a sane projection.
  const fallbackCam = new THREE.PerspectiveCamera(60, 1, 0.01, 1000);
  const state = {
    projection: new THREE.Matrix4().copy(fallbackCam.projectionMatrix),
    camera: new THREE.Matrix4().makeTranslation(0, CAMERA_HEIGHT, 0),
    target: { visible: false, everSeen: false, matrix: new THREE.Matrix4(), lastSeenAt: 0, stable: false },
    up: new THREE.Vector3(0, 1, 0), // SLAM world is gravity aligned
    metric: true, // SLAM origin at CAMERA_HEIGHT: units about metres (see the top of this file)
    groundY: 0,
    targetName: null,
    metresPerUnit: null,
  };
  const settle = widthSettler();
  // Holds the pose back (target.stable false) until it is plausible in SLAM
  // world and has settled; see poseGate in tracker.js.
  const gate = poseGate();
  let rawWidth = null; // the card's width as 8th Wall reported it, before groundCard
  let live = false; // camera feed is up
  let running = false;
  let watchdog = 0;
  let frames = 0;
  let slam = null;
  let targetWidth = null; // world units across the whole target image
  let motion = null;
  d.phase = 'ready';

  // ---- FINDER: MindAR on 8th Wall's own camera picture ----------------------
  // 8th Wall only knows the middle 56 % of the card (its image targets are 3:4
  // crops) and, in headless tests, missed the card beyond about 1 m, near the
  // top of a portrait frame, or at a grazing 25-35 deg, where MindAR still found
  // it. So while 8th Wall has not found the card, MindAR looks at a copy of the
  // camera picture this engine draws and its pose goes into SLAM world with
  // finderPose. 8th Wall's own detection always wins; the finder stops once 8th
  // Wall has the card, after the card was followed for FINDER_HOLD_MS, or after
  // FINDER_MAX_MS of looking. ?finder=0 turns it off.
  const FINDER_DELAY_MS = 1500; // 8th Wall usually finds a well-framed card in 0-0.5 s
  const FINDER_MAX_MS = 45000;
  const FINDER_HOLD_MS = 4000;
  const FINDER_EVERY = 2; // copy every 2nd camera frame
  const finder = {
    on: new URLSearchParams(location.search).get('finder') !== '0',
    status: 'idle', // idle | loading | looking | done | failed: ...
    tracker: null,
    canvas: null,
    ctx: null,
    liveAt: 0,
    seenSince: 0,
    found: 0,
    how: null,
    visible: false,
    session: 0,
  };
  let nativeVisible = false;
  let grounded = 0; // 8th Wall detections moved onto the SLAM ground (groundCard)
  const camAtCapture = new THREE.Matrix4();

  // After each new pose: may content be placed on it? Without SLAM there is
  // no world to check it against, so a found card is placeable.
  const judge = (raw, corrected) => {
    const e = state.target.matrix.elements;
    if (!tracker.worldTracking) {
      state.target.stable = true;
      return;
    }
    _p.setFromMatrixPosition(state.camera);
    const g = gate.update({ now: performance.now(), width: targetWidth, rawWidth: raw, corrected, x: e[12], y: e[13], z: e[14], groundY: state.groundY, camY: _p.y });
    state.target.stable = g.stable;
    if (!g.stable) return;
    // Metres per unit only from placeable poses. Revised when the steady width
    // moves by over 10 %: SLAM can settle its ground a few seconds after the
    // first detection (seen headless: the card read 1.64 units for 3 s, then
    // 0.74 for good).
    const steady = settle(targetWidth);
    const k = steady && slamMetresPerUnit(steady);
    if (k && (state.metresPerUnit == null || Math.abs(k / state.metresPerUnit - 1) > 0.1)) state.metresPerUnit = k;
  };

  const setVisible = () => {
    const v = nativeVisible || finder.visible;
    if (!v) {
      state.target.stable = false;
      gate.reset();
    }
    if (v === state.target.visible) return;
    state.target.visible = v;
    if (v) state.target.everSeen = true;
    report(v ? 'tracking' : 'lost');
  };

  function stopFinder(why) {
    finder.session++;
    if (finder.status === 'looking' || finder.status === 'loading') finder.status = why;
    finder.tracker?.dispose();
    finder.tracker = null;
    if (finder.visible) {
      finder.visible = false;
      setVisible();
    }
  }

  async function startFinder() {
    const my = ++finder.session;
    finder.status = 'loading';
    try {
      const { createMindarTracker, MINDAR_TUNING } = await import('./mindar.js');
      if (my !== finder.session) return;
      // The canvas shows the camera cropped to cover the screen; its projection
      // (state.projection) gives the focal length exactly.
      const w = Math.min(canvas.width, MINDAR_TUNING.shortSide);
      const h = Math.max(1, Math.round((w * canvas.height) / canvas.width));
      finder.canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      finder.ctx = finder.canvas.getContext('2d', { willReadFrequently: false });
      const sy = state.projection.elements[5];
      const t = await createMindarTracker({
        container: document.createElement('div'),
        source: finder.canvas,
        motion: false,
        focalFor: (fw, fh) => (sy * fh) / 2,
        onStatus: ({ state: st, message }) => {
          if (st === 'error' && my === finder.session) {
            finder.status = `failed: ${message || 'error'}`;
            stopFinder(finder.status);
          }
        },
      });
      if (my !== finder.session) return t.dispose();
      finder.tracker = t;
      await t.start();
      if (my === finder.session) finder.status = 'looking';
    } catch (err) {
      if (my !== finder.session) return;
      console.warn('[8th Wall] finder', err);
      finder.status = `failed: ${err?.message || err}`;
      finder.tracker?.dispose();
      finder.tracker = null;
    }
  }

  // After 8th Wall has drawn the camera (GlTextureRenderer runs before this module).
  function finderRender() {
    if (!finder.on || !live || !tracker.worldTracking) return;
    const now = performance.now();
    if (finder.status === 'idle') {
      if (nativeVisible || state.target.everSeen) return;
      if (now - finder.liveAt < FINDER_DELAY_MS) return;
      startFinder();
      return;
    }
    if (finder.status !== 'looking' || !finder.tracker) return;
    if (nativeVisible) return stopFinder('done');
    if (now - finder.liveAt > FINDER_MAX_MS && !finder.visible) return stopFinder('done');
    if (finder.seenSince && now - finder.seenSince > FINDER_HOLD_MS) return stopFinder('done');
    if (frames % FINDER_EVERY === 0) {
      try {
        finder.ctx.drawImage(canvas, 0, 0, finder.canvas.width, finder.canvas.height);
        camAtCapture.copy(state.camera);
      } catch (err) {
        finder.status = `failed: ${err?.message || err}`;
        return stopFinder(finder.status);
      }
    }
    const f = finder.tracker.frame();
    if (f.target.visible) {
      if (!finder.visible) {
        finder.found += 1;
        finder.seenSince = now;
      }
      const fallback = PRINT_W / (state.metresPerUnit || 1);
      finder.how = finderPose(camAtCapture, f.target.matrix, state.groundY, fallback, state.target.matrix);
      targetWidth = _s.setFromMatrixScale(state.target.matrix).x;
      state.target.lastSeenAt = now;
      state.targetName = targetData.name;
      finder.visible = true;
      judge(targetWidth, finder.how === 'ground');
    } else {
      finder.visible = false;
    }
    setVisible();
  }

  const failHere = (reason, message) => {
    d.phase = 'failed';
    d.error = reason;
    clearTimeout(watchdog);
    if (onFail) onFail(reason);
    else report('error', message);
  };

  const onImage = (found) => ({ detail }) => {
    if (detail.name !== targetData.name) return;
    if (found) d.found += 1;
    else d.updated += 1;
    targetMatrixFromDetail(detail, state.target.matrix);
    rawWidth = _s.setFromMatrixScale(state.target.matrix).x;
    const corrected = tracker.worldTracking && groundCard(state.camera, state.target.matrix, state.groundY);
    if (corrected) grounded += 1;
    targetWidth = _s.setFromMatrixScale(state.target.matrix).x;
    state.target.lastSeenAt = performance.now();
    state.targetName = detail.name;
    nativeVisible = true;
    judge(rawWidth, corrected);
    setVisible();
  };

  const onLost = ({ detail }) => {
    if (detail.name !== targetData.name) return;
    d.lost += 1;
    nativeVisible = false;
    setVisible();
  };

  const applyOrigin = () => {
    try {
      XR8.XrController.updateCameraProjectionMatrix(slamOrigin());
    } catch (err) {
      console.warn('[8th Wall] origin', err);
    }
  };

  const poseModule = {
    name: 'joochiat-pose',
    onStart: applyOrigin, // the engine's own three.js module sets its origin here too
    onUpdate: ({ processCpuResult }) => {
      const reality = processCpuResult.reality;
      if (!reality?.intrinsics) return;
      frames += 1;
      state.projection.fromArray(reality.intrinsics);
      const { position: p, rotation: r } = reality;
      state.camera.compose(_p.set(p.x, p.y, p.z), _q.set(r.x, r.y, r.z, r.w), ONE);
      slam = reality.trackingStatus ? `${reality.trackingStatus}${reality.trackingReason && reality.trackingReason !== 'UNSPECIFIED' ? ` ${reality.trackingReason}` : ''}` : null;
    },
    onRender: finderRender,
    onVideoSizeChange: ({ videoWidth, videoHeight }) => {
      if (videoWidth && videoHeight) d.feed = `${videoWidth}x${videoHeight}`;
    },
    onCameraStatusChange: ({ status, reason, video }) => {
      if (status === 'requesting') {
        d.camera = 'requesting';
        report('needs-permission', 'Allow camera access to start AR');
      } else if (status === 'hasVideo') {
        live = true;
        finder.liveAt = performance.now();
        clearTimeout(watchdog);
        d.camera = 'live';
        d.phase = 'live';
        if (video?.videoWidth) d.feed = `${video.videoWidth}x${video.videoHeight}`;
        report(state.target.visible ? 'tracking' : 'searching');
      } else if (status === 'failed') {
        console.warn('[8th Wall] camera failed:', reason);
        d.camera = `failed: ${reason || 'unknown'}`;
        if (CAMERA_FAILED[reason]) {
          d.phase = 'failed';
          d.error = reason;
          clearTimeout(watchdog);
          report('error', CAMERA_FAILED[reason]);
        } else failHere(`camera failed: ${reason || 'unknown'}`, 'The camera could not start.');
      }
    },
    onException: (err) => {
      console.error('[8th Wall]', err);
      const message = err?.message || err?.err || (typeof err === 'string' ? err : JSON.stringify(err));
      if (live) {
        d.error = message;
        report('error', 'AR stopped working. Close the lens and open it again.');
      } else failHere(`exception: ${message}`, 'AR could not start on this device.');
    },
    listeners: [
      { event: 'reality.imagefound', process: onImage(true) },
      { event: 'reality.imageupdated', process: onImage(false) },
      { event: 'reality.imagelost', process: onLost },
    ],
  };

  const modules = [
    XR8.GlTextureRenderer.pipelineModule(), // draws the camera feed, cropped to cover the canvas
    XR8.XrController.pipelineModule(), // SLAM + image targets
    poseModule,
  ];
  XR8.addCameraPipelineModules(modules);

  const tracker = {
    engine: '8thwall',
    worldTracking: true,

    async start() {
      // First, while a tap may still count as a user gesture (the Lens should
      // already have asked in its own tap; this then reuses that answer).
      const ask = requestMotionAccess();
      if (running) return;
      running = true;
      d.phase = 'starting';
      report('loading', 'Starting the camera');
      motion = await withTimeout(ask, MOTION_WAIT_MS, 'no motion answer').catch(() => false);
      d.motion = motion ? 'granted' : 'denied';
      if (!running) return; // stopped while waiting for the permission answer
      // Without motion sensors SLAM cannot run; the facade still tracks while it is in view.
      if (tracker.worldTracking !== motion) {
        tracker.worldTracking = motion;
        state.up = motion ? new THREE.Vector3(0, 1, 0) : null;
        state.metric = motion;
        state.groundY = motion ? 0 : null;
        XR8.XrController.configure({ disableWorldTracking: !motion });
      }
      applyOrigin();
      clearTimeout(watchdog);
      watchdog = setTimeout(() => {
        if (running && d.camera === 'idle') failHere('no camera status after XR8.run', 'The camera could not start.');
      }, CAMERA_STATUS_WAIT_MS);
      try {
        XR8.run({
          canvas,
          allowedDevices,
          cameraConfig: { direction: XR8.XrConfig.camera().BACK },
        });
      } catch (err) {
        failHere(`XR8.run threw: ${err?.message || err}`, 'AR could not start on this device.');
      }
    },

    stop() {
      clearTimeout(watchdog);
      if (!running) return;
      running = false;
      live = false;
      stopFinder('idle');
      finder.status = 'idle';
      nativeVisible = false;
      state.target.visible = false;
      state.target.stable = false;
      gate.reset();
      d.phase = 'stopped';
      d.camera = 'idle';
      XR8.stop();
    },

    dispose() {
      tracker.stop();
      XR8.removeCameraPipelineModules(modules.map((m) => m.name));
      canvas.remove();
    },

    resize(width, height) {
      // The engine notices the new canvas size on its next frame and refits its intrinsics.
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      if (!live) {
        fallbackCam.aspect = width / Math.max(1, height);
        fallbackCam.updateProjectionMatrix();
        state.projection.copy(fallbackCam.projectionMatrix);
      }
    },

    frame: () => state,

    get debug() {
      _p.setFromMatrixPosition(state.camera);
      return dbg.snapshot({
        worldTracking: tracker.worldTracking,
        slam,
        frames,
        canvas: `${canvas.width}x${canvas.height}`,
        camY: live ? _p.y : null,
        visible: state.target.visible,
        everSeen: state.target.everSeen,
        target: state.targetName,
        targetWidth, // world units (m when metric) across the target image
        rawWidth: rawWidth !== targetWidth ? rawWidth : null, // as 8th Wall reported it, when groundCard changed it
        stable: state.target.stable, // the pose may be placed on (poseGate)
        pose: state.target.visible && tracker.worldTracking ? gate.state.why : null, // ok | depth unknown | below floor | scale | settling
        scaleEstimate: state.target.visible && tracker.worldTracking ? gate.state.scale : null, // metres per unit this pose implies
        metresPerUnit: state.metresPerUnit,
        grounded: grounded || null,
        finder: finder.on ? finder.status : 'off',
        finderFound: finder.found || null,
        finderScale: finder.how,
        finderInput: finder.tracker?.debug?.input ?? null,
      });
    },
  };

  const box = container.getBoundingClientRect();
  tracker.resize(box.width || window.innerWidth, box.height || window.innerHeight);
  report('needs-permission', 'Tap to start the camera');
  return tracker;
}
