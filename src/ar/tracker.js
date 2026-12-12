// One Tracker interface over three engines: 8th Wall (SLAM + image target),
// MindAR (image target only) and a desktop simulator. See createTracker.
//
// Units: target.matrix maps target-local space, where 1 unit = the width of
// the target image (origin at the image centre, +x right, +y image-up, +z out
// of the image), into tracker world. A renderer that models the facade in
// metres converts with: target units = metres / TARGET.width.
//
// frame() -> {
//   projection, camera,                 Matrix4s for the overlay camera
//   target: { visible, everSeen, matrix, lastSeenAt },
//   up,                                 gravity up in tracker world, or null
//   metric,     true when tracker-world units are about metres (8th Wall SLAM)
//   groundY,    world y of the floor when known (8th Wall SLAM: 0), else null
//   targetName, which image target is (or was last) in view, or null
//   metresPerUnit, measured metres per world unit, or null until known. 8th
//               Wall: from the target's known printed/real width once its size
//               in SLAM units is steady (SLAM's 'responsive' scale makes units
//               metres only if the phone started 1.45 m above the surface SLAM
//               took as the ground; over a card on a table that surface is the
//               table, and units come out about 0.3-0.5 m). It can be revised
//               once or twice in the first seconds while SLAM settles. MindAR: null.
// }
// tracker.debug -> a small plain object for the ?debug readout (see makeDebug).
import * as THREE from 'three';

export const NEAR = 0.01; // tracker units (target widths)
export const FAR = 100;

// Phone main cameras see about 63 deg across the long side of the frame
// (iPhone 26 mm equivalent: ~67 deg; typical Android: 60-65 deg). MindAR
// assumes 45 deg over the frame height, which is right for a landscape webcam
// but makes a portrait phone feed look telephoto and puts the target too far
// away, so 3D content rising off the card gets the wrong perspective.
const LONG_SIDE_FOV = 63 * (Math.PI / 180);

// Focal length in frame pixels (square pixels, principal point at the centre).
export function phoneFocal(frameW, frameH) {
  return Math.max(frameW, frameH) / 2 / Math.tan(LONG_SIDE_FOV / 2);
}

// Projection for an overlay canvas of viewW x viewH CSS pixels laid over a
// camera frame of frameW x frameH shown with object-fit: cover (scaled to fill
// and centred, so the principal point stays in the middle).
export function coverProjection(out, f, frameW, frameH, viewW, viewH, near = NEAR, far = FAR) {
  const s = Math.max(viewW / frameW, viewH / frameH);
  const e = out.elements;
  e.fill(0);
  e[0] = (2 * f * s) / viewW;
  e[5] = (2 * f * s) / viewH;
  e[10] = -(far + near) / (far - near);
  e[11] = -1;
  e[14] = (-2 * far * near) / (far - near);
  return out;
}

export function emptyState() {
  return {
    projection: new THREE.Matrix4(),
    camera: new THREE.Matrix4(),
    target: { visible: false, everSeen: false, matrix: new THREE.Matrix4(), lastSeenAt: 0 },
    up: null,
    metric: false,
    groundY: null,
    targetName: null,
    metresPerUnit: null,
  };
}

// ?debug=1 (or ?debug) in the real query string, before the hash.
export function debugEnabled() {
  return typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');
}

// Live diagnostics behind tracker.debug. Engines write the fields; snapshot()
// returns a fresh plain object (numbers rounded, nulls dropped) for the readout.
export function makeDebug(engine) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const d = {
    engine,
    phase: 'loading', // loading | ready | starting | live | stopped | failed
    loadMs: null, // engine + target data download/initialise time
    camera: 'idle', // idle | requesting | live | failed: <reason>
    feed: null, // 'WxH' camera frames
    error: null, // last error message
    found: 0,
    updated: 0,
    lost: 0,
  };
  return {
    d,
    since: () => Math.round((typeof performance !== 'undefined' ? performance.now() : 0) - t0),
    snapshot(extra = {}) {
      const out = { ms: this.since() };
      for (const [k, v] of Object.entries({ ...d, ...extra })) {
        if (v == null || v === '') continue;
        out[k] = typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(3) : v;
      }
      return out;
    },
  };
}

