// The living street for the Heritage Lens: houses, people, vehicles and props
// for each era, in the world frame of src/world/units.js (metres; facade on
// z = 0, ground y = 0, road towards +z).
//
// layout 'facade': one row of four houses (the two target houses in the
// middle) and the street in front, for AR on the real facade or the card.
// layout 'walk': both sides of the road, for walking on screen.
//
// Movers keep to their own lane (a line of constant z), so nothing walks
// through anything else, and their speed drives the walk cycle so feet do
// not slide. They fade in and out at the ends of the street instead of popping.
import * as THREE from 'three';
import { createHouse } from '../world/house.js';
import { createPerson } from '../world/people.js';
import * as V from '../world/vehicles.js';
import * as P from '../world/props.js';
import { ERAS } from '../world/eras.js';
import { toon, clamp01, easeOut } from '../world/toon.js';
import { HOUSE_W, YARD_D, KERB_Z, ROAD_W, FAR_KERB_Z, FAR_FACADE_Z, PAVE_D } from '../world/units.js';

const PI = Math.PI;
const ROAD = { asphalt: '#5E5C61', worn: '#7A736C', laterite: '#B98A62' };
const PAVE = { asphalt: '#D9D2C6', worn: '#CFC6B6', laterite: '#D8C3A0' };

// Lanes (z) used by the choreography. Pavement lanes sit between the yard
// walls (z = 2.6) and the kerb (z = 4.2); road lanes between the kerbs.
const L = {
  pave1: YARD_D + 0.45,
  pave2: YARD_D + 0.95,
  pave3: YARD_D + 1.4,
  road1: KERB_Z + ROAD_W * 0.27,
  road2: KERB_Z + ROAD_W * 0.73,
};

