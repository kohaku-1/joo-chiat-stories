// MindAR image tracking behind the Tracker interface (see tracker.js).
// The tracker world is the camera's own frame: the camera stays at the origin
// looking down -z and the target pose moves. No world tracking: once the
// target is lost, its pose is stale.
import * as THREE from 'three';
import { TARGET } from '../world/units.js';
import { coverProjection, emptyState, phoneFocal } from './tracker.js';
import { requestMotionPermission, watchUp } from './orientation.js';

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

function cameraError(err) {
  if (err?.name === 'NotAllowedError') return 'Camera access is blocked. Allow the camera for this site in your browser settings, then try again.';
  if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') return 'No rear camera was found on this device.';
  if (!navigator.mediaDevices?.getUserMedia) return 'This browser cannot open the camera. Try Safari on iPhone or Chrome on Android.';
  return 'The camera could not start. Close other apps using it and try again.';
}

// source: an element to track instead of opening the camera (the simulator's
// canvas). Without it, a <video> is created as the container's first child.
export async function createMindarTracker({ container, onStatus = () => {}, source = null }) {
  let lastState = '';
  const status = (state, message) => {
    if (state === lastState && !message) return;
    lastState = state;
    onStatus({ state, message, engine: 'mindar' });
  };
  status('loading');

  let Controller, buffer;
  try {
    [{ Controller }, buffer] = await Promise.all([
      import('../vendor/mindar/mindar-image.prod.js'),
      fetch(TARGET.mind).then((r) => {
        if (!r.ok) throw new Error(`${TARGET.mind}: HTTP ${r.status}`);
        return r.arrayBuffer();
      }),
    ]);
  } catch (err) {
    status('error', 'The tracking data could not load. Check the connection and reload.');
    throw err;
  }

  const ownFeed = !source;
  const feed = source || document.createElement('video');
  if (ownFeed) {
    feed.muted = true;
    feed.playsInline = true;
    feed.setAttribute('playsinline', '');
    feed.setAttribute('aria-hidden', 'true');
    feed.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block';
    container.prepend(feed);
  }

  const state = emptyState();
  let controller = null;
  let marker = TARGET.pixels;
  let dims = [0, 0];
  let view = [container.clientWidth || 1, container.clientHeight || 1];
  let running = false;
  let stream = null;
  let orientation = null;

  const frameSize = () => (ownFeed ? [feed.videoWidth, feed.videoHeight] : [feed.width, feed.height]);

  function release() {
    if (!controller) return;
    controller.dispose();
    controller.worker?.terminate();
    controller = null;
  }

  // (Re)build the controller for the current frame size. Phones swap the
  // video's width and height when rotated; MindAR's own rotated-input path
  // would also need a rotated projection, so a rebuild is simpler and exact.
  function build() {
    release();
    const [w, h] = frameSize();
    dims = [w, h];
    // MindAR draws the element at its width/height attributes.
    if (ownFeed) {
      feed.width = w;
      feed.height = h;
    }
    const c = new Controller({
      inputWidth: w,
      inputHeight: h,
      maxTrack: 1,
      onUpdate: (d) => {
        if (c !== controller || d.type !== 'updateMatrix') return;
        const t = state.target;
        if (d.worldMatrix) {
          mindarToTarget(d.worldMatrix, marker[0], marker[1], t.matrix);
          t.visible = true;
          t.everSeen = true;
          t.lastSeenAt = performance.now();
          status('tracking');
        } else {
          t.visible = false;
          status('lost');
        }
      },
    });
    // Must be set before the targets are added: the tracker and the matching
    // worker copy it then.
    const f = phoneFocal(w, h);
    c.projectionTransform = [
      [f, 0, w / 2],
      [0, f, h / 2],
      [0, 0, 1],
    ];
    marker = c.addImageTargetsFromBuffer(buffer).dimensions[0];
    c.dummyRun(feed);
    controller = c;
    state.target.visible = false;
    c.processVideo(feed);
  }

  status('needs-permission');

  async function openCamera() {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    feed.srcObject = stream;
    await feed.play();
    if (!feed.videoWidth) await new Promise((r) => feed.addEventListener('loadedmetadata', r, { once: true }));
  }

  return {
    engine: 'mindar',
    worldTracking: false,

    async start() {
      if (running) return;
      const motion = requestMotionPermission(); // first, while still inside the tap
      status('loading');
      if (ownFeed) {
        try {
          await openCamera();
        } catch (err) {
          status('error', cameraError(err));
          throw err;
        }
      }
      if (await motion) orientation = watchUp();
      build();
      running = true;
      status(state.target.visible ? 'tracking' : 'searching', '');
    },

    stop() {
      running = false;
      release();
      orientation?.stop();
      orientation = null;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
      state.target.visible = false;
    },

    dispose() {
      this.stop();
      if (ownFeed) feed.remove();
    },

    resize(width, height) {
      view = [Math.max(1, width), Math.max(1, height)];
    },

    frame() {
      if (running) {
        const [w, h] = frameSize();
        if (w && h && (w !== dims[0] || h !== dims[1])) build();
      }
      if (dims[0]) coverProjection(state.projection, phoneFocal(dims[0], dims[1]), dims[0], dims[1], view[0], view[1]);
      state.up = orientation?.up ?? null;
      return state;
    },
  };
}
