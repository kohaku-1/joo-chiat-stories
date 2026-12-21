// Where the life-size street goes in the Heritage Lens. Pure maths, checked in
// node by placement.check.mjs; the renderer is src/lens/engines.js.
//
// A placement is the street root's world transform, always upright (gravity
// aligned) so the road stays level: { x, y, z, yaw, s } = T(x, y, z) Ry(yaw) S(s).
// The street is in the frame of src/world/units.js: metres, facade on z = 0,
// road towards +z, ground y = 0. So yaw turns the street's -z (from the viewer
// towards the Koon Seng row) to a world heading.
//
// Frames:
// - 6DoF (8th Wall SLAM, the simulator): tracker world, metres, floor at groundY.
//   The street is placed once and stays world-locked; the viewer walks through it.
// - 3DoF (MindAR, no motion permission, no camera): the engine's own frame,
//   metres, floor at y = 0, the camera fixed at (0, EYE_H, 0) and turned by the
//   gyroscope (or by dragging). The viewer always stands at LENS_VIEW.
import { TARGET, LENS_VIEW, MIN_VIEW_Z, MAX_VIEW_Z, PRINT_W } from '../world/units.js';

export const TABLE_DEG = 40; // card normal within this of up: lying flat
const TABLE_COS = Math.cos((TABLE_DEG * Math.PI) / 180);
export const FREE_MINI_W = 0.3; // free placement: the two card houses start this wide (m)
const FREE_MINI_AHEAD = 1.0; // ... this far in front of the viewer (m)
const FREE_MINI_DROP = 0.5; // ... and this far below the eyes, like a model on a table

export function placement(x = 0, y = 0, z = 0, yaw = 0, s = 1) {
  return { x, y, z, yaw, s };
}
export function copyPlacement(out, p) {
  out.x = p.x;
  out.y = p.y;
  out.z = p.z;
  out.yaw = p.yaw;
  out.s = p.s;
  return out;
}

// Column-major 4x4 (three.js Matrix4.elements order) of a placement.
export function placementElements(p, e) {
  const c = Math.cos(p.yaw) * p.s;
  const sn = Math.sin(p.yaw) * p.s;
  e[0] = c;
  e[1] = 0;
  e[2] = -sn;
  e[3] = 0;
  e[4] = 0;
  e[5] = p.s;
  e[6] = 0;
  e[7] = 0;
  e[8] = sn;
  e[9] = 0;
  e[10] = c;
  e[11] = 0;
  e[12] = p.x;
  e[13] = p.y;
  e[14] = p.z;
  e[15] = 1;
  return e;
}

// Street point (sx, sy, sz) -> world, written into out {x, y, z}.
export function streetToWorld(p, sx, sy, sz, out) {
  const c = Math.cos(p.yaw);
  const sn = Math.sin(p.yaw);
  out.x = p.x + p.s * (c * sx + sn * sz);
  out.y = p.y + p.s * sy;
  out.z = p.z + p.s * (-sn * sx + c * sz);
  return out;
}

// World point -> street, written into out {x, y, z}.
export function worldToStreet(p, wx, wy, wz, out) {
  const c = Math.cos(p.yaw);
  const sn = Math.sin(p.yaw);
  const dx = wx - p.x;
  const dz = wz - p.z;
  out.x = (c * dx - sn * dz) / p.s;
  out.y = (wy - p.y) / p.s;
  out.z = (sn * dx + c * dz) / p.s;
  return out;
}

// The yaw that points the street's -z (towards the facade) along world (dx, dz).
export function headingYaw(dx, dz) {
  return Math.atan2(-dx, -dz);
}

export function angleDiff(a, b) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

// Horizontal direction of a camera: where it looks, or (looking straight up
// or down) where the top of the phone points. fwd, upv: world vectors.
export function cameraHeading(fwd, upv) {
  const h = Math.hypot(fwd.x, fwd.z);
  if (h > 0.2) return headingYaw(fwd.x, fwd.z);
  // Looking down: the top of the phone points ahead. Looking up: the bottom does.
  const k = fwd.y < 0 ? 1 : -1;
  return headingYaw(k * upv.x, k * upv.z);
}