// One scene per era. x positions assume houses centred at +-2.8 and +-8.4.
// kind: 'walk' (person moving along a lane), 'stand' (person in place),
// 'ride' (vehicle with people on it), 'prop'.
const SCENES = {
  '2020s': [
    { kind: 'stand', preset: 'tourist2020s', at: [-1.2, L.pave3], rot: PI, action: 'photo' },
    { kind: 'stand', preset: 'local2020s', at: [-0.4, L.pave3 + 0.2], rot: PI * 0.9, action: 'photo' },
    { kind: 'walk', preset: 'local2020s', lane: L.pave1, dir: 1, speed: 1.15, x: -6 },
    { kind: 'walk', preset: 'jogger2020s', lane: L.pave2, dir: -1, speed: 2.6, x: 4, action: 'run' },
    { kind: 'ride', make: () => V.ebike(), lane: L.road1, dir: 1, speed: 4.5, x: -9, riders: [{ preset: 'deliveryRider2020s', slot: 'riderSlot', action: 'pedal' }], fact: 'tourists' },
    { kind: 'ride', make: () => V.car({ era: '2020s', seed: 1 }), lane: L.road2, dir: -1, speed: 5.5, x: 6 },
    { kind: 'prop', make: () => P.frangipani(), at: [-6.6, 1.3] },
    { kind: 'prop', make: () => P.frangipani(), at: [6.9, 1.4] },
    { kind: 'prop', make: () => P.signBoard({ text: 'Kueh chang workshop Sat 10am', w: 1.3, h: 0.55 }), at: [4.1, YARD_D + 0.12], y: 0.55, fact: 'workshop' },
  ],
  '1990s': [
    { kind: 'prop', make: () => P.scaffold({ width: 5.2, height: 7.6 }), at: [2.8, 0.45] },
    { kind: 'stand', preset: 'painter1990s', at: [1.8, 1.0], rot: PI, action: 'paint' },
    { kind: 'stand', preset: 'kid1990s', at: [-4.2, 1.5], rot: 0.3, action: 'wave' },
    { kind: 'walk', preset: 'local1990s', lane: L.pave1, dir: -1, speed: 1.1, x: 5 },
    { kind: 'ride', make: () => V.bicycle(), lane: L.road1, dir: 1, speed: 3.2, x: -4, riders: [{ preset: 'uncle1980s', slot: 'riderSlot', action: 'pedal' }], fact: 'restore' },
    { kind: 'ride', make: () => V.car({ era: '1990s', seed: 0 }), lane: L.road2, dir: -1, speed: 5, x: 2 },
    { kind: 'prop', make: () => P.signBoard({ text: 'URA Architectural Heritage Award 1999', w: 0.9, h: 0.5, bg: '#2E5E57', fg: '#FFF8EC' }), at: [-1.3, YARD_D + 0.12], y: 0.6, fact: 'award' },
  ],
  '1980s': [
    { kind: 'walk', preset: 'mover1980s', lane: L.pave3, dir: 1, speed: 1.0, x: -3, action: 'carry' },
    { kind: 'stand', preset: 'uncle1980s', at: [-1.6, 1.6], rot: 0.4, action: 'talk' },
    { kind: 'walk', preset: 'auntie1980s', lane: L.pave1, dir: -1, speed: 1.05, x: 6 },
    { kind: 'ride', make: () => V.motorbike(), lane: L.road1, dir: 1, speed: 5, x: -8, riders: [{ preset: 'uncle1980s', slot: 'riderSlot', action: 'pedal' }], fact: 'moving' },
    { kind: 'ride', make: () => V.car({ era: '1980s', seed: 0 }), lane: L.road2, dir: -1, speed: 4.5, x: 4 },
    { kind: 'prop', make: () => P.signBoard({ text: 'TO LET', w: 0.9, h: 0.45 }), at: [4.0, YARD_D + 0.12], y: 0.55, fact: 'tolet' },
    { kind: 'prop', make: () => P.laundryPole({ seed: 2 }), at: [-3.8, 0.1], y: 4.6 },
    { kind: 'prop', make: () => P.laundryPole({ seed: 5 }), at: [7.4, 0.1], y: 4.6 },
  ],
  '1960s': [
    { kind: 'ride', make: () => V.trishaw(), lane: L.road1, dir: 1, speed: 1.9, x: -6, riders: [{ preset: 'trishawRider1960s', slot: 'riderSlot', action: 'pedal' }, { preset: 'nyonya1960s', slot: 'seatSlot', action: 'sit', opts: { seat: 0 } }], fact: 'trishaw' },
    { kind: 'ride', make: () => V.pushcart(), lane: L.road2, dir: -1, speed: 0.8, x: 5, riders: [{ preset: 'hawker1960s', slot: 'pusherSlot', action: 'push' }], fact: 'toktok', steam: true },
    { kind: 'walk', preset: 'kuehSeller', lane: L.pave1, dir: -1, speed: 0.9, x: 3, action: 'carry-pole' },
    { kind: 'stand', preset: 'tokTokBoy1960s', at: [8.6, L.pave3], rot: -PI / 2, action: 'clap-tok' },
    { kind: 'stand', preset: 'schoolBoy1960s', at: [-3.2, L.pave2], rot: 0.5, action: 'chapteh' },
    { kind: 'stand', preset: 'schoolGirl1960s', at: [-1.9, 1.7], rot: 0.2, action: 'five-stones' },
    { kind: 'stand', preset: 'samfuAuntie1960s', at: [3.9, 1.3], rot: -0.6, action: 'sweep' },
    { kind: 'prop', make: () => P.kuehChangStall(), at: [-9.4, L.pave2], rot: 0.3, fact: 'kuehchang' },
    { kind: 'prop', make: () => P.redLantern(), at: [-2.8, 0.35], y: 3.1 },
    { kind: 'prop', make: () => P.redLantern(), at: [2.8, 0.35], y: 3.1 },
    { kind: 'prop', make: () => P.laundryPole({ seed: 3 }), at: [6.9, 0.1], y: 4.6 },
  ],
  '1930s': [
    { kind: 'ride', make: () => V.rickshaw(), lane: L.road1, dir: 1, speed: 1.3, x: -7, riders: [{ preset: 'rickshawPuller1930s', slot: 'pullerSlot', action: 'pull' }, { preset: 'baba1930s', slot: 'seatSlot', action: 'sit', opts: { seat: 0 } }], fact: 'trishaw' },
    { kind: 'stand', preset: 'nyonyaElder1930s', at: [-4.1, 1.4], rot: 0.5, action: 'pound', with: () => P.mortarPestle(), withAt: [0, 0.45], fact: 'rempah' },
    { kind: 'stand', preset: 'nyonyaElder1930s', at: [1.6, 1.5], rot: -0.4, action: 'fan', with: () => P.charcoalStove(), withAt: [0, 0.5], steam: true, fact: 'steam' },
    { kind: 'walk', preset: 'nyonya1930s', lane: L.pave1, dir: 1, speed: 0.95, x: -2 },
    { kind: 'walk', preset: 'babaLokchuan1930s', lane: L.pave2, dir: -1, speed: 1.1, x: 6 },
    { kind: 'prop', make: () => P.coconutPalm(), at: [-11.5, L.pave3] },
    { kind: 'prop', make: () => P.coconutPalm(), at: [11.8, L.pave3], rot: 1.2 },
  ],
};

