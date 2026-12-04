// Renderers for the Heritage Lens.
// createArEngine: the street grows out of the facade (or the printed card)
// in the camera feed, anchored by the tracker in src/ar.
// createWalkEngine: no camera; walk the street on screen.
//
// Both pass street.pick() results to onPick unchanged ({ kind: 'fact', key },
// { kind: 'door', house } or null) and expose openDoor(house) -> Promise and
// closeDoor(house) for going inside.
import * as THREE from 'three';
import { createRenderer, addLights, clamp01, easeInOut } from '../world/toon.js';
import { TARGET, EYE_H, FAR_KERB_Z } from '../world/units.js';
import { ERAS } from '../world/eras.js';
import { createTracker } from '../ar/tracker.js';
import { createStreet, lerpOklab } from './street.js';

const GROW_MS = 4000;
const HOLD_LOST_MS = 1500; // without world tracking, keep the last pose this long
const FADE_LOST_S = 0.4; // then fade out over this long
const REGROW_MS = 20000; // lost for longer than this: grow again when found

// World metres -> target units (1 = the target image's width, origin at its
// centre, +y image up, +z out of the image) for a placement.
// wall: the facade photo maps exactly onto the target.
// table: the card lies flat; world up = the card's normal, the facade stands
// on the card's far edge and the card is two houses (11.2 m) wide.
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