// Life size with the viewer standing on `view` (street x, z) at the feet
// position (world, on the floor), facing along yaw.
export function viewerAnchored(feet, yaw, view = LENS_VIEW, out = placement()) {
  out.yaw = yaw;
  out.s = 1;
  out.y = feet.y;
  const c = Math.cos(yaw);
  const sn = Math.sin(yaw);
  out.x = feet.x - (c * view.x + sn * view.z);
  out.z = feet.z - (-sn * view.x + c * view.z);
  return out;
}

// A card pose, decomposed: centre c, image-right xa, image-up ya, normal n
// (unit vectors) and its width in metres. From a column-major matrix whose
// columns 0-2 are the image axes scaled by the card width in world units.
export function cardFromElements(e, metresPerUnit, out = makeCard()) {
  const w = Math.hypot(e[0], e[1], e[2]);
  out.c.x = e[12] * metresPerUnit;
  out.c.y = e[13] * metresPerUnit;
  out.c.z = e[14] * metresPerUnit;
  setUnit(out.xa, e[0], e[1], e[2]);
  setUnit(out.ya, e[4], e[5], e[6]);
  setUnit(out.n, e[8], e[9], e[10]);
  out.w = w * metresPerUnit;
  return out;
}
export function makeCard() {
  return { c: { x: 0, y: 0, z: 0 }, xa: { x: 1, y: 0, z: 0 }, ya: { x: 0, y: 1, z: 0 }, n: { x: 0, y: 0, z: 1 }, w: PRINT_W };
}
function setUnit(v, x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  v.x = x / l;
  v.y = y / l;
  v.z = z / l;
}

// 'table' when the card lies flat (normal within TABLE_DEG of up), else 'wall'.
// up: world up (unit).
export function cardKind(card, up = { x: 0, y: 1, z: 0 }) {
  const d = card.n.x * up.x + card.n.y * up.y + card.n.z * up.z;
  return Math.abs(d) > TABLE_COS ? 'table' : 'wall';
}

// Heading set by a card. table: the row runs across the image-up direction,
// beyond the card. wall: the street faces out of the wall.
export function cardYaw(card, kind) {
  if (kind === 'table') {
    const h = Math.hypot(card.ya.x, card.ya.z);
    if (h > 1e-3) return headingYaw(card.ya.x, card.ya.z);
  }
  return headingYaw(-card.n.x, -card.n.z);
}

// The small street at the card, where the grow starts. table: the facade line
// runs through the card's centre with the two card houses spanning its width.
// wall: the card's photo lands on the upper floors of the two card houses.
export function miniAtCard(card, kind, yaw, out = placement()) {
  const s = card.w / TARGET.width;
  out.yaw = yaw;
  out.s = s;
  out.x = card.c.x;
  out.y = kind === 'wall' ? card.c.y - TARGET.centerY * s : card.c.y;
  out.z = card.c.z;
  return out;
}

// Free placement's small street: about 1 m in front, below eye level.
export function miniInFront(cam, yaw, floorY, out = placement()) {
  const s = FREE_MINI_W / TARGET.width;
  out.yaw = yaw;
  out.s = s;
  // street -z is the heading: (-sin yaw, -cos yaw)
  out.x = cam.x - Math.sin(yaw) * FREE_MINI_AHEAD;
  out.z = cam.z - Math.cos(yaw) * FREE_MINI_AHEAD;
  out.y = Math.max(floorY, cam.y - FREE_MINI_DROP);
  return out;
}

// Life size in 6DoF for a card or facade on a wall: the near row's facade
// stands in the wall plane, centred on the card. The viewer keeps their real
// distance from the wall, kept between MIN_VIEW_Z (not inside a front yard)
// and MAX_VIEW_Z (not inside the far row) by sliding the street along the
// wall's normal. Returns the viewer's street z in out.viewZ.
export function lifeOnWall(card, cam, floorY, out = placement()) {
  const yaw = cardYaw(card, 'wall');
  // Street +z (out of the facade) in world: -heading.
  const nx = Math.sin(yaw);
  const nz = Math.cos(yaw);
  const d = (cam.x - card.c.x) * nx + (cam.z - card.c.z) * nz;
  const viewZ = Math.min(MAX_VIEW_Z, Math.max(MIN_VIEW_Z, d));
  const shift = d - viewZ; // > 0: the street slides towards the viewer
  out.yaw = yaw;
  out.s = 1;
  out.x = card.c.x + nx * shift;
  out.y = floorY;
  out.z = card.c.z + nz * shift;
  out.viewZ = viewZ;
  return out;
}

