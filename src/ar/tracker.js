// One Tracker interface over three engines: 8th Wall (SLAM + image target),
// MindAR (image target only) and a desktop simulator. See createTracker.
//
// Units: target.matrix maps target-local space, where 1 unit = the width of
// the target image (origin at the image centre, +x right, +y image-up, +z out
// of the image), into tracker world. A renderer that models the facade in
// metres converts with: target units = metres / TARGET.width.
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
  };
}

function looksMobile() {
  const ua = navigator.userAgent;
  // iPadOS reports a Mac user agent; touch points give it away.
  return /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

// engine: 'auto' | '8thwall' | 'mindar' | 'sim' | 'sim-mindar'; ?ar=... overrides it.
// 'auto' tries 8th Wall on phones and tablets (it has no desktop support) and
// falls back to MindAR if it fails to load or reports the device unsupported.
export async function createTracker({ container, engine = 'auto', onStatus = () => {} }) {
  const choice = new URLSearchParams(location.search).get('ar') || engine;

  if (choice === 'sim' || choice === 'sim-mindar') {
    const { createSimTracker } = await import('./sim.js');
    return createSimTracker({ container, onStatus, detect: choice === 'sim-mindar' });
  }

  if (choice === '8thwall' || (choice === 'auto' && looksMobile())) {
    try {
      const { create8thWallTracker } = await import('./eighthwall.js');
      return await create8thWallTracker({ container, onStatus });
    } catch (err) {
      if (choice === '8thwall') {
        onStatus({ state: 'error', message: err.message || '8th Wall could not start on this device.', engine: '8thwall' });
        throw err;
      }
      console.warn('8th Wall unavailable, using MindAR', err);
    }
  }

  const { createMindarTracker } = await import('./mindar.js');
  return createMindarTracker({ container, onStatus });
}
