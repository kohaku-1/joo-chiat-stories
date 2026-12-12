// Gravity "up" from the phone's orientation sensor, expressed in the rear
// camera's frame: x right on screen, y up on screen, z towards the viewer.
// That frame is MindAR's tracker world (its camera sits at the origin), so
// the renderer can tell a card lying on a table from one on a wall.
import * as THREE from 'three';

const DEG = Math.PI / 180;

// iOS Safari only sends orientation events after the user allows motion
// access, and only asks from inside a tap. Call this before any await in the
// tap handler. Resolves true when events can flow.
export function requestMotionPermission() {
  const DOE = globalThis.DeviceOrientationEvent;
  if (typeof DOE?.requestPermission !== 'function') return Promise.resolve(true);
  return DOE.requestPermission().then(
    (answer) => answer === 'granted',
    () => false,
  );
}

// beta, gamma: deviceorientation angles (deg). screenAngle: screen.orientation.angle (deg).
export function upFromOrientation(beta, gamma, screenAngle, out = new THREE.Vector3()) {
  const b = beta * DEG;
  const g = gamma * DEG;
  const o = screenAngle * DEG;
  // Device rotation is Rz(alpha) Rx(beta) Ry(gamma); world up seen from the
  // device is its third row, so the compass heading (alpha) drops out.
  const x = -Math.cos(b) * Math.sin(g);
  const y = Math.sin(b);
  const z = Math.cos(b) * Math.cos(g);
  // The camera picture turns with the screen, so turn by the screen angle.
  return out.set(x * Math.cos(o) - y * Math.sin(o), x * Math.sin(o) + y * Math.cos(o), z);
}

// Live, lightly smoothed up vector. handle.up stays null until the first
// sensor reading (desktops never send one).
export function watchUp() {
  const reading = new THREE.Vector3();
  const handle = { up: null, stop };
  function onOrientation(e) {
    if (e.beta == null || e.gamma == null) return;
    upFromOrientation(e.beta, e.gamma, screen.orientation?.angle ?? 0, reading);
    if (handle.up) handle.up.lerp(reading, 0.25).normalize();
    else handle.up = reading.clone();
  }
  function stop() {
    window.removeEventListener('deviceorientation', onOrientation);
  }
  window.addEventListener('deviceorientation', onOrientation);
  return handle;
}

// The rear camera's orientation from deviceorientation angles (deg), as a
// quaternion in a gravity-aligned world: y up, and at alpha = 0 an upright
// portrait phone looks down -z. Same maths as three.js's old
// DeviceOrientationControls: Rz(alpha) Rx(beta) Ry(-gamma) in YXZ order, then
// turned to look out of the back of the phone and by the screen angle.
const _euler = new THREE.Euler();
const _q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -90 deg about x
const _qs = new THREE.Quaternion();
const _zee = new THREE.Vector3(0, 0, 1);
export function cameraFromOrientation(alpha, beta, gamma, screenAngle, out = new THREE.Quaternion()) {
  _euler.set(beta * DEG, alpha * DEG, -gamma * DEG, 'YXZ');
  out.setFromEuler(_euler);
  out.multiply(_q1);
  return out.multiply(_qs.setFromAxisAngle(_zee, -screenAngle * DEG));
}

// Live camera orientation from the gyroscope (fused deviceorientation).
// handle.has stays false until the first reading (desktops never send one);
// handle.quaternion is lightly smoothed (sensor noise is about 0.1 deg). No
// allocation per event.
export function watchOrientation() {
  const reading = new THREE.Quaternion();
  const handle = { has: false, quaternion: new THREE.Quaternion(), events: 0, stop };
  function onOrientation(e) {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    cameraFromOrientation(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0, reading);
    handle.events++;
    if (handle.has) handle.quaternion.slerp(reading, 0.5);
    else handle.quaternion.copy(reading);
    handle.has = true;
  }
  function stop() {
    window.removeEventListener('deviceorientation', onOrientation);
  }
  window.addEventListener('deviceorientation', onOrientation);
  return handle;
}