// A placement relative to a card's upright frame (centre, yaw), so a 6DoF
// placement can follow the card if SLAM drifts: rel = frame^-1 * p.
export function relativeTo(fx, fz, fyaw, p, out = {}) {
  const c = Math.cos(fyaw);
  const sn = Math.sin(fyaw);
  const dx = p.x - fx;
  const dz = p.z - fz;
  out.dx = c * dx - sn * dz;
  out.dz = sn * dx + c * dz;
  out.dyaw = angleDiff(p.yaw, fyaw);
  out.y = p.y;
  out.s = p.s;
  return out;
}
export function applyRelative(fx, fz, fyaw, rel, out = placement()) {
  const c = Math.cos(fyaw);
  const sn = Math.sin(fyaw);
  out.x = fx + c * rel.dx + sn * rel.dz;
  out.z = fz - sn * rel.dx + c * rel.dz;
  out.yaw = fyaw + rel.dyaw;
  out.y = rel.y;
  out.s = rel.s;
  return out;
}

// Keep the street where it is relative to the viewer when the frame changes
// (3DoF <-> 6DoF): the viewer's street position and the yaw between their
// heading and the street carry over; the floor comes from the new frame.
export function reframe(p, oldCam, oldYaw, newCam, newYaw, floorY, out = placement()) {
  const v = worldToStreet(p, oldCam.x, oldCam.y, oldCam.z, {});
  const yaw = newYaw + angleDiff(p.yaw, oldYaw);
  out.yaw = yaw;
  out.s = p.s;
  out.y = floorY;
  const c = Math.cos(yaw);
  const sn = Math.sin(yaw);
  out.x = newCam.x - p.s * (c * v.x + sn * v.z);
  out.z = newCam.z - p.s * (-sn * v.x + c * v.z);
  return out;
}

// Move p along with a street that went from `before` to `after` (same scale):
// the rigid turn and shift that took before to after, applied to p. Keeps a
// grow or a re-anchor going through a frame change. Written into out.
const _carry = { x: 0, y: 0, z: 0 };
export function carry(before, after, p, out = p) {
  worldToStreet(before, p.x, p.y, p.z, _carry);
  const yaw = p.yaw + angleDiff(after.yaw, before.yaw);
  streetToWorld(after, _carry.x, _carry.y, _carry.z, out);
  out.yaw = yaw;
  out.s = p.s;
  return out;
}

// How far apart two placements are: [metres, radians].
export function placementGap(a, b) {
  return [Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), Math.abs(angleDiff(a.yaw, b.yaw))];
}

// The grow and the re-anchors: k in 0..1 (already eased). The scale changes
// exponentially (a steady zoom) and the position follows the scale, so the
// street expands out of the small model instead of sliding away from it:
// the viewer's spot travels in a straight line from where it is in the small
// model to the viewer's feet. Without a scale change, position and yaw follow k.
export function blendPlacement(p0, p1, k, out = placement()) {
  if (k <= 0) return copyPlacement(out, p0);
  if (k >= 1) return copyPlacement(out, p1);
  const s = p0.s * Math.pow(p1.s / p0.s, k);
  const f = Math.abs(p1.s - p0.s) > 1e-6 ? (s - p0.s) / (p1.s - p0.s) : k;
  out.s = s;
  out.x = p0.x + (p1.x - p0.x) * f;
  out.y = p0.y + (p1.y - p0.y) * f;
  out.z = p0.z + (p1.z - p0.z) * f;
  out.yaw = p0.yaw + angleDiff(p1.yaw, p0.yaw) * k;
  return out;
}

