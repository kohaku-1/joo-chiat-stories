// 8th Wall engine (self-hosted binary) behind the shared Tracker interface.
// SLAM keeps content world-locked after the facade leaves the frame, which
// is what lets people walk around the houses. See brief-ar.md for the contract.
//
// The engine draws the camera feed on its own canvas (GlTextureRenderer);
// a small pipeline module copies the camera pose, the projection and the
// image target pose into the state that frame() returns. Nothing is rendered
// with XR8.Threejs: the renderer owns its overlay canvas.
import * as THREE from 'three';

const XR_SRC = '/external/xr/xr.js'; // copied there by scripts/copy-xr.mjs
const TARGET_JSON = '/image-targets/koon-seng-facade.json';
const LOAD_TIMEOUT_MS = 60000; // xr.js + xr-slam.js are ~6.5 MB on a phone connection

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

const looksLikePhoneOrTablet = () =>
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1); // iPadOS

const unsupported = (message) => Object.assign(new Error(message), { code: 'unsupported' });

let xrPromise = null;
function loadXR8() {
  if (window.XR8) return Promise.resolve(window.XR8);
  xrPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const fail = (message) => {
      clearTimeout(timer);
      script.remove();
      xrPromise = null;
      reject(new Error(message));
    };
    const timer = setTimeout(() => fail('The 8th Wall engine took too long to load.'), LOAD_TIMEOUT_MS);
    // xrloaded fires once xr.js has initialised and the preloaded slam chunk is in.
    window.addEventListener('xrloaded', () => {
      clearTimeout(timer);
      resolve(window.XR8);
    }, { once: true });
    script.src = XR_SRC;
    script.async = true;
    script.setAttribute('data-preload-chunks', 'slam');
    script.onerror = () => fail('Could not download the 8th Wall engine.');
    document.head.append(script);
  });
  return xrPromise;
}

// iOS only grants motion sensors from a user gesture, so start() calls this
// before it awaits anything. Elsewhere there is nothing to ask for.
function requestMotion() {
  const asks = [globalThis.DeviceMotionEvent, globalThis.DeviceOrientationEvent]
    .filter((E) => typeof E?.requestPermission === 'function')
    .map((E) => E.requestPermission().catch(() => 'denied'));
  return Promise.all(asks).then((answers) => answers.every((a) => a === 'granted'));
}

const CAMERA_FAILED = {
  DENY_CAMERA: 'Camera access is blocked. Allow it in your browser settings, then try again.',
  NO_CAMERA: 'No camera was found on this device.',
};

export async function create8thWallTracker({ container, onStatus = () => {} }) {
  const report = (state, message) => onStatus({ state, message, engine: '8thwall' });

  if (!looksLikePhoneOrTablet()) throw unsupported('8th Wall world tracking needs a phone or tablet.');
  report('loading', 'Loading AR');

  const [XR8, targetData] = await Promise.all([
    loadXR8(),
    fetch(TARGET_JSON).then((r) => {
      if (!r.ok) throw new Error(`Image target missing (${r.status})`);
      return r.json();
    }),
  ]);

  const allowedDevices = XR8.XrConfig.device().MOBILE;
  if (!XR8.XrDevice.isDeviceBrowserCompatible({ allowedDevices })) {
    // The engine returns enum numbers; turn them into names for the console.
    const names = Object.fromEntries(Object.entries(XR8.XrDevice.IncompatibilityReasons).map(([k, v]) => [v, k]));
    const reasons = XR8.XrDevice.incompatibleReasons({ allowedDevices }).map((r) => names[r] ?? r);
    throw unsupported(`This browser cannot run 8th Wall AR (${reasons.join(', ')}).`);
  }

  XR8.XrController.configure({ imageTargetData: [targetData], disableWorldTracking: false });

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;';
  container.prepend(canvas);

  // Shown before the first camera frame arrives, so the renderer always has a sane projection.
  const fallbackCam = new THREE.PerspectiveCamera(60, 1, 0.01, 1000);
  const state = {
    projection: new THREE.Matrix4().copy(fallbackCam.projectionMatrix),
    camera: new THREE.Matrix4(),
    target: { visible: false, everSeen: false, matrix: new THREE.Matrix4(), lastSeenAt: 0 },
    up: new THREE.Vector3(0, 1, 0), // SLAM world is gravity aligned
  };
  let live = false; // camera feed is up
  let running = false;

  const onImage = ({ detail }) => {
    if (detail.name !== targetData.name) return;
    targetMatrixFromDetail(detail, state.target.matrix);
    state.target.lastSeenAt = performance.now();
    if (!state.target.visible) report('tracking');
    state.target.visible = true;
    state.target.everSeen = true;
  };

  const onLost = ({ detail }) => {
    if (detail.name !== targetData.name || !state.target.visible) return;
    state.target.visible = false;
    report('lost');
  };

  const poseModule = {
    name: 'joochiat-pose',
    onUpdate: ({ processCpuResult }) => {
      const reality = processCpuResult.reality;
      if (!reality?.intrinsics) return;
      state.projection.fromArray(reality.intrinsics);
      const { position: p, rotation: r } = reality;
      state.camera.compose(_p.set(p.x, p.y, p.z), _q.set(r.x, r.y, r.z, r.w), ONE);
    },
    onCameraStatusChange: ({ status, reason }) => {
      if (status === 'requesting') report('needs-permission', 'Allow camera access to start AR');
      else if (status === 'hasVideo') {
        live = true;
        if (!state.target.visible) report('searching');
      } else if (status === 'failed') {
        console.warn('[8th Wall] camera failed:', reason);
        report('error', CAMERA_FAILED[reason] ?? 'The camera could not start.');
      }
    },
    onException: (err) => {
      console.error('[8th Wall]', err);
      report('error', live ? 'AR stopped working. Close the lens and open it again.' : 'AR could not start on this device.');
    },
    listeners: [
      { event: 'reality.imagefound', process: onImage },
      { event: 'reality.imageupdated', process: onImage },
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
      const motion = requestMotion(); // first, while the tap still counts as a user gesture
      if (running) return;
      running = true;
      report('loading', 'Starting the camera');
      if (!(await motion)) {
        // Without motion sensors SLAM cannot run; the facade still tracks while it is in view.
        tracker.worldTracking = false;
        state.up = null;
        XR8.XrController.configure({ disableWorldTracking: true });
      }
      if (!running) return; // stopped while waiting for the permission answer
      XR8.run({
        canvas,
        allowedDevices,
        cameraConfig: { direction: XR8.XrConfig.camera().BACK },
      });
    },

    stop() {
      if (!running) return;
      running = false;
      live = false;
      state.target.visible = false;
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
  };

  const box = container.getBoundingClientRect();
  tracker.resize(box.width || window.innerWidth, box.height || window.innerHeight);
  report('needs-permission', 'Tap to start the camera');
  return tracker;
}
