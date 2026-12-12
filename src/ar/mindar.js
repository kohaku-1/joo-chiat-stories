// MindAR image tracking behind the Tracker interface (see tracker.js).
// The tracker world is the camera's own frame: the camera stays at the origin
// looking down -z and the target pose moves. No world tracking: once the
// target is lost, its pose is stale.
import * as THREE from 'three';
import { TARGET } from '../world/units.js';
import { coverProjection, debugEnabled, emptyState, makeDebug, phoneFocal, requestMotionAccess, withTimeout } from './tracker.js';
import { watchUp } from './orientation.js';

// Image target names, in the order of the targets in TARGET.mind (the same
// name 8th Wall uses for the facade).
const TARGET_NAMES = ['koon-seng-facade'];
const LOAD_TIMEOUT_MS = 45000; // MindAR (1 MB, 0.28 MB gzip) + the .mind file (0.4 MB) on a slow link
const CAMERA_WAIT_MS = 60000; // getUserMedia while the person reads the prompt

// Tuning (see mindar.check.mjs for the detection-window maths and
// devtools/lens-debug/run-mindar.mjs for the measurements behind it).
export const MINDAR_TUNING = {
  // MindAR looks for the target in one square crop per frame, 2^round(log2(short/2))
  // pixels wide, stepping through 9 positions around the frame centre. A full
  // 720 x 1280 phone frame gets 256 px crops that only cover its central
  // 512 x 512 px (a card near the bottom of the screen was never found).
  // Scaled to a 512 px short side it keeps the 256 px crop, which now spans
  // the whole width and 56 % of the height. Measured in headless Chrome
  // (run-mindar.mjs, CPU 4x slower): 512 found the card at the top, bottom and
  // side edges and at 1.2 m (0.7-1.3 s); full frame missed the bottom edge;
  // 400 found 1.2 m only after 13 s. Nothing found 1.6 m or a 25 deg graze.
  shortSide: 512,
  warmupTolerance: 2, // tracked frames before the target counts as found (MindAR default 5)
  missTolerance: 8, // missed frames before it counts as lost (default 5)
  // One-Euro filter on the pose, per element, time in ms: cut-off (kHz) =
  // filterMinCF + filterBeta * speed. Defaults 0.001 / 1000. A little more
  // smoothing when still, same responsiveness when moving.
  filterMinCF: 0.0005,
  filterBeta: 1000,
};

// MindAR's worldMatrix (column-major) is a model-view matrix for the target
// measured in image pixels from its bottom-left corner (+y up, +z out of the
// image). Its own three.js wrapper multiplies by postMatrix = translate(w/2,
// h/2, 0) * scale(w). We do the same and also divide the camera space by w,
// so the result is rigid and the tracker world is measured in target widths.
export function mindarToTarget(m, w, h, out = new THREE.Matrix4()) {
  out.fromArray(m);
  const e = out.elements;
  e[12] = (m[0] * w * 0.5 + m[4] * h * 0.5 + m[12]) / w;
  e[13] = (m[1] * w * 0.5 + m[5] * h * 0.5 + m[13]) / w;
  e[14] = (m[2] * w * 0.5 + m[6] * h * 0.5 + m[14]) / w;
  return out;
}

// MindAR's CropDetector: square crop side for an input of w x h.
export function mindarCropSize(w, h) {
  return 2 ** Math.round(Math.log2(Math.min(w, h) / 2));
}