export async function createArEngine({ container, engine = 'auto', eraIndex = 0, onStatus = () => {}, onLock = () => {}, onPlacement = () => {}, onPick = () => {} }) {
  const tracker = await createTracker({ container, engine, onStatus });
  const canvas = overlayCanvas(container);
  const { renderer, effect } = createRenderer(canvas, { alpha: true });
  clearEachFrame(effect);
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.localClippingEnabled = true;
  const scene = new THREE.Scene();
  const lights = addLights(scene);
  const camera = new THREE.PerspectiveCamera();
  camera.matrixAutoUpdate = false;

  // anchor: the target pose (smoothed); world: metres -> target units.
  const anchor = new THREE.Group();
  anchor.matrixAutoUpdate = false;
  anchor.visible = false;
  scene.add(anchor);
  const world = new THREE.Group();
  world.matrixAutoUpdate = false;
  anchor.add(world);

  let street = null;
  let era = eraIndex;
  let placement = null;
  let growFrom = 0;
  let shown = 0; // 0..1, canvas opacity
  let lostSince = 0;
  let wasVisible = false;
  let t = 0;

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const sPos = new THREE.Vector3();
  const sQuat = new THREE.Quaternion();
  const sScl = new THREE.Vector3(1, 1, 1);
  let smoothed = false;

  function place(st) {
    // Gravity decides: the card's normal within 40 deg of up = lying on a table.
    const n = new THREE.Vector3(0, 0, 1).transformDirection(st.target.matrix);
    const camY = new THREE.Vector3(0, 1, 0).transformDirection(st.camera);
    const up = st.up ? st.up.clone().normalize() : camY;
    placement = Math.abs(n.dot(up)) > Math.cos((40 * Math.PI) / 180) ? 'table' : 'wall';
    anchorMatrix(placement, world.matrix);
    street = createStreet({ layout: placement, eraIndex: era });
    street.grow(0);
    world.add(street.root);
    growFrom = performance.now();
    onPlacement(placement);
    onStatus({ state: 'placed', placement, engine: tracker.engine });
    onLock(placement);
  }

  const offPick = tapPicker(canvas, camera, () => (shown > 0.5 ? street : null), onPick);

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    tracker.resize(w, h);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const runner = loop((dt, now) => {
    t += dt;
    const st = tracker.frame();
    camera.projectionMatrix.copy(st.projection);
    camera.projectionMatrixInverse.copy(st.projection).invert();
    camera.matrixWorld.copy(st.camera);
    camera.matrixWorldInverse.copy(st.camera).invert();

    const seen = st.target.visible;
    if (seen && !placement) place(st);
    if (placement) {
      if (seen && !wasVisible) {
        // Found again. Without world tracking the old pose is stale: snap to
        // the new one. Lost for a long time: grow the street again.
        if (!tracker.worldTracking) smoothed = false;
        // (Only if it really was hidden: with world tracking it never is.)
        if (shown === 0 && lostSince && now - lostSince > REGROW_MS) growFrom = now;
      }
      if (!seen && wasVisible) lostSince = now;
      wasVisible = seen;
      if (seen) {
        st.target.matrix.decompose(pos, quat, scl);
        if (!smoothed) {
          sPos.copy(pos);
          sQuat.copy(quat);
          sScl.copy(scl);
          smoothed = true;
        } else {
          // Low-pass the pose: kills jitter, follows real moves within ~0.1 s
          // (with world tracking, eases a re-seen target in over ~0.5 s).
          const a = 1 - Math.exp(-dt * (tracker.worldTracking ? 6 : 14));
          sPos.lerp(pos, a);
          sQuat.slerp(quat, a);
          sScl.lerp(scl, a);
        }
        anchor.matrix.compose(sPos, sQuat, sScl);
      }
      const keep = seen || tracker.worldTracking || now - st.target.lastSeenAt < HOLD_LOST_MS;
      shown = clamp01(shown + (keep ? dt / 0.25 : -dt / FADE_LOST_S));
      canvas.style.opacity = shown.toFixed(3);
      anchor.visible = shown > 0;
      if (anchor.visible) street.grow((now - growFrom) / GROW_MS);
      // The street keeps living while it is hidden: a door tapped just before
      // the card was lost still opens (and leads inside), and an era change
      // walks the old crowd out instead of piling it up for later.
      street.update(dt, t);
      if (anchor.visible) lightFor(lights, street.dusk);
    }
    anchor.updateMatrixWorld(true);
    street?.syncClip();
    effect.render(scene, camera);
  });

  // disposed / runs: start() awaits the camera prompt; if the engine was
  // stopped or disposed meanwhile, it must not bring the render loop back.
  let disposed = false;
  let runs = 0;
  return {
    tracker,
    async start() {
      const run = ++runs;
      await tracker.start();
      if (disposed || run !== runs) return;
      resize();
      runner.start();
    },
    stop() {
      runs++;
      runner.stop();
      tracker.stop();
    },
    resize,
    setEra(i, opts) {
      era = i;
      if (!street) return;
      street.setEra(i, opts);
      street.warm(() => renderer.compile(scene, camera));
    },
    replay() {
      if (placement) growFrom = performance.now();
    },
    openDoor(house) {
      return street ? street.openDoor(house) : Promise.resolve();
    },
    closeDoor(house) {
      street?.closeDoor(house);
    },
    get placement() {
      return placement;
    },
    get street() {
      return street; // for checks and the dev console
    },
    dispose() {
      disposed = true;
      runs++;
      runner.dispose();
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
  const fogCol = new THREE.Color();
  scene.fog = new THREE.Fog(fogCol, 9, 25);
  const skyTop = new THREE.Color(ERAS[eraIndex].sky[0]);
  const skyLow = new THREE.Color(ERAS[eraIndex].sky[1]);
  const wantTop = new THREE.Color();
  const wantLow = new THREE.Color();
  let lastSky = '';
  function stepSky(dt) {
    const e = street.era;
    const d = street.dusk;
    wantTop.set(e.sky[0]);
    wantLow.set(e.sky[1]);
    if (e.dusk && d > 0) {
      wantTop.lerp(new THREE.Color(e.dusk[0]), d);
      wantLow.lerp(new THREE.Color(e.dusk[1]), d);
    }
    const k = dt < 0 ? 1 : Math.min(1, dt * 2.5);
    lerpOklab(skyTop, skyTop, wantTop, k);
    lerpOklab(skyLow, skyLow, wantLow, k);
    const top = skyTop.getHexString();
    const low = skyLow.getHexString();
    if (top + low === lastSky) return;
    lastSky = top + low;
    // The ground meets the sky at about mid-screen; below that the sky is never seen.
    canvas.style.background = `linear-gradient(#${top}, #${low} 60%)`;
    // The haze keeps most of the day colour so dusk never greys the street.
    fogCol.set(e.sky[1]).lerp(skyLow, 0.4);
  }
  stepSky(-1);

  const camera = new THREE.PerspectiveCamera(68, 1, 0.05, 120);
  camera.rotation.order = 'YXZ';
  // Start on the far pavement, facing the near houses, a little up the street.
  // At yaw 0 the camera looks down -z; forward = (sin yaw, -cos yaw).
  const me = { x: -4.5, z: FAR_KERB_Z + 0.75, yaw: 0.42, pitch: -0.05, bob: 0 };
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const keys = new Set();
  const stick = { x: 0, y: 0 };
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
  const pad = document.createElement('div');
  pad.className = 'walk-stick';
  pad.innerHTML = '<span></span>';
  pad.setAttribute('aria-hidden', 'true');
  container.appendChild(pad);
  const knob = pad.firstChild;
  let padId = null;
  const padMove = (e) => {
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
  const padDown = (e) => {
    padId = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    padMove(e);
  };
  const padOver = (e) => e.pointerId === padId && padMove(e);
  const padEnd = () => {
    padId = null;
    stick.x = stick.y = 0;
    knob.style.transform = '';
  };
  pad.addEventListener('pointerdown', padDown);
  pad.addEventListener('pointermove', padOver);
  pad.addEventListener('pointerup', padEnd);
  pad.addEventListener('pointercancel', padEnd);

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
  const MOVE_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'];
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea')) return;
    const k = e.key.toLowerCase();
    if (!MOVE_KEYS.includes(k)) return;
    if (e.type === 'keydown') keys.add(k);
    else keys.delete(k);
  };
  const onBlur = () => keys.clear();
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  window.addEventListener('blur', onBlur);
  const offPick = tapPicker(canvas, camera, () => street, onPick);

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // A portrait phone would see a 34 degree slice of the street; widen the
    // vertical angle so about 60 degrees fit across, short of fisheye.
    camera.fov = Math.min(92, Math.max(68, (2 * Math.atan(Math.tan((31 * Math.PI) / 180) / camera.aspect) * 180) / Math.PI));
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
      let mx = stick.x;
      let my = -stick.y;
      if (keys.has('w') || keys.has('arrowup')) my += 1;
      if (keys.has('s') || keys.has('arrowdown')) my -= 1;
      if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
      if (keys.has('d') || keys.has('arrowright')) mx += 1;
      const m = Math.min(1, Math.hypot(mx, my));
      if (m > 0.01) {
        const s = Math.sin(me.yaw);
        const c = Math.cos(me.yaw);
        const fx = s * my + c * mx;
        const fz = -c * my + s * mx;
        const len = Math.hypot(fx, fz) || 1;
        speed = m * (keys.has('shift') ? 2.8 : 1.4);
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
    stepSky(dt);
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
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      street.dispose();
      renderer.dispose();
      canvas.remove();
      pad.remove();
    },
  };
}