// iOS Safari only grants motion sensors (gyroscope, needed for 8th Wall SLAM
// and for looking around without SLAM) from inside a tap, and asks once.
// Call this synchronously in the tap handler that starts the Lens, before any
// await. Later calls (tracker.start()) reuse the same answer, so a tracker that
// finishes loading long after the tap still gets the permission. Resolves true
// when motion events can flow (always true off iOS).
let motionAsk = null;
export function requestMotionAccess() {
  if (motionAsk) return motionAsk;
  const asks = [globalThis.DeviceMotionEvent, globalThis.DeviceOrientationEvent]
    .filter((E) => typeof E?.requestPermission === 'function')
    .map((E) => {
      try {
        return E.requestPermission().then((a) => a === 'granted', () => false);
      } catch {
        return Promise.resolve(false);
      }
    });
  // A "no" can be wrong: outside a tap iOS rejects without asking, even when
  // the person already said yes to an earlier call made elsewhere in the page
  // (the Lens asks on its own when this module was not loaded at the tap).
  // Motion events arriving settle it.
  motionAsk = Promise.all(asks).then((answers) => answers.every(Boolean) || motionFlows());
  // Outside a tap iOS rejects without asking; let a later tap ask again.
  motionAsk.then((ok) => {
    if (!ok) motionAsk = null;
  });
  return motionAsk;
}

// Resolves true if a devicemotion event with real readings arrives within ms.
export function motionFlows(ms = 1200, target = globalThis.window) {
  if (!target?.addEventListener) return Promise.resolve(false);
  return new Promise((resolve) => {
    const done = (ok) => {
      clearTimeout(timer);
      target.removeEventListener('devicemotion', on);
      resolve(ok);
    };
    const on = (e) => {
      const g = e?.accelerationIncludingGravity;
      if (e?.rotationRate?.alpha != null || g?.x != null) done(true);
    };
    const timer = setTimeout(() => done(false), ms);
    target.addEventListener('devicemotion', on);
  });
}

export function looksMobile() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  // iPadOS reports a Mac user agent; touch points give it away.
  return /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

// Data saver on, or a 2G/3G link (Android Chrome reports it; iOS does not):
// the 6.5 MB 8th Wall engine would not arrive in time, go straight to MindAR.
export function slowLink(connection = typeof navigator !== 'undefined' ? navigator.connection : null) {
  if (!connection) return false;
  return Boolean(connection.saveData) || /(^|-)2g$|^3g$/.test(connection.effectiveType || '');
}

// How long 'auto' waits for 8th Wall (xr.js + xr-slam.js: 6.5 MB, 2.2 MB
// gzip / 1.6 MB brotli on the wire, plus WASM start-up) before it starts
// MindAR instead (its chunk ~0.28 MB gzip + the .mind file ~0.23 MB gzip).
// 12 s covers ordinary 4G (2.2 MB in 2-5 s) with room to spare; on a weak
// link MindAR then still gets the camera tracking a few seconds later.
export const EIGHTHWALL_BUDGET_MS = 12000;

// Resolves with the promise's value, or rejects with a 'timeout' error after ms.
export function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(message), { code: 'timeout' })), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// 'auto' on a phone: a Tracker that starts as 8th Wall and swaps itself for
// MindAR if 8th Wall fails to start (an engine exception before the camera is
// live, or no camera status at all). Camera denial is not a reason to swap:
// MindAR would be denied too. Everything else passes straight through.
function swappable(first, makeFallback, onStatus) {
  let current = first;
  let started = false;
  let swapping = null;
  let fallbackReason = null;
  const self = {
    get engine() {
      return current.engine;
    },
    get worldTracking() {
      return current.worldTracking;
    },
    get debug() {
      const d = current.debug || {};
      return fallbackReason ? { ...d, fallback: fallbackReason } : d;
    },
    async start() {
      started = true;
      if (swapping) await swapping;
      return current.start();
    },
    stop() {
      started = false;
      current.stop();
    },
    dispose() {
      started = false;
      current.dispose();
    },
    resize(w, h) {
      self.size = [w, h];
      current.resize(w, h);
    },
    frame: () => current.frame(),
    // Called by the 8th Wall tracker when it cannot run here after all.
    fail(reason) {
      if (swapping || current !== first) return;
      fallbackReason = reason;
      console.warn('[tracker] 8th Wall failed, switching to MindAR:', reason);
      first.dispose();
      swapping = makeFallback()
        .then((next) => {
          current = next;
          if (self.size) next.resize(...self.size);
          if (started) return next.start();
          return undefined;
        })
        .catch((err) => {
          console.error('[tracker] MindAR fallback failed', err);
          onStatus({ state: 'error', message: err?.message || 'AR could not start on this device.', engine: 'mindar' });
        });
    },
  };
  return self;
}