// The input MindAR processes for a camera frame of w x h: scaled down so the
// short side is at most `short` (never up), rounded to whole pixels.
export function processSize(w, h, short = MINDAR_TUNING.shortSide) {
  const k = Math.min(1, short / Math.min(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

// The part of a w x h input that MindAR's 9 detection crops cover, as
// { x0, x1, y0, y1 } in input pixels (CropDetector.detectMoving, clamped the
// same way).
export function detectionWindow(w, h) {
  const c = mindarCropSize(w, h);
  const xs = [];
  const ys = [];
  for (let i = 0; i < 3; i++) {
    let x = Math.floor(w / 2 - c + (i * c) / 2);
    let y = Math.floor(h / 2 - c + (i * c) / 2);
    if (x < 0) x = 0;
    if (y < 0) y = 0;
    if (x >= w - c) x = w - c - 1;
    if (y >= h - c) y = h - c - 1;
    xs.push(x);
    ys.push(y);
  }
  return { crop: c, x0: Math.max(0, Math.min(...xs)), x1: Math.min(w, Math.max(...xs) + c), y0: Math.max(0, Math.min(...ys)), y1: Math.min(h, Math.max(...ys) + c) };
}

// MindAR's code and the target file, fetched once per page (a failed load is
// forgotten, so the next try fetches again). preloadMindar() starts it early.
let loading = null;
function loadMindar() {
  loading ??= Promise.all([
    import('../vendor/mindar/mindar-image.prod.js'),
    // The same chunk's tfjs: i8 = tf.backend(), to free what MindAR leaves behind.
    import('../vendor/mindar/controller-mGt1s8dJ.js').then((m) => m.i8),
    fetch(TARGET.mind).then((r) => {
      if (!r.ok) throw new Error(`${TARGET.mind}: HTTP ${r.status}`);
      return r.arrayBuffer();
    }),
  ]).catch((err) => {
    loading = null;
    throw err;
  });
  return loading;
}
export function preloadMindar() {
  loadMindar().catch(() => {});
}

function cameraError(err) {
  if (err?.code === 'timeout') return 'The camera did not start. Close the lens and open it again.';
  if (err?.name === 'NotAllowedError') return 'Camera access is blocked. Allow the camera for this site in your browser settings, then try again.';
  if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') return 'No rear camera was found on this device.';
  if (!navigator.mediaDevices?.getUserMedia) return 'This browser cannot open the camera. Try Safari on iPhone or Chrome on Android.';
  return 'The camera could not start. Close other apps using it and try again.';
}

// source: an element to track instead of opening the camera (the simulator's
// canvas). Without it, a <video> is created as the container's first child.
// why: for the ?debug readout, why MindAR was chosen.
// focalFor(w, h): focal length in pixels for a w x h input, when the source's
// field of view is known (default: a phone's main camera, phoneFocal).
// motion: false to skip the motion sensors (a helper running inside another tracker).
export async function createMindarTracker({ container, onStatus = () => {}, source = null, why = null, focalFor = phoneFocal, motion = true }) {
  const tuning = { ...MINDAR_TUNING, ...(debugEnabled() && window.__mindarTuning) };
  const dbg = makeDebug('mindar');
  const d = dbg.d;
  let lastState = '';
  const status = (state, message) => {
    if (state === lastState && !message) return;
    lastState = state;
    onStatus({ state, message, engine: 'mindar' });
  };
  status('loading');

  let Controller, buffer, gpu;
  try {
    [{ Controller }, gpu, buffer] = await withTimeout(loadMindar(), LOAD_TIMEOUT_MS, 'MindAR took too long to load');
  } catch (err) {
    d.phase = 'failed';
    d.error = err?.message || String(err);
    status('error', 'The tracking data could not load. Check the connection and reload.');
    throw err;
  }
  d.loadMs = dbg.since();
  d.phase = 'ready';

  const ownFeed = !source;
  const feed = source || document.createElement('video');
  if (ownFeed) {
    feed.muted = true;
    feed.playsInline = true;
    feed.setAttribute('playsinline', '');
    feed.setAttribute('muted', '');
    feed.setAttribute('aria-hidden', 'true');
    feed.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block';
    container.prepend(feed);
  }

  const state = emptyState();
  let controller = null;
  let marker = TARGET.pixels;
  let dims = [0, 0]; // camera frame
  let input = [0, 0]; // what MindAR processes
  let view = [container.clientWidth || 1, container.clientHeight || 1];
  let running = false;
  let stream = null;
  let orientation = null;
  let processed = 0;
  let fps = 0;
  let fpsFrom = 0;
  let fpsCount = 0;

  const frameSize = () => (ownFeed ? [feed.videoWidth, feed.videoHeight] : [feed.width, feed.height]);

  function release() {
    const c = controller;
    if (!c) return;
    controller = null;
    c.dispose(); // stops the processVideo loop at its next turn
    // A loop waiting on the worker would wait forever once it is terminated
    // (and keep its input tensor). Answer for it, and make any later call in
    // that last frame answer at once, so it finishes and frees its input.
    c._workerMatch = async () => ({ targetIndex: -1, modelViewTransform: null });
    c._workerTrackUpdate = async () => null;
    c.workerMatchDone?.({ targetIndex: -1, modelViewTransform: null });
    c.workerTrackDone?.({ modelViewTransform: null });
    c.worker?.terminate();
    // MindAR's dispose leaves its GPU memory behind (the frame texture, the
    // tracker's prebuilt tensors, the detector's caches). That last frame
    // runs entirely in microtasks now, so free it all on the next task.
    setTimeout(() => freeGpu(c), 0);
  }
  const disposeTensor = (x) => x && typeof x.dispose === 'function' && !x.isDisposed && x.dispose();
  function freeGpu(c) {
    try {
      const handle = c.inputLoader?.tempPixelHandle;
      const backend = typeof gpu === 'function' ? gpu() : null;
      if (handle && backend?.disposeIntermediateTensorInfo) backend.disposeIntermediateTensorInfo(handle);
      const t = c.tracker;
      if (t) [t.featurePointsListT, t.imagePixelsListT, t.imagePropertiesListT].flat().forEach(disposeTensor);
      for (const cache of Object.values(c.cropDetector?.detector?.tensorCaches || {})) Object.values(cache || {}).forEach(disposeTensor);
    } catch (err) {
      console.warn('MindAR cleanup', err);
    }
  }

  // (Re)build the controller for the current frame size. Phones swap the
  // video's width and height when rotated; MindAR's own rotated-input path
  // would also need a rotated projection, so a rebuild is simpler and exact.
  function build() {
    release();
    const [w, h] = frameSize();
    dims = [w, h];
    // MindAR draws the element at its width/height attributes, so a video
    // with smaller attributes is scaled down as it is read (a canvas source
    // is read at its own size).
    const [iw, ih] = ownFeed ? processSize(w, h, tuning.shortSide) : [w, h];
    input = [iw, ih];
    if (ownFeed) {
      feed.width = iw;
      feed.height = ih;
    }
    d.feed = `${w}x${h}`;
    const c = new Controller({
      inputWidth: iw,
      inputHeight: ih,
      maxTrack: 1,
      warmupTolerance: tuning.warmupTolerance,
      missTolerance: tuning.missTolerance,
      filterMinCF: tuning.filterMinCF,
      filterBeta: tuning.filterBeta,
      onUpdate: (u) => {
        if (c !== controller) return;
        if (u.type === 'processDone') {
          processed += 1;
          fpsCount += 1;
          const now = performance.now();
          if (now - fpsFrom >= 1000) {
            fps = (fpsCount * 1000) / (now - fpsFrom || 1);
            fpsFrom = now;
            fpsCount = 0;
          }
          return;
        }
        if (u.type !== 'updateMatrix') return;
        const t = state.target;
        if (u.worldMatrix) {
          mindarToTarget(u.worldMatrix, marker[0], marker[1], t.matrix);
          if (!t.visible) d.found += 1;
          else d.updated += 1;
          t.visible = true;
          t.everSeen = true;
          t.lastSeenAt = performance.now();
          state.targetName = TARGET_NAMES[u.targetIndex] ?? `target ${u.targetIndex}`;
          status('tracking');
        } else {
          if (t.visible) d.lost += 1;
          t.visible = false;
          status('lost');
        }
      },
    });
    // Must be set before the targets are added: the tracker and the matching
    // worker copy it then.
    const f = focalFor(iw, ih);
    c.projectionTransform = [
      [f, 0, iw / 2],
      [0, f, ih / 2],
      [0, 0, 1],
    ];
    marker = c.addImageTargetsFromBuffer(buffer).dimensions[0];
    c.dummyRun(feed);
    controller = c;
    state.target.visible = false;
    fpsFrom = performance.now();
    fpsCount = 0;
    c.processVideo(feed);
  }

  status('needs-permission');

  // session: bumped by stop()/dispose(). start() waits on the camera prompt;
  // if the tracker was stopped meanwhile it lets go of what it opened and
  // starts nothing.
  let session = 0;
  let starting = null;
  let playOnTap = null;

  async function openCamera(my) {
    d.camera = 'requesting';
    const s = await withTimeout(
      navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      }),
      CAMERA_WAIT_MS,
      'camera timeout',
    );
    if (my !== session) {
      s.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = s;
    // Keep refocusing as the card comes closer (Android Chrome; ignored elsewhere).
    const track = s.getVideoTracks()[0];
    if (track?.getCapabilities?.().focusMode?.includes('continuous')) {
      track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    }
    feed.srcObject = s;
    try {
      await feed.play();
    } catch (err) {
      // Autoplay refused (rare for a muted inline video): try again on the next tap.
      d.error = `video.play: ${err?.name || err}`;
      playOnTap = () => feed.play().catch(() => {});
      window.addEventListener('pointerdown', playOnTap, { once: true, capture: true });
    }
    if (!feed.videoWidth) await withTimeout(new Promise((r) => feed.addEventListener('loadedmetadata', r, { once: true })), 10000, 'no video size').catch(() => {});
    d.camera = 'live';
  }

  async function begin(my) {
    const ask = motion ? requestMotionAccess() : Promise.resolve(false); // first, while still inside the tap
    d.phase = 'starting';
    status('loading');
    if (ownFeed) {
      try {
        await openCamera(my);
      } catch (err) {
        if (my !== session) return;
        d.phase = 'failed';
        d.camera = `failed: ${err?.name || err?.code || err}`;
        d.error = err?.message || String(err);
        status('error', cameraError(err));
        throw err;
      }
    }
    if (my !== session) return;
    // Detection does not need the motion sensors: start it now, and add the
    // gravity direction when (if) the answer comes. Someone who leaves the iOS
    // motion prompt open still gets the card found.
    d.motion = motion ? 'asking' : null;
    if (motion) {
      withTimeout(ask, 30000, 'no motion answer')
        .catch(() => false)
        .then((ok) => {
          if (my !== session) return;
          d.motion = ok ? 'granted' : 'denied';
          if (ok && !orientation) orientation = watchUp();
        });
    }
    try {
      build();
    } catch (err) {
      d.phase = 'failed';
      d.error = `MindAR: ${err?.message || err}`;
      status('error', 'AR could not start on this device.');
      throw err;
    }
    running = true;
    d.phase = 'live';
    status(state.target.visible ? 'tracking' : 'searching', '');
  }

  const tracker = {
    engine: 'mindar',
    worldTracking: false,

    start() {
      if (running) return Promise.resolve();
      if (!starting) {
        const my = session;
        starting = begin(my).finally(() => {
          if (my === session) starting = null;
        });
      }
      return starting;
    },

    stop() {
      session++;
      starting = null;
      running = false;
      release();
      orientation?.stop();
      orientation = null;
      if (playOnTap) window.removeEventListener('pointerdown', playOnTap, { capture: true });
      playOnTap = null;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      if (ownFeed) feed.srcObject = null;
      state.target.visible = false;
      d.phase = 'stopped';
      d.camera = 'idle';
    },

    dispose() {
      tracker.stop();
      if (ownFeed) feed.remove();
    },

    resize(width, height) {
      view = [Math.max(1, width), Math.max(1, height)];
    },

    frame() {
      if (running) {
        const [w, h] = frameSize();
        if (w && h && (w !== dims[0] || h !== dims[1])) {
          try {
            build();
          } catch (err) {
            // Never break the renderer's loop: stop tracking and say so.
            console.error('MindAR rebuild', err);
            running = false;
            d.phase = 'failed';
            d.error = `MindAR: ${err?.message || err}`;
            status('error', 'AR stopped working. Close the lens and open it again.');
          }
        }
      }
      if (dims[0]) coverProjection(state.projection, focalFor(dims[0], dims[1]), dims[0], dims[1], view[0], view[1]);
      state.up = orientation?.up ?? null;
      // No world to check the pose against: a found target is placeable.
      state.target.stable = state.target.visible;
      return state;
    },

    get debug() {
      return dbg.snapshot({
        why,
        input: input[0] ? `${input[0]}x${input[1]}` : null,
        crop: input[0] ? mindarCropSize(input[0], input[1]) : null,
        // MindAR rotates its input 90 deg when the element's size is the
        // input's swapped; this tracker rebuilds instead, so it should stay false.
        rotated: input[0] ? feed.width === input[1] && feed.height === input[0] && input[0] !== input[1] : null,
        fps: running ? fps : null,
        processed,
        visible: state.target.visible,
        everSeen: state.target.everSeen,
        target: state.targetName,
        tuning: `w${tuning.warmupTolerance} m${tuning.missTolerance} cf${tuning.filterMinCF} b${tuning.filterBeta} s${tuning.shortSide}`,
      });
    },
  };
  return tracker;
}