// CSS cubic-bezier(x1, y1, x2, y2) as a function of t in 0..1.
export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const X = (t) => ((ax * t + bx) * t + cx) * t;
  const dX = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const d = dX(t);
      if (Math.abs(d) < 1e-6) break;
      const next = t - (X(t) - x) / d;
      t = Math.min(1, Math.max(0, next));
    }
    // Bisection polish for flat spots.
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20 && Math.abs(X(t) - x) > 1e-5; i++) {
      if (X(t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return ((ay * t + by) * t + cy) * t;
  };
}
// Motion tokens (index.css): travel for moves across the screen.
export const easeTravel = cubicBezier(0.65, 0, 0.35, 1);

// One-Euro filter (Casiez, Roussel and Vogel, CHI 2012): a low-pass whose
// cutoff rises with speed, so a still pose loses its jitter and a moving one
// does not lag. Times in seconds.
export function oneEuro(minCutoff, beta, dCutoff = 1) {
  let x = 0;
  let dx = 0;
  let t0 = -1;
  const alpha = (cutoff, dt) => {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  };
  return {
    reset() {
      t0 = -1;
    },
    filter(value, t) {
      if (t0 < 0 || t - t0 > 1) {
        // First sample, or after a gap of over 1 s: start again from here.
        x = value;
        dx = 0;
        t0 = t;
        return x;
      }
      const dt = Math.max(1e-4, t - t0);
      t0 = t;
      const rawDx = (value - x) / dt;
      dx += alpha(dCutoff, dt) * (rawDx - dx);
      const cutoff = minCutoff + beta * Math.abs(dx);
      x += alpha(cutoff, dt) * (value - x);
      return x;
    },
  };
}

// Pose filter for image-tracker poses (card centre in metres, card rotation
// as a quaternion). The card itself is still, so only the tracker's noise and
// the viewer's own moves change it:
// - minCutoff 0.8 Hz: a time constant of about 0.2 s at rest, which cuts
//   MindAR's frame-to-frame jitter (millimetres to centimetres, about a degree)
//   several times over while still settling well inside the 1 s re-anchor ease.
// - beta 0.6 (per m/s, or per unit/s of quaternion component): a real move of
//   about 0.5 m/s or 30 deg/s raises the cutoff to about 1.1 Hz, so a
//   re-detection a long way off catches up in a few frames instead of trailing.
// - dCutoff 1 Hz: the authors' default for the speed estimate.
export const POSE_FILTER = { minCutoff: 0.8, beta: 0.6, dCutoff: 1 };
export function poseFilter({ minCutoff, beta, dCutoff } = POSE_FILTER) {
  const f = () => oneEuro(minCutoff, beta, dCutoff);
  const pos = [f(), f(), f()];
  const rot = [f(), f(), f(), f()];
  const last = { x: 0, y: 0, z: 0, w: 1 };
  let has = false;
  return {
    reset() {
      has = false;
      pos.forEach((p) => p.reset());
      rot.forEach((r) => r.reset());
    },
    // p: {x, y, z}, q: {x, y, z, w}; both filtered in place.
    filter(p, q, t) {
      // q and -q are the same rotation: keep the sign continuous.
      if (has && last.x * q.x + last.y * q.y + last.z * q.z + last.w * q.w < 0) {
        q.x = -q.x;
        q.y = -q.y;
        q.z = -q.z;
        q.w = -q.w;
      }
      p.x = pos[0].filter(p.x, t);
      p.y = pos[1].filter(p.y, t);
      p.z = pos[2].filter(p.z, t);
      q.x = rot[0].filter(q.x, t);
      q.y = rot[1].filter(q.y, t);
      q.z = rot[2].filter(q.z, t);
      q.w = rot[3].filter(q.w, t);
      const l = Math.hypot(q.x, q.y, q.z, q.w) || 1;
      q.x /= l;
      q.y /= l;
      q.z /= l;
      q.w /= l;
      last.x = q.x;
      last.y = q.y;
      last.z = q.z;
      last.w = q.w;
      has = true;
    },
  };
}

// When the street should appear without the card (ms). Camera live: 3 s of
// looking. Camera never live (8th Wall still downloading, a prompt left
// unanswered): 8 s after the start tap.
export const SEARCH_MS = 3000;
export const NO_CAMERA_MS = 8000;
// What the finder is waiting for, and how long is left (ms, >= 0).
export function searchLeft(now, startedAt, liveAt) {
  return liveAt ? Math.max(0, SEARCH_MS - (now - liveAt)) : Math.max(0, NO_CAMERA_MS - (now - startedAt));
}