const LAMPS = { modern: 'modern', sodium: 'sodium', pole: 'pole', lantern: 'lantern' };

export function createStreet({ layout = 'facade', eraIndex = 0 } = {}) {
  const walk = layout === 'walk';
  const half = walk ? 22 : 12; // half-length of the visible street
  const root = new THREE.Group();
  root.name = 'street';

  // Ground: yards are part of the houses; pavement and road are planes.
  const groundMats = { pave: toon(PAVE.asphalt, { outline: false }), road: toon(ROAD.asphalt, { outline: false }), kerb: toon('#BDB5A8', { outline: false }) };
  const plane = (x0, x1, z0, z1, mat, y = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
    m.rotation.x = -PI / 2;
    m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    root.add(m);
    return m;
  };
  plane(-half, half, YARD_D, KERB_Z, groundMats.pave, 0.12);
  plane(-half, half, KERB_Z, walk ? FAR_KERB_Z : KERB_Z + ROAD_W, groundMats.road, 0.01);
  const kerb = new THREE.Mesh(new THREE.BoxGeometry(half * 2, 0.12, 0.18), groundMats.kerb);
  kerb.position.set(0, 0.06, KERB_Z);
  root.add(kerb);
  if (walk) {
    plane(-half, half, FAR_KERB_Z, FAR_KERB_Z + PAVE_D, groundMats.pave, 0.12);
    const k2 = kerb.clone();
    k2.position.z = FAR_KERB_Z;
    root.add(k2);
  }
  const lines = new THREE.Group();
  const lineMat = toon('#F2C14E', { outline: false });
  for (const off of [0.25, 0.4]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 0.08), lineMat);
    m.rotation.x = -PI / 2;
    m.position.set(0, 0.02, KERB_Z + off);
    lines.add(m);
  }
  root.add(lines);

  // Houses. In 'facade' the two middle ones are the AR target houses.
  const houses = [];
  const row = (z, facing, count, startIndex) => {
    for (let k = 0; k < count; k++) {
      const x = (k - (count - 1) / 2) * HOUSE_W;
      const h = createHouse({ era: ERAS[eraIndex], index: startIndex + k });
      h.root.position.set(facing > 0 ? x : -x, 0, z);
      h.root.rotation.y = facing > 0 ? 0 : PI;
      h.base = h.root.position.clone();
      h.index = startIndex + k;
      root.add(h.root);
      houses.push(h);
    }
  };
  row(0, 1, walk ? 8 : 4, 0);
  if (walk) row(FAR_FACADE_Z, -1, 8, 3);

  // Era content lives in its own group and is rebuilt on each era change.
  let era = ERAS[eraIndex];
  let current = null; // { group, actors, born }
  let leaving = null;
  let growT = 1;
  let clock = 0;

  function lampsFor(style) {
    const g = new THREE.Group();
    const step = 11.2;
    for (let x = -half + 3; x <= half - 2; x += step) {
      const lamp = P.streetLamp({ style: LAMPS[style] || 'modern' });
      lamp.root.position.set(x, 0, KERB_Z - 0.35);
      g.add(lamp.root);
      if (walk) {
        const far = P.streetLamp({ style: LAMPS[style] || 'modern' });
        far.root.position.set(x + step / 2, 0, FAR_KERB_Z + 0.35);
        far.root.rotation.y = PI;
        g.add(far.root);
      }
    }
    return g;
  }

  function person(spec, seed) {
    const p = createPerson(spec.preset, { seed });
    p.root.userData.fact = spec.fact || p.spec?.fact;
    return p;
  }

  function buildEra(e) {
    const group = new THREE.Group();
    group.add(lampsFor(e.lamps));
    const actors = [];
    const list = SCENES[e.id] || [];
    const sides = walk ? [1, -1] : [1];
    let seed = 1;
    for (const side of sides) {
      for (const s of list) {
        // The far side of the walk layout mirrors the scene (minus road traffic, which already uses both lanes).
        if (side < 0 && s.kind === 'ride') continue;
        const mirror = (x, z) => (side > 0 ? [x, z] : [-x, FAR_FACADE_Z - z]);
        const a = { spec: s, side, appear: 0, delay: actors.length * 0.08 };
        if (s.kind === 'prop') {
          const obj = s.make();
          const [x, z] = mirror(s.at[0], s.at[1]);
          obj.root.position.set(x, s.y || 0, z);
          obj.root.rotation.y = (s.rot || 0) + (side < 0 ? PI : 0);
          if (s.fact) obj.root.userData.fact = s.fact;
          a.obj = obj;
          a.node = obj.root;
        } else if (s.kind === 'stand') {
          const p = person(s, seed++);
          const [x, z] = mirror(s.at[0], s.at[1]);
          const node = new THREE.Group();
          node.position.set(x, 0, z);
          node.rotation.y = (s.rot || 0) + (side < 0 ? PI : 0);
          node.add(p.root);
          if (s.with) {
            const w = s.with();
            w.root.position.set(s.withAt[0], 0, s.withAt[1]);
            node.add(w.root);
            a.with = w;
            if (s.fact) w.root.userData.fact = s.fact;
          }
          if (s.steam) {
            const st = P.steam({ rate: 0.8 });
            st.root.position.set(s.withAt?.[0] || 0, 0.55, s.withAt?.[1] || 0.4);
            node.add(st.root);
            a.steam = st;
          }
          p.setAction(s.action || 'idle', s.opts || {});
          a.people = [p];
          a.node = node;
        } else {
          // walk or ride: moves along x in its own lane.
          const node = new THREE.Group();
          const dir = s.dir * side;
          const [x, z] = mirror(s.x, s.lane);
          node.position.set(x, 0, z);
          node.rotation.y = dir > 0 ? PI / 2 : -PI / 2;
          a.dir = dir;
          a.people = [];
          if (s.kind === 'walk') {
            const p = person(s, seed++);
            p.setAction(s.action || 'walk');
            node.add(p.root);
            a.people.push(p);
          } else {
            const v = s.make();
            if (s.fact) v.root.userData.fact = s.fact;
            node.add(v.root);
            a.vehicle = v;
            for (const r of s.riders || []) {
              const p = person({ ...r, fact: s.fact }, seed++);
              v[r.slot].add(p.root);
              p.setAction(r.action, { gripL: v.gripL, gripR: v.gripR, footL: v.footL, footR: v.footR, ...(r.opts || {}) });
              a.people.push(p);
            }
            if (s.steam && v.steamAnchor) {
              const st = P.steam({ rate: 0.8 });
              v.steamAnchor.add(st.root);
              a.steam = st;
            }
          }
          a.node = node;
        }
        group.add(a.node);
        actors.push(a);
      }
    }
    for (const a of actors) a.node.scale.setScalar(0.001);
    return { group, actors, born: clock, out: 0 };
  }

  function disposeEra(s) {
    s.group.removeFromParent();
    for (const a of s.actors) {
      a.people?.forEach((p) => p.dispose());
      a.obj?.dispose?.();
      a.vehicle?.dispose?.();
      a.with?.dispose?.();
      a.steam?.dispose?.();
    }
  }

  function applyEraLook(e) {
    for (const h of houses) h.setEra(e, h.index);
    groundMats.road.color.set(ROAD[e.road] || ROAD.asphalt);
    groundMats.pave.color.set(PAVE[e.road] || PAVE.asphalt);
    lines.visible = e.road === 'asphalt';
  }

  function setEra(index, { instant = false } = {}) {
    era = ERAS[index];
    applyEraLook(era);
    if (leaving) disposeEra(leaving);
    leaving = current;
    if (leaving) leaving.out = clock;
    current = buildEra(era);
    root.add(current.group);
    if (instant && leaving) {
      disposeEra(leaving);
      leaving = null;
    }
  }

  // Arrivals ease out over 0.6 s; exits take 0.3 s (about half).
  function update(dt, t) {
    clock += dt;
    // Houses rise out of the ground during the grow-in, one after another.
    houses.forEach((h, i) => {
      const k = easeOut(clamp01((growT - i * 0.06) / 0.45));
      h.root.scale.set(1, Math.max(0.001, k), 1);
    });
    const peopleGate = clamp01((growT - 0.45) / 0.55);
    for (const s of [current, leaving]) {
      if (!s) continue;
      const exiting = s === leaving;
      for (const a of s.actors) {
        let vis;
        if (exiting) vis = 1 - clamp01((clock - s.out) / 0.3);
        else vis = easeOut(clamp01((clock - s.born - a.delay) / 0.6)) * clamp01(peopleGate * 1.5 - a.delay);
        const sp = a.spec;
        let speed = 0;
        if (sp.kind === 'walk' || sp.kind === 'ride') {
          speed = sp.speed;
          a.node.position.x += a.dir * speed * dt;
          if (a.dir > 0 && a.node.position.x > half) a.node.position.x = -half;
          if (a.dir < 0 && a.node.position.x < -half) a.node.position.x = half;
          // Fade at the street ends instead of popping in and out.
          vis *= clamp01((half - Math.abs(a.node.position.x)) / 1.2);
        }
        a.node.scale.setScalar(Math.max(0.001, vis));
        a.node.visible = vis > 0.002;
        for (const p of a.people || []) p.update(dt, t, speed);
        a.vehicle?.update(dt, t, speed);
        a.obj?.update?.(dt, t);
        a.with?.update?.(dt, t);
        a.steam?.update?.(dt, t);
      }
    }
    if (leaving && clock - leaving.out > 0.35) {
      disposeEra(leaving);
      leaving = null;
    }
  }

  // The first tagged ancestor of whatever a ray hits.
  function pick(raycaster) {
    const hits = raycaster.intersectObject(root, true);
    for (const h of hits) {
      let o = h.object;
      while (o && o !== root) {
        if (o.userData.fact) return { kind: 'fact', key: o.userData.fact };
        o = o.parent;
      }
    }
    return null;
  }

  setEra(eraIndex, { instant: true });

  return {
    root,
    get era() {
      return era;
    },
    setEra,
    grow(t) {
      growT = clamp01(t);
    },
    update,
    pick,
    // Walk-mode bounds: stay on the pavements and the road, out of the yards.
    walkable: { minX: -half + 1, maxX: half - 1, minZ: YARD_D + 0.3, maxZ: walk ? FAR_KERB_Z + PAVE_D - 0.3 : KERB_Z + ROAD_W },
    dispose() {
      if (current) disposeEra(current);
      if (leaving) disposeEra(leaving);
      houses.forEach((h) => h.dispose());
      root.removeFromParent();
    },
  };
}