// Optional: start downloading the engine createTracker will try first (8th
// Wall on a phone, else MindAR), e.g. when the Lens intro opens, so the start
// tap finds it ready. Safe to call more than once; never throws.
export function prefetchTracker(engine = 'auto') {
  try {
    const choice = new URLSearchParams(location.search).get('ar') || engine;
    if (choice === '8thwall' || (choice === 'auto' && looksMobile() && !slowLink())) {
      import('./eighthwall.js').then((m) => m.preload8thWall(), () => {});
    } else if (choice === 'mindar' || choice === 'auto') {
      import('./mindar.js').then((m) => m.preloadMindar(), () => {});
    }
  } catch {
    /* a prefetch is only a head start */
  }
}

// engine: 'auto' | '8thwall' | 'mindar' | 'sim' | 'sim-mindar'; ?ar=... overrides it.
// 'auto' tries 8th Wall on phones and tablets (it has no desktop support) and
// uses MindAR instead when the link is slow, when 8th Wall has not loaded
// within EIGHTHWALL_BUDGET_MS, when it reports the device unsupported, or when
// it fails to start. createTracker always settles: it resolves with a tracker
// or rejects with an Error (after reporting state 'error' through onStatus).
// The renderer should not wait for it before showing content.
export async function createTracker({ container, engine = 'auto', onStatus = () => {} }) {
  const choice = new URLSearchParams(location.search).get('ar') || engine;
  const expose = (tracker) => {
    if (debugEnabled()) window.__lensTracker = tracker; // devtools/lens-debug reads it
    return tracker;
  };
  const mindar = async (why) => {
    const { createMindarTracker } = await import('./mindar.js');
    return createMindarTracker({ container, onStatus, why });
  };

  if (choice === 'sim' || choice === 'sim-mindar') {
    const { createSimTracker } = await import('./sim.js');
    return expose(await createSimTracker({ container, onStatus, detect: choice === 'sim-mindar' }));
  }

  if (choice === '8thwall') {
    try {
      const { create8thWallTracker } = await import('./eighthwall.js');
      return expose(await create8thWallTracker({ container, onStatus }));
    } catch (err) {
      onStatus({ state: 'error', message: err.message || '8th Wall could not start on this device.', engine: '8thwall' });
      throw err;
    }
  }

  if (choice === 'auto' && looksMobile()) {
    if (slowLink()) return expose(await mindar('slow link'));
    const abort = new AbortController();
    let wrapper = null;
    const creating = import('./eighthwall.js').then(({ create8thWallTracker }) =>
      create8thWallTracker({
        container,
        onStatus: (s) => !abort.signal.aborted && onStatus(s),
        signal: abort.signal,
        onFail: (reason) => wrapper?.fail(reason),
      }),
    );
    try {
      const first = await withTimeout(creating, EIGHTHWALL_BUDGET_MS, `8th Wall did not load within ${EIGHTHWALL_BUDGET_MS / 1000} s`);
      wrapper = swappable(first, () => mindar('8th Wall failed to start'), onStatus);
      return expose(wrapper);
    } catch (err) {
      // A late 8th Wall must not touch the page: it checks the signal after
      // each wait, and one that finished in the same moment is taken down.
      abort.abort();
      creating.then((late) => late.dispose(), () => {});
      console.warn('8th Wall unavailable, using MindAR:', err?.message || err);
      return expose(await mindar(err?.message || '8th Wall unavailable'));
    }
  }

  return expose(await mindar(choice === 'auto' ? 'desktop' : null));
}
