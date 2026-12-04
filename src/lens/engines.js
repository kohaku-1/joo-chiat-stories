// Renderers for the Heritage Lens.
// createArEngine: the street grows out of the facade (or the printed card)
// in the camera feed, anchored by the tracker in src/ar.
// createWalkEngine: no camera; walk the street on screen.
import * as THREE from 'three';
import { createRenderer, addLights, clamp01 } from '../world/toon.js';
import { TARGET, EYE_H, FAR_KERB_Z } from '../world/units.js';
import { createTracker } from '../ar/tracker.js';
import { createStreet } from './street.js';

const GROW_SECONDS = 3.5;
const HOLD_LOST_MS = 1500; // without world tracking, keep the last pose this long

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

export async function createArEngine({ container, engine = 'auto', onStatus = () => {}, onLock = () => {}, onPlacement = () => {}, onPick = () => {} }) {
  const tracker = await createTracker({ container, engine, onStatus });
  const canvas = overlayCanvas(container);
  const { renderer, effect } = createRenderer(canvas, { alpha: true });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  addLights(scene);
  const camera = new THREE.PerspectiveCamera();
  camera.matrixAutoUpdate = false;

  // anchor: target pose (smoothed); world: metres -> target units for the layout.
  const anchor = new THREE.Group();
  anchor.matrixAutoUpdate = false;
  anchor.visible = false;
  scene.add(anchor);
  const world = new THREE.Group();
  anchor.add(world);

  let street = null;
  let eraIndex = 0;
  let placement = null;
  let lockedAt = 0;
  let raf = 0;
  let running = false;
  let last = performance.now();
  const clock = { t: 0 };

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const sPos = new THREE.Vector3();
  const sQuat = new THREE.Quaternion();
  const sScl = new THREE.Vector3(1, 1, 1);
  let smoothed = false;

  function place(st) {
    const n = new THREE.Vector3(0, 0, 1).transformDirection(st.target.matrix);
    const up = st.up ? st.up.clone().normalize() : new THREE.Vector3(0, 1, 0).transformDirection(st.camera);
    placement = Math.abs(n.dot(up)) > Math.cos((40 * Math.PI) / 180) ? 'table' : 'wall';
    const k = 1 / TARGET.width;
    if (placement === 'wall') {
      // Metres -> target units so the facade lines up with the photo.
      world.position.set(0, -TARGET.centerY * k, 0);
      world.rotation.set(0, 0, 0);
    } else {
      // Lying flat: world up = the card's normal, the street runs towards the
      // viewer from the card's far (top) edge, the card = two houses wide.
      const h = TARGET.pixels[1] / TARGET.pixels[0];
      world.position.set(0, h / 2, 0);
      world.rotation.set(Math.PI / 2, 0, 0);
    }
    world.scale.setScalar(k);
    street = createStreet({ layout: 'facade', eraIndex });
    street.grow(0);
    world.add(street.root);
    lockedAt = performance.now();
    onPlacement(placement);
    onLock(placement);
  }

  const offPick = tapPicker(canvas, camera, () => (anchor.visible ? street : null), onPick);

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    tracker.resize(w, h);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  function frame() {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock.t += dt;
    const st = tracker.frame();
    camera.projectionMatrix.copy(st.projection);
    camera.projectionMatrixInverse.copy(st.projection).invert();
    camera.matrixWorld.copy(st.camera);
    camera.matrixWorldInverse.copy(st.camera).invert();

    if (st.target.visible && !placement) place(st);
    if (placement) {
      if (st.target.visible || tracker.worldTracking) {
        if (st.target.visible) {
          st.target.matrix.decompose(pos, quat, scl);
          if (!smoothed) {
            sPos.copy(pos);
            sQuat.copy(quat);
            sScl.copy(scl);
            smoothed = true;
          } else {
            // Low-pass the pose: kills jitter, follows real moves within ~0.1 s.
            const a = 1 - Math.exp(-dt * (tracker.worldTracking ? 6 : 14));
            sPos.lerp(pos, a);
            sQuat.slerp(quat, a);
            sScl.lerp(scl, a);
          }
          anchor.matrix.compose(sPos, sQuat, sScl);
        }
        anchor.visible = true;
      } else if (now - st.target.lastSeenAt > HOLD_LOST_MS) {
        anchor.visible = false;
      }
      const g = clamp01((now - lockedAt) / 1000 / GROW_SECONDS);
      street.grow(g);
      street.update(dt, clock.t);
    }
    anchor.updateMatrixWorld(true);
    effect.render(scene, camera);
  }

  const onVis = () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else if (running) {
      last = performance.now();
      frame();
    }
  };
  document.addEventListener('visibilitychange', onVis);

  return {
    tracker,
    async start() {
      await tracker.start();
      resize();
      running = true;
      last = performance.now();
      frame();
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      tracker.stop();
    },
    setEra(i) {
      eraIndex = i;
      street?.setEra(i);
    },
    replay() {
      if (placement) lockedAt = performance.now();
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      ro.disconnect();
      offPick();
      street?.dispose();
      tracker.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

// Walk the street on screen: drag to look, joystick or WASD to move.
export async function createWalkEngine({ container, onPick = () => {}, eraIndex = 0 }) {
  const canvas = overlayCanvas(container);
  const { renderer, effect } = createRenderer(canvas);
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  addLights(scene);
  const street = createStreet({ layout: 'walk', eraIndex });
  scene.add(street.root);
  const sky = new THREE.Color();
  const setSky = () => {
    sky.set(street.era.sky?.[1] || '#DCEEF8');
    scene.background = sky;
    scene.fog = new THREE.Fog(sky, 14, 30);
  };
  setSky();

  const camera = new THREE.PerspectiveCamera(68, 1, 0.05, 120);
  camera.rotation.order = 'YXZ';
  const me = { x: 0, z: FAR_KERB_Z + 0.6, yaw: 0, pitch: 0.08, bob: 0 };
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const keys = new Set();
  const stick = { x: 0, y: 0 };

  // Joystick (bottom-left) for touch; drag anywhere else to look.
  const pad = document.createElement('div');
  pad.className = 'walk-stick';
  pad.innerHTML = '<span></span>';
  pad.setAttribute('aria-hidden', 'true');
  container.appendChild(pad);
  const knob = pad.firstChild;
  let padId = null;
  const padMove = (e) => {
    const r = pad.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = (e.clientX - cx) / (r.width / 2);
    let dy = (e.clientY - cy) / (r.height / 2);
    const m = Math.hypot(dx, dy);
    if (m > 1) {
      dx /= m;
      dy /= m;
    }
    stick.x = dx;
    stick.y = dy;
    knob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
  };
  pad.addEventListener('pointerdown', (e) => {
    padId = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    padMove(e);
  });
  pad.addEventListener('pointermove', (e) => e.pointerId === padId && padMove(e));
  const padEnd = () => {
    padId = null;
    stick.x = stick.y = 0;
    knob.style.transform = '';
  };
  pad.addEventListener('pointerup', padEnd);
  pad.addEventListener('pointercancel', padEnd);

  let look = null;
  const onDown = (e) => {
    look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const onMove = (e) => {
    if (!look || e.pointerId !== look.id) return;
    me.yaw += (e.clientX - look.x) * 0.005;
    me.pitch = Math.max(-0.6, Math.min(0.6, me.pitch + (e.clientY - look.y) * 0.004));
    look.x = e.clientX;
    look.y = e.clientY;
  };
  const onUp = () => (look = null);
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea, button')) return;
    const k = e.key.toLowerCase();
    if (!['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) return;
    if (e.type === 'keydown') keys.add(k);
    else keys.delete(k);
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  const offPick = tapPicker(canvas, camera, () => street, onPick);

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  const B = street.walkable;
  let raf = 0;
  let running = false;
  let last = performance.now();
  let t = 0;
  const fwd = new THREE.Vector3();
  function frame() {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;
    let mx = stick.x;
    let my = -stick.y;
    if (keys.has('w') || keys.has('arrowup')) my += 1;
    if (keys.has('s') || keys.has('arrowdown')) my -= 1;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    const m = Math.min(1, Math.hypot(mx, my));
    const speed = m * (keys.has('shift') ? 2.8 : 1.4);
    if (m > 0.01) {
      // At yaw 0 the camera looks down -z; forward = (sin yaw, -cos yaw), right = (cos yaw, sin yaw).
      const s = Math.sin(me.yaw);
      const c = Math.cos(me.yaw);
      fwd.set(s * my + c * mx, 0, -c * my + s * mx).normalize();
      me.x = Math.max(B.minX, Math.min(B.maxX, me.x + fwd.x * speed * dt));
      me.z = Math.max(B.minZ, Math.min(B.maxZ, me.z + fwd.z * speed * dt));
      me.bob += dt * speed * 4.2;
    }
    const bob = reduce ? 0 : Math.sin(me.bob) * 0.02 * Math.min(1, speed);
    camera.position.set(me.x, EYE_H + bob, me.z);
    camera.rotation.set(-me.pitch, -me.yaw, 0);
    street.update(dt, t);
    effect.render(scene, camera);
  }

  const onVis = () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else if (running) {
      last = performance.now();
      frame();
    }
  };
  document.addEventListener('visibilitychange', onVis);

  return {
    start() {
      running = true;
      last = performance.now();
      frame();
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
    setEra(i) {
      street.setEra(i);
      setSky();
    },
    dispose() {
      running = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      ro.disconnect();
      offPick();
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      street.dispose();
      renderer.dispose();
      canvas.remove();
      pad.remove();
    },
  };
}

