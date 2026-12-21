// People of Koon Seng Road: friendly toy-town figures on a procedural rig.
//
// Each person is a tree of Groups pivoting at the joints (hips > spine >
// chest > neck > head, chest > shoulders > arms, hips > legs), dressed with
// smooth lathe/sphere meshes in the shared toon materials. Actions write a
// flat pose array; the legs and the hands that hold things are placed with
// two-bone IK, so planted feet stay planted and walking feet move backwards
// at exactly the root speed (no sliding). Switching action crossfades poses.
//
// Clothing follows the attire research (Roots.gov.sg, BiblioAsia, Peranakan
// Association magazine): 1930s young Nyonyas in hip-length pale voile kebaya
// over vivid batik with short permed hair, grandmothers in the calf-length
// baju panjang with a three-brooch kerosang and a high sanggul held by two
// knobbed pins and a flower pin, Babas in Western suits with boaters or a
// white baju lokchuan, rickshaw pullers in coolie-blue shorts, a shirt and a
// straw hat; 1950s-60s embroidered kebaya sulam in strong colours, samfu,
// trishaw riders in blue with a numbered arm badge; 2020s tourists, joggers
// and e-bike delivery riders. Anything not in a source is marked [design guess].
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { toon, flat, blobShadow, canvasTexture } from './toon.js';

const PI = Math.PI;
const TAU = PI * 2;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (x) => {
  const k = clamp(x);
  return k * k * (3 - 2 * k);
};
const mix = (a, b, k) => a + (b - a) * k;
const FADE = 0.25;
// Actions that leave the left hand free to carry a basket or tingkat.
const FREE_HANDS = new Set(['idle', 'walk', 'wave']);

// ---------------------------------------------------------------------------
// Geometry kit. Every geometry is cached by its dimensions, so twenty people
// share a handful of buffers.

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function xf(g, { at, rot, scale } = {}) {
  if (!at && !rot && !scale) return g;
  _q.setFromEuler(_e.set(...(rot || [0, 0, 0])));
  _s.set(...(scale || [1, 1, 1]));
  return g.applyMatrix4(_m.compose(_p.set(...(at || [0, 0, 0])), _q, _s));
}
const geoCache = new Map();
const cached = (key, make) => {
  let g = geoCache.get(key);
  if (!g) geoCache.set(key, (g = make()));
  return g;
};
const key = (...a) => a.map((x) => (typeof x === 'number' ? x.toFixed(3) : String(x))).join(':');
const sphere = (r, w, h, o) => xf(new THREE.SphereGeometry(r, w, h), o);
const lathe = (pts, seg, o) => xf(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg), o);
const cyl = (r0, r1, h, seg, o) => xf(new THREE.CylinderGeometry(r0, r1, h, seg), o);
const rbox = (w, h, d, r, o) => xf(new RoundedBoxGeometry(w, h, d, 1, r), o);
const torus = (R, t, rs, ts, arc, o) => xf(new THREE.TorusGeometry(R, t, rs, ts, arc), o);
const merge = (list) => mergeGeometries(list, false);

// Tapered capsule hanging from its pivot (y = 0) to y = -len.
function limbGeo(r0, r1, len, seg = 7) {
  return cached(key('limb', r0, r1, len, seg), () => lathe([[0, -len - r1], [r1 * 0.72, -len - r1 * 0.7], [r1, -len], [r0, 0], [r0 * 0.72, r0 * 0.7], [0, r0]], seg));
}

// ---------------------------------------------------------------------------
// Materials and procedural textures (cached).

const texCache = new Map();
const tex = (k, draw, w, h, o) => {
  let t = texCache.get(k);
  if (!t) texCache.set(k, (t = canvasTexture(draw, w, h, o)));
  return t;
};
const shade = (c, k) => `#${new THREE.Color(c).lerp(new THREE.Color(k > 0 ? '#ffffff' : '#000000'), Math.abs(k)).getHexString()}`;
const matCache = new Map();
const memo = (k, make) => {
  let m = matCache.get(k);
  if (!m) matCache.set(k, (m = make()));
  return m;
};
const plain = (c) => toon(c, { outline: false });
const EYE = '#2A2024';
const GOLD = '#D9B04C';

function batikTex(bg, c1, c2) {
  return tex(`batik:${bg}:${c1}:${c2}`, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Diagonal parang-like bands with scattered flowers: the 1930s German
    // dyes made batik vivid (Roots, Peranakan fashion and its sources).
    ctx.strokeStyle = c2;
    ctx.lineWidth = 4;
    for (let i = -h; i < w + h; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, h);
      ctx.lineTo(i + h, 0);
      ctx.stroke();
    }
    for (let y = 16; y < h; y += 32) {
      for (let x = ((y - 16) / 32) % 2 ? 0 : 16; x < w + 16; x += 32) {
        ctx.fillStyle = c1;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * TAU;
          ctx.beginPath();
          ctx.ellipse(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 5, 3.2, a, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, TAU);
        ctx.fill();
      }
    }
  }, 128, 128, { repeat: [3, 2] });
}

function floralTex(bg, c1, c2) {
  return tex(`floral:${bg}:${c1}:${c2}`, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const f = (x, y, r, c) => {
      ctx.fillStyle = c;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.8, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#FFF4D8';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.6, 0, TAU);
      ctx.fill();
    };
    for (let i = 0; i < 10; i++) f((i * 53) % w, (i * 37 + 11) % h, 4.5, i % 2 ? c1 : c2);
  }, 64, 64, { repeat: [4, 3] });
}

// Shoes: sphere UVs put the toe at u = 0.25 and the sole at the bottom rows.
function shoeTex(kind, upper, sole, accent) {
  return tex(`shoe:${kind}:${upper}:${sole}:${accent}`, (ctx, w, h) => {
    ctx.fillStyle = upper;
    ctx.fillRect(0, 0, w, h);
    if (kind === 'kasut') {
      // Kasut manek: beaded uppers over the toes (Roots 1004872).
      ctx.fillStyle = accent;
      ctx.fillRect(w * 0.12, h * 0.18, w * 0.26, h * 0.5);
      ctx.fillStyle = '#FFF2D6';
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) ctx.fillRect(w * (0.14 + i * 0.06), h * (0.24 + j * 0.13), 3, 3);
    } else if (kind === 'slipper') {
      ctx.fillStyle = accent;
      ctx.fillRect(w * 0.13, h * 0.3, w * 0.24, h * 0.14);
    } else if (kind === 'sneaker') {
      ctx.fillStyle = accent;
      ctx.fillRect(0, h * 0.5, w, h * 0.1);
    }
    ctx.fillStyle = sole;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
  }, 32, 16);
}

function badgeTex(num) {
  return tex(`badge:${num}`, (ctx, w, h) => {
    ctx.fillStyle = '#F4F1EA';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#1E2A44';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(num), w / 2, h / 2 + 1);
  }, 64, 32);
}

function newsTex() {
  return tex('news', (ctx, w, h) => {
    ctx.fillStyle = '#EFE9DA';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3A3536';
    ctx.fillRect(6, 6, w - 12, 9);
    ctx.fillStyle = '#9A9490';
    for (let y = 22; y < h - 4; y += 5) {
      ctx.fillRect(6, y, w / 2 - 9, 2);
      ctx.fillRect(w / 2 + 3, y, w / 2 - 9, 2);
    }
  }, 64, 64);
}

// Chest garments are lathes with evenly spaced rings, so v maps to height:
// v = 0 at the hem, 6/7 at the neck ring. u = 0 (and 1) is the front centre,
// 0.25 the wearer's left side, 0.5 the back.
function chestTex(kind, base, accent, skin) {
  return tex(`chest:${kind}:${base}:${accent}:${skin}`, (ctx, w, h) => {
    const Y = (f) => (1 - (f * 6) / 7) * h; // f = 0 hem .. 1 neck
    const fill = (c) => {
      ctx.fillStyle = c;
    };
    // Shape at both front edges (u near 0 and near 1).
    const front = (draw) => {
      draw((u) => u * w);
      draw((u) => w - u * w);
    };
    const tri = (X, u0, f0, u1, f1, u2, f2) => {
      ctx.beginPath();
      ctx.moveTo(X(u0), Y(f0));
      ctx.lineTo(X(u1), Y(f1));
      ctx.lineTo(X(u2), Y(f2));
      ctx.closePath();
      ctx.fill();
    };
    fill(base);
    ctx.fillRect(0, 0, w, h);
    const dark = shade(base, -0.25);
    const light = shade(base, 0.35);
    if (kind === 'kebaya' || kind === 'tunic') {
      if (kind === 'kebaya') {
        // Sheer voile with lace / embroidered sprays (kebaya renda, sulam).
        fill(light);
        for (let i = 0; i < 40; i++) {
          ctx.beginPath();
          ctx.arc((i * 37) % w, Y(((i * 0.137) % 0.8) + 0.12), 2.2, 0, TAU);
          ctx.fill();
        }
        fill(accent);
        ctx.fillRect(0, Y(0.1), w, h - Y(0.1));
        fill(light);
        for (let x = 0; x < w; x += 10) {
          ctx.beginPath();
          ctx.arc(x + 5, Y(0.1), 4, 0, PI);
          ctx.fill();
        }
      } else {
        // Baju panjang: small woven checks in muted tones.
        fill(dark);
        for (let x = 0; x < w; x += 12) ctx.fillRect(x, 0, 2, h);
        for (let y = 0; y < h; y += 12) ctx.fillRect(0, y, w, 2);
      }
      // Front opening: a V showing the white undershirt, edged with embroidery.
      front((X) => {
        fill('#FBF8F1');
        tri(X, 0, 0.5, 0.075, 1.02, 0, 1.02);
        fill(accent);
        ctx.fillRect(X(0) - (X(0) ? 4 : 0), Y(0.52), 4, Y(0) - Y(0.52));
        ctx.strokeStyle = accent;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(X(0), Y(0.5));
        ctx.lineTo(X(0.08), Y(1.02));
        ctx.stroke();
      });
    } else if (kind === 'suit') {
      front((X) => {
        fill('#FBF8F1');
        tri(X, 0, 0.5, 0.07, 1.02, 0, 1.02);
        ctx.strokeStyle = dark;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(X(0), Y(0.45));
        ctx.lineTo(X(0.075), Y(1.0));
        ctx.stroke();
        fill(accent);
        ctx.fillRect(X(0) - (X(0) ? 4 : 0), Y(0.97), 4, Y(0.56) - Y(0.97));
        fill(dark);
        ctx.fillRect(X(0.1) - 6, Y(0.72), 12, 2);
        ctx.fillRect(X(0.11) - 7, Y(0.28), 14, 2);
        ctx.beginPath();
        ctx.arc(X(0.012), Y(0.36), 2.2, 0, TAU);
        ctx.arc(X(0.012), Y(0.2), 2.2, 0, TAU);
        ctx.fill();
      });
    } else if (kind === 'mandarin' || kind === 'samfu') {
      fill(dark);
      ctx.fillRect(0, Y(1.02), w, Y(0.94) - Y(1.02));
      if (kind === 'mandarin') {
        ctx.fillRect(0, 0, 2, h);
        ctx.fillRect(w - 2, 0, 2, h);
        fill(accent);
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(w - 1, Y(0.18 + i * 0.17), 3, 0, TAU);
          ctx.arc(1, Y(0.18 + i * 0.17), 3, 0, TAU);
          ctx.fill();
        }
      } else {
        // Samfu: side fastening from the collar to the right armpit.
        ctx.strokeStyle = dark;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(w, Y(0.94));
        ctx.quadraticCurveTo(w * 0.9, Y(0.92), w * 0.8, Y(0.72));
        ctx.lineTo(w * 0.78, Y(0.25));
        ctx.stroke();
        fill(accent);
        for (let i = 0; i < 4; i++) ctx.fillRect(w * 0.8 - 6, Y(0.68 - i * 0.13), 12, 3);
        ctx.fillRect(w * 0.92 - 6, Y(0.88), 12, 3);
      }
    } else if (kind === 'singlet' || kind === 'tank') {
      fill(skin);
      ctx.fillRect(0, 0, w, Y(0.84));
      front((X) => tri(X, 0, 0.62, 0.11, 1.02, 0, 1.02));
      ctx.fillRect(w * 0.47, 0, w * 0.06, Y(0.8));
      fill(base);
      const sw = kind === 'tank' ? 0.07 : 0.04;
      for (const u of [0.12, 0.38, 0.62, 0.88]) ctx.fillRect((u - sw / 2) * w, 0, sw * w, Y(0.8));
      if (kind === 'tank') {
        fill(accent);
        ctx.fillRect(w * 0.24, Y(0.8), w * 0.02, Y(0) - Y(0.8));
        ctx.fillRect(w * 0.74, Y(0.8), w * 0.02, Y(0) - Y(0.8));
      }
    } else if (kind === 'shirt' || kind === 'polo' || kind === 'rider' || kind === 'tee' || kind === 'painter' || kind === 'jacket' || kind === 'pinafore') {
      if (kind === 'pinafore') {
        // White blouse above a blue pinafore bib.
        fill('#F6F4EE');
        ctx.fillRect(0, 0, w, Y(0.78));
        ctx.fillRect(w * 0.42, 0, w * 0.16, Y(0.5));
        fill(base);
        for (const u of [0.1, 0.9]) ctx.fillRect((u - 0.035) * w, 0, 0.07 * w, Y(0.78));
        ctx.fillRect(w * 0.36, 0, 0.05 * w, Y(0.55));
        ctx.fillRect(w * 0.59, 0, 0.05 * w, Y(0.55));
      }
      if (kind === 'painter') {
        const spl = ['#E8A7B8', '#8FD4B9', '#F6D27A', '#9CC6EC'];
        for (let i = 0; i < 14; i++) {
          fill(spl[i % 4]);
          ctx.beginPath();
          ctx.arc((i * 47) % w, Y(((i * 0.29) % 0.85) + 0.05), 2 + (i % 3), 0, TAU);
          ctx.fill();
        }
      }
      if (kind === 'jacket') {
        // Reflective band and a zip.
        fill('#D9DEE2');
        ctx.fillRect(0, Y(0.62), w, Y(0.54) - Y(0.62));
        fill(dark);
        ctx.fillRect(0, 0, 2, h);
        ctx.fillRect(w - 2, 0, 2, h);
      }
      if (kind === 'shirt' || kind === 'polo' || kind === 'rider' || kind === 'pinafore') {
        // Collar points either side of the front, placket and buttons.
        const col = kind === 'pinafore' ? '#FFFFFF' : light;
        front((X) => {
          fill(col);
          tri(X, 0, 0.84, 0.09, 1.02, 0.0, 1.02);
          fill(skin);
          tri(X, 0, 0.9, 0.04, 1.02, 0, 1.02);
          if (kind !== 'pinafore') {
            fill(dark);
            ctx.fillRect(X(0) - (X(0) ? 2 : 0), Y(kind === 'polo' ? 0.86 : 0.88), 2, Y(kind === 'polo' ? 0.6 : 0) - Y(0.88));
          }
        });
        if (kind === 'shirt' || kind === 'rider') {
          fill(dark);
          ctx.fillRect(w * 0.06, Y(0.72), w * 0.07, 2);
          ctx.fillRect(w * 0.06, Y(0.72), 2, Y(0.6) - Y(0.72));
          ctx.fillRect(w * 0.13, Y(0.72), 2, Y(0.6) - Y(0.72));
          ctx.fillRect(w * 0.06, Y(0.6), w * 0.07, 2);
        }
      }
      if (kind === 'tee' || kind === 'painter') {
        fill(accent);
        ctx.fillRect(0, Y(1.02), w, Y(0.95) - Y(1.02));
        fill(skin);
        front((X) => tri(X, 0, 0.92, 0.05, 1.02, 0, 1.02));
      }
    } else if (kind === 'floral') {
      const f = (x, y, r, c) => {
        fill(c);
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * TAU;
          ctx.beginPath();
          ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.8, 0, TAU);
          ctx.fill();
        }
      };
      for (let i = 0; i < 26; i++) f((i * 41) % w, (i * 29 + 7) % h, 3.5, i % 2 ? accent : light);
      fill(skin);
      front((X) => tri(X, 0, 0.86, 0.07, 1.02, 0, 1.02));
    }
  }, 128, 128);
}

// ---------------------------------------------------------------------------
// Presets. Heights in metres; colours are { top, bottom, accent, pattern? }.
// fact: the FACTS key a tap opens. action: what showcase() has them do.

const SKIN = ['#F1C7A5', '#E5B48F', '#D49F78', '#C08A62', '#A8744F'];
const HAIR = '#2A1D1A';
const GREY = '#A7A19A';

export const PRESETS = {
  // 1930s
  nyonya1930s: { name: 'Young Nyonya, 1930s', height: 1.56, build: 'f', skin: SKIN[0], hair: 'perm', outfit: 'kebaya', colours: { top: '#F6EFE2', bottom: '#B8323A', accent: '#E9C6CF', pattern: '#2F6E5B' }, props: ['basket'], action: 'walk', fact: 'tingkat' },
  nyonyaElder1930s: { name: 'Grandmother Nyonya, 1930s', height: 1.5, build: 'f', skin: SKIN[1], hair: 'elder-bun', outfit: 'baju-panjang', colours: { top: '#5E7392', bottom: '#7A4B2A', accent: '#C99A5B', pattern: '#E7D3A4' }, action: 'fan', fact: 'steam' },
  baba1930s: { name: 'Baba, 1930s', height: 1.7, build: 'm', skin: SKIN[1], hair: 'side-part', headwear: 'boater', outfit: 'suit', colours: { top: '#F1EADB', bottom: '#F1EADB', accent: '#3A3550' }, action: 'read', fact: 'tokpanjang' },
  // Baju lokchuan: a white jacket worn open over a Western collar (Peranakan
  // Association magazine); shown buttoned here as the closed baju tutop.
  babaLokchuan1930s: { name: 'Baba in a baju tutop, 1930s', height: 1.68, build: 'm', skin: SKIN[2], hair: 'side-part', headwear: 'fedora', outfit: 'baba-jacket', colours: { top: '#F7F4EC', bottom: '#2F2B33', accent: '#D9B04C' }, action: 'talk', fact: 'tokpanjang' },
  // Coolie-blue shorts, a shirt (required by law), straw hat, sandals.
  rickshawPuller1930s: { name: 'Rickshaw puller, 1930s', height: 1.63, build: 'm', skin: SKIN[4], hair: 'crop', headwear: 'conical', outfit: 'shirt-shorts', colours: { top: '#DCD3BE', bottom: '#26354F', accent: '#7A5A3A' }, action: 'pull', fact: 'trishaw' },
  // Pole hawker with two baskets (CurioCity, Katong resident's memory).
  // Singlet, shorts and towel are a [design guess]: no source describes them.
  kuehSeller: { name: 'Kueh seller with a shoulder pole', height: 1.6, build: 'm', skin: SKIN[3], hair: 'crop', headwear: 'conical', outfit: 'singlet-shorts', colours: { top: '#F4F1EA', bottom: '#3B3F4A', accent: '#E8DFC6' }, action: 'carry-pole', fact: 'hawker' },
  // 1950s-60s
  hawker1960s: { name: 'Hawker, 1960s', height: 1.66, build: 'm', skin: SKIN[2], hair: 'side-part', outfit: 'singlet-shorts', colours: { top: '#F7F5EF', bottom: '#4A4F5C', accent: '#EDE6D2' }, action: 'stir', fact: 'hawker' },
  tokTokBoy1960s: { name: 'Tok-tok boy, 1960s', height: 1.32, build: 'm', skin: SKIN[3], hair: 'crop', outfit: 'singlet-shorts', colours: { top: '#F4F1EA', bottom: '#2F4A6B', accent: '#E8DFC6' }, action: 'clap-tok', fact: 'toktok' },
  // Blue clothing (required from 1949) and a numbered arm badge (from 1946).
  trishawRider1960s: { name: 'Trishaw rider, 1960s', height: 1.64, build: 'm', skin: SKIN[4], hair: 'crop', outfit: 'rider', colours: { top: '#3D6496', bottom: '#2A4670', accent: '#F4F1EA' }, badge: 1047, action: 'pedal', fact: 'trishaw' },
  // Post-war kebaya sulam in royal blue over a contrasting sarong, chignon.
  nyonya1960s: { name: 'Nyonya, 1960s', height: 1.58, build: 'f', skin: SKIN[0], hair: 'chignon', outfit: 'kebaya', colours: { top: '#2E5BB8', bottom: '#E07A3A', accent: '#F5F2FF', pattern: '#7A2E5E' }, props: ['tingkat'], action: 'walk', fact: 'tingkat' },
  samfuAuntie1960s: { name: 'Auntie in a samfu, 1960s', height: 1.55, build: 'f', skin: SKIN[2], hair: 'chignon', outfit: 'samfu', colours: { top: '#8A5FB0', bottom: '#2F2B33', accent: '#F2D07A' }, action: 'sweep', fact: 'kuehchang' },
  malayUncle1960s: { name: 'Malay uncle, 1960s', height: 1.66, build: 'm', skin: SKIN[3], hair: 'crop', headwear: 'songkok', outfit: 'baju-melayu', colours: { top: '#E9E4D4', bottom: '#5B6E8C', accent: '#8C2F3F' }, action: 'wave', fact: 'kuehchang' },
  // School uniform colours before the 1980s are not recorded; white and blue
  // follow the CHIJ blouse-and-pinafore and are a [design guess] for the date.
  schoolGirl1960s: { name: 'Schoolgirl, 1960s', height: 1.26, build: 'f', skin: SKIN[1], hair: 'pigtails', outfit: 'school-girl', colours: { top: '#3E62A8', bottom: '#3E62A8', accent: '#F6F4EE' }, action: 'five-stones', fact: 'play' },
  schoolBoy1960s: { name: 'Schoolboy, 1960s', height: 1.3, build: 'm', skin: SKIN[2], hair: 'crop', outfit: 'school-boy', colours: { top: '#F6F4EE', bottom: '#2B3A66', accent: '#F6F4EE' }, action: 'chapteh', fact: 'play' },
  kid1960s: { name: 'Kid, 1960s', height: 1.12, build: 'm', skin: SKIN[3], hair: 'crop', outfit: 'singlet-shorts', colours: { top: '#F4F1EA', bottom: '#8C3B3B', accent: '#F4F1EA' }, action: 'run', fact: 'play' },
  // 1980s
  uncle1980s: { name: 'Uncle, 1980s', height: 1.68, build: 'm', skin: SKIN[2], hair: 'side-part', outfit: 'shirt-slacks', colours: { top: '#9CC0DE', bottom: '#5A5048', accent: '#2F2B33' }, action: 'talk', fact: 'tolet' },
  auntie1980s: { name: 'Auntie, 1980s', height: 1.57, build: 'f', skin: SKIN[1], hair: 'perm', outfit: 'dress', colours: { top: '#D9677A', bottom: '#D9677A', accent: '#F6D27A', pattern: '#FFFFFF' }, props: ['basket'], action: 'walk', fact: 'tolet' },
  mover1980s: { name: 'Mover, 1980s', height: 1.7, build: 'm', skin: SKIN[4], hair: 'crop', outfit: 'tee-shorts', colours: { top: '#E7B34A', bottom: '#3B4A5C', accent: '#FFFFFF' }, action: 'carry', fact: 'moving' },
  // 1990s
  painter1990s: { name: 'Restorer, 1990s', height: 1.7, build: 'm', skin: SKIN[3], hair: 'crop', headwear: 'cap', outfit: 'painter', colours: { top: '#F6F4EE', bottom: '#C9C2B2', accent: '#6CB7A0' }, action: 'paint', fact: 'restore' },
  local1990s: { name: 'Local, 1990s', height: 1.63, build: 'f', skin: SKIN[0], hair: 'bob', outfit: 'polo-jeans', colours: { top: '#6CB7A0', bottom: '#3E5C8C', accent: '#FFFFFF' }, action: 'walk', fact: 'restore' },
  kid1990s: { name: 'Kid, 1990s', height: 1.15, build: 'f', skin: SKIN[1], hair: 'pigtails', outfit: 'tee-shorts', colours: { top: '#F4A5C4', bottom: '#3E5C8C', accent: '#FFE07A' }, action: 'wave', fact: 'play' },
  // 2020s
  tourist2020s: { name: 'Tourist, 2020s', height: 1.7, build: 'f', skin: SKIN[0], hair: 'long', headwear: 'sunhat', outfit: 'tourist', colours: { top: '#F7AE88', bottom: '#D8CBB0', accent: '#2E7D74' }, props: ['camera'], action: 'photo', fact: 'tourists' },
  local2020s: { name: 'Local, 2020s', height: 1.66, build: 'm', skin: SKIN[2], hair: 'side-part', outfit: 'tee-shorts', colours: { top: '#3B6FB6', bottom: '#2F2B33', accent: '#FFFFFF' }, props: ['phone'], action: 'walk', fact: 'tourists' },
  deliveryRider2020s: { name: 'Delivery rider, 2020s', height: 1.7, build: 'm', skin: SKIN[3], hair: 'crop', headwear: 'helmet', outfit: 'delivery', colours: { top: '#2FA36B', bottom: '#2F2B33', accent: '#2FA36B' }, action: 'walk', fact: 'tourists' },
  jogger2020s: { name: 'Jogger, 2020s', height: 1.68, build: 'f', skin: SKIN[1], hair: 'long', outfit: 'jogger', colours: { top: '#E25C7A', bottom: '#2F2B33', accent: '#FFFFFF' }, action: 'run', speed: 2.6, fact: 'tourists' },
};

// ---------------------------------------------------------------------------
// Body dimensions from height. Head is about 1/6 of an adult's height
// (slightly big and friendly) and relatively bigger on children.

function dims(spec) {
  const H = spec.height;
  const child = H < 1.4;
  const fem = spec.build === 'f';
  const hs = H / 1.65;
  const ws = (child ? H / 1.45 : hs) * (fem ? (child ? 0.95 : 0.9) : 1);
  const headH = child ? H / 4.6 : H / 6;
  const Rh = headH / 2.12;
  const hipY = H * (child ? 0.47 : 0.515);
  const hipJ = 0.03 * hs;
  const ankleH = 0.072 * hs;
  const legL = (hipY - hipJ - ankleH) / 0.985;
  const headPivot = H - 1.86 * Rh;
  const neckLen = (child ? 0.04 : 0.055) * hs;
  const neckPivot = headPivot - neckLen;
  const spineY = 0.03 * hs;
  const waist = (child ? 0.08 : 0.11) * hs;
  const T = neckPivot - (hipY + spineY + waist);
  const shW = (child ? 0.15 : fem ? 0.165 : 0.178) * ws;
  return {
    H, child, fem, hs, ws, headH, Rh, hipY, hipJ, ankleH, legL,
    thigh: legL * 0.5,
    shin: legL * 0.5,
    hipX: 0.083 * ws,
    headPivot, neckLen, neckPivot, spineY, waist, T, shW,
    shX: shW - 0.03 * ws,
    shY: T - 0.06 * hs,
    upper: H * (child ? 0.165 : 0.17),
    fore: H * (child ? 0.135 : 0.14),
    handR: 0.04 * ws * (child ? 1.1 : 1),
    footL: 0.115 * ws,
    // The ankle's height above the ground with the foot flat: the sole (the
    // bottom of the foot ellipsoid) is 0.006 w below the ankle-height plane.
    sole: ankleH + 0.006 * ws,
    eyeY: 0.8 * Rh + (child ? -0.02 : 0.045) * Rh,
  };
}

// ---------------------------------------------------------------------------
// Pose channels. Arms and legs hold raw Euler XYZ angles of the joints.

const HX = 0, HY = 1, HZ = 2, HRX = 3, HRY = 4, HRZ = 5;
const SX = 6, SY = 7, SZ = 8, CX = 9, CY = 10, CZ = 11;
const NX = 12, NY = 13, DX = 14, DY = 15, DZ = 16;
const ARM = [17, 23]; // [upper x, y, z, elbow, wrist x, wrist z]
const LEG = [29, 36]; // [thigh x, y, z, knee, foot x, y, z]
const NCH = 43;

// Authored arm: flex forward, abduct outward, elbow bend (radians).
function arm(P, side, flex, abd, elbow, twist = 0) {
  const b = ARM[side];
  const sg = side ? -1 : 1;
  P[b] = -flex;
  P[b + 1] = twist * sg;
  P[b + 2] = abd * sg;
  P[b + 3] = elbow;
  P[b + 4] = 0;
  P[b + 5] = 0;
}

// ---------------------------------------------------------------------------
// Two-bone IK. Scratch objects are module level: no allocation per frame.

const ik = {
  m: new THREE.Matrix4(),
  mA: new THREE.Matrix4(),
  mB: new THREE.Matrix4(),
  inv: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  qH: new THREE.Quaternion(),
  qT: new THREE.Quaternion(),
  qK: new THREE.Quaternion(),
  qD: new THREE.Quaternion(),
  e: new THREE.Euler(),
  t: new THREE.Vector3(),
  h: new THREE.Vector3(),
  u: new THREE.Vector3(),
  w: new THREE.Vector3(),
  d1: new THREE.Vector3(),
  x: new THREE.Vector3(),
  y: new THREE.Vector3(),
  z: new THREE.Vector3(),
  p: new THREE.Vector3(),
  one: new THREE.Vector3(1, 1, 1),
  X: new THREE.Vector3(1, 0, 0),
};

// Solve a limb whose pivot is at the origin of t's frame. Writes the upper
// segment's Euler into P[b..b+2] and returns the middle joint angle.
// hint: direction the middle joint should point (elbow back, knee forward).
// leg: the lower segment flexes towards local -z (knee) instead of +z (elbow).
function solve(P, b, t, a, c, hint, leg) {
  const D = clamp(t.length(), Math.abs(a - c) + 1e-4, (a + c) * 0.9995);
  const u = ik.u.copy(t).normalize();
  const w = ik.w.copy(hint).addScaledVector(u, -hint.dot(u));
  if (w.lengthSq() < 1e-8) w.set(0, 0, 1).addScaledVector(u, -u.z);
  w.normalize();
  const cosA = clamp((a * a + D * D - c * c) / (2 * a * D), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  const d1 = ik.d1.copy(u).multiplyScalar(cosA).addScaledVector(w, sinA);
  // e = perpendicular of w against d1; the lower segment deviates towards -e.
  const z = ik.z.copy(w).addScaledVector(d1, -w.dot(d1)).normalize();
  if (!leg) z.negate();
  const y = ik.y.copy(d1).negate();
  const x = ik.x.crossVectors(y, z);
  ik.m.makeBasis(x, y, z);
  ik.e.setFromRotationMatrix(ik.m, 'XYZ');
  P[b] = ik.e.x;
  P[b + 1] = ik.e.y;
  P[b + 2] = ik.e.z;
  return PI - Math.acos(clamp((a * a + c * c - D * D) / (2 * a * c), -1, 1));
}

// ---------------------------------------------------------------------------
// Props held or carried. Built once per kind; every person gets its own
// Object3D wrapping the shared geometry.

const PROPS = {
  pestle: () => [['#8C8780', lathe([[0, -0.2], [0.022, -0.19], [0.026, -0.12], [0.02, 0.0], [0, 0.01]], 7)]],
  spatula: () => [['#7A5A3A', cyl(0.009, 0.009, 0.3, 5, { at: [0, 0.12, 0] })], ['#B9BBBD', rbox(0.08, 0.008, 0.07, 0.003, { at: [0, -0.04, 0.0] })]],
  fan: () => [['#C9A86A', sphere(1, 10, 6, { scale: [0.12, 0.01, 0.13], at: [0, 0, 0.13] })], ['#8A6A45', cyl(0.008, 0.008, 0.14, 5, { rot: [PI / 2, 0, 0], at: [0, 0, 0.02] })]],
  // One page of an open newspaper, from the fold (x = 0) out to x = NEWS.w.
  page: () => [['news', xf(new THREE.BoxGeometry(0.19, 0.27, 0.005), { at: [0.095, 0, 0] })]],
  phone: () => [['#2B2A30', rbox(0.072, 0.145, 0.012, 0.005)]],
  camera: () => [['#2B2A30', rbox(0.13, 0.08, 0.06, 0.012)], ['#5A5A62', cyl(0.025, 0.028, 0.05, 10, { rot: [PI / 2, 0, 0], at: [0.02, 0, 0.05] })]],
  tingkat: () => [
    ['#3E8F7A', cyl(0.085, 0.085, 0.07, 9, { at: [0, -0.33, 0] }), cyl(0.085, 0.085, 0.07, 9, { at: [0, -0.19, 0] })],
    ['#E7A9B8', cyl(0.085, 0.085, 0.07, 9, { at: [0, -0.26, 0] }), cyl(0.088, 0.088, 0.02, 9, { at: [0, -0.145, 0] })],
    ['#C8C6C0', torus(0.06, 0.006, 3, 6, PI, { at: [0, -0.13, 0], rot: [0, PI / 2, 0] })],
  ],
  basket: () => [['#B8894F', lathe([[0, -0.24], [0.1, -0.23], [0.15, -0.16], [0.16, -0.08], [0.15, -0.08]], 9)], ['#8A6236', torus(0.15, 0.01, 3, 6, PI, { rot: [0, PI / 2, 0], at: [0, -0.08, 0] })]],
  pole: () => [
    ['#C9A86A', cyl(0.018, 0.018, 1.7, 6, { rot: [PI / 2, 0, 0] })],
    ['#B8894F', lathe([[0, -0.62], [0.13, -0.6], [0.19, -0.48], [0.2, -0.4], [0.18, -0.4]], 8, { at: [0, 0, 0.72] }), lathe([[0, -0.62], [0.13, -0.6], [0.19, -0.48], [0.2, -0.4], [0.18, -0.4]], 8, { at: [0, 0, -0.72] }), ...[-0.72, 0.72].flatMap((z) => [-1, 1].map((sx) => xf(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 3, 1, true), { at: [sx * 0.09, -0.2, z], rot: [0, 0, sx * 0.22] })))],
    ['#E7D3A4', sphere(1, 8, 4, { scale: [0.17, 0.07, 0.17], at: [0, -0.4, 0.72] }), sphere(1, 8, 4, { scale: [0.17, 0.07, 0.17], at: [0, -0.4, -0.72] })],
  ],
  chapteh: () => [['#C8423A', cyl(0.018, 0.018, 0.012, 8)], ['#F2C14E', lathe([[0.012, 0.006], [0.03, 0.05], [0.04, 0.075], [0.0, 0.07]], 8)]],
  tube: () => [['#C9B26A', cyl(0.025, 0.025, 0.2, 8)]],
  stick: () => [['#8A6A45', cyl(0.009, 0.009, 0.2, 5, { at: [0, -0.06, 0] })]],
  broom: () => [['#8A6A45', cyl(0.012, 0.012, 1.2, 5, { at: [0, 0.6, 0] })], ['#D8C38E', lathe([[0, -0.02], [0.13, 0.0], [0.05, 0.22], [0.012, 0.32], [0, 0.32]], 8)]],
  roller: () => [['#B0ABA3', cyl(0.012, 0.012, 1.8, 5, { at: [0, -0.9, 0] })], ['#6CB7A0', cyl(0.035, 0.035, 0.22, 10, { rot: [0, 0, PI / 2], at: [0, 0.04, 0] })]],
  box: () => [['#C99A64', rbox(0.42, 0.3, 0.32, 0.02)]],
  umbrella: () => [['#C8423A', lathe([[0, 0.02], [0.47, -0.06], [0.48, -0.05], [0.3, 0.02], [0, 0.12]], 12, { at: [0, 0.75, 0] })], ['#6E4428', cyl(0.008, 0.008, 0.8, 5, { at: [0, 0.4, 0] })]],
  stone: () => [['#E25C7A', sphere(0.02, 6, 4)]],
  stones: () => [['#3B6FB6', sphere(0.02, 6, 4, { at: [0.06, 0.02, 0.02] }), sphere(0.02, 6, 4, { at: [-0.05, 0.02, 0.05] })], ['#F2C14E', sphere(0.02, 6, 4, { at: [0.0, 0.02, -0.05] }), sphere(0.02, 6, 4, { at: [0.1, 0.02, -0.04] })]],
  bag: () => [['#2FA36B', rbox(0.4, 0.4, 0.22, 0.03)]],
};

// A fresh held prop by name (see PROPS), e.g. for attach('handR', prop('umbrella')).
export function prop(name) {
  return makeProp(name);
}

function makeProp(name) {
  if (name === 'newspaper') return makeNewspaper();
  const parts = cached(`prop:${name}`, () => {
    const out = new Map();
    for (const [c, ...gs] of PROPS[name]()) out.set(c, gs.length > 1 ? merge(gs) : gs[0]);
    return out;
  });
  const g = new THREE.Group();
  g.name = name;
  for (const [c, geo] of parts) {
    const mat = c === 'news' ? toon('#FFFFFF', { map: newsTex() }) : toon(c);
    g.add(new THREE.Mesh(geo, mat));
  }
  return g;
}

// An open broadsheet: two pages in a shallow V that opens towards the reader,
// and a third leaf that only shows while a page is being turned over.
// Frame: fold along y, the reader on the -z side.
const NEWS = { w: 0.19, open: 0.12 };
function makeNewspaper() {
  const g = new THREE.Group();
  g.name = 'newspaper';
  const pageL = makeProp('page');
  pageL.rotation.y = NEWS.open;
  const pageR = makeProp('page');
  pageR.rotation.y = PI - NEWS.open;
  const leaf = makeProp('page');
  leaf.name = 'leaf';
  leaf.visible = false;
  // A hair towards the reader, so it never shares a plane with the pages.
  leaf.position.z = -0.006;
  g.add(pageL, pageR, leaf);
  for (const pg of g.children) pg.userData.tool = true;
  return g;
}

// ---------------------------------------------------------------------------
// Outfit: which material each body part wears, plus skirts and extras.

function outfitLook(spec) {
  const { top, bottom, accent } = spec.colours;
  const pattern = spec.colours.pattern || shade(accent, -0.3);
  const skin = spec.skin;
  const S = toon(skin);
  const L = {
    chest: 'shirt',
    chestMat: null,
    upper: toon(top),
    fore: S,
    thigh: toon(bottom),
    shin: toon(bottom),
    pelvis: toon(bottom),
    foot: toon('#FFFFFF', { map: shoeTex('shoe', '#3A2E2A', '#241C1A', '#3A2E2A') }),
    sleeve: 1, // upper sleeve radius factor
    trouser: 1,
    skirt: null, // { len: 'ankle' | 'knee', mat, flare }
    over: null, // knee-length tunic layer
    extras: [], // [bone, color | material, geometry]
  };
  const chest = (kind, base = top) => {
    L.chest = kind;
    L.chestMat = toon('#FFFFFF', { map: chestTex(kind, base, accent, skin) });
  };
  const slip = (c = '#3A2E2A') => toon('#FFFFFF', { map: shoeTex('slipper', skin, '#3B3434', c) });
  switch (spec.outfit) {
    case 'kebaya': {
      chest('kebaya');
      L.fore = L.upper;
      L.skirt = { len: 'ankle', mat: toon('#FFFFFF', { map: batikTex(bottom, pattern, shade(bottom, 0.35)) }) };
      L.pelvis = toon(bottom);
      L.foot = toon('#FFFFFF', { map: shoeTex('kasut', '#2B2B4A', '#5A3B2B', '#E05A7A') });
      L.extras.push(['kerosang', GOLD]);
      break;
    }
    case 'baju-panjang': {
      chest('tunic');
      L.fore = L.upper;
      L.skirt = { len: 'ankle', mat: toon('#FFFFFF', { map: batikTex(bottom, pattern, shade(bottom, -0.25)) }) };
      L.over = toon(top);
      L.pelvis = toon(top);
      L.foot = toon('#FFFFFF', { map: shoeTex('kasut', '#3A2436', '#5A3B2B', '#E8C35A') });
      L.extras.push(['kerosang', GOLD]);
      break;
    }
    case 'suit':
      chest('suit');
      L.fore = L.upper;
      L.foot = toon('#FFFFFF', { map: shoeTex('shoe', '#5A3B2B', '#2B211E', '#5A3B2B') });
      break;
    case 'baba-jacket':
      chest('mandarin');
      L.fore = L.upper;
      L.foot = toon('#FFFFFF', { map: shoeTex('shoe', '#2B2426', '#1E1A1B', '#2B2426') });
      break;
    case 'singlet-shorts':
      chest('singlet');
      L.upper = S;
      L.shin = S;
      L.foot = slip();
      if (spec.height >= 1.4) L.extras.push(['towel', accent]);
      break;
    case 'shirt-shorts':
      chest('shirt');
      L.shin = S;
      L.foot = slip('#6B5A3A');
      break;
    case 'rider':
      chest('rider');
      L.shin = S;
      L.foot = slip('#3B3434');
      L.extras.push(['badge', spec.badge || 1047]);
      break;
    case 'samfu':
      chest('samfu');
      L.trouser = 1.25;
      L.shin = toon(bottom);
      L.foot = slip('#8A2F3F');
      break;
    case 'baju-melayu':
      chest('mandarin');
      L.fore = L.upper;
      L.skirt = { len: 'knee', mat: toon('#FFFFFF', { map: batikTex(bottom, accent, shade(bottom, -0.3)) }), flare: 1.05 };
      L.thigh = toon(top);
      L.shin = toon(top);
      L.trouser = 1.15;
      L.foot = slip('#2B2426');
      break;
    case 'school-boy':
      chest('shirt');
      L.shin = toon('#F6F4EE');
      L.foot = toon('#FFFFFF', { map: shoeTex('sneaker', '#F2F0EA', '#CFC9BC', '#F2F0EA') });
      break;
    case 'school-girl':
      chest('pinafore');
      L.upper = toon('#F6F4EE');
      L.skirt = { len: 'knee', mat: toon(bottom), flare: 1.35 };
      L.thigh = S;
      L.shin = S;
      L.foot = toon('#FFFFFF', { map: shoeTex('sneaker', '#F2F0EA', '#CFC9BC', '#F2F0EA') });
      break;
    case 'shirt-slacks':
      chest('shirt');
      break;
    case 'dress':
      chest('floral', top);
      L.skirt = { len: 'knee', mat: toon('#FFFFFF', { map: floralTex(top, accent, shade(top, 0.4)) }), flare: 1.4 };
      L.thigh = S;
      L.shin = S;
      L.pelvis = toon(top);
      L.foot = toon('#FFFFFF', { map: shoeTex('shoe', '#C9A27A', '#7A5A3A', '#C9A27A') });
      break;
    case 'polo-jeans':
      chest('polo');
      L.foot = toon('#FFFFFF', { map: shoeTex('sneaker', '#F2F0EA', '#DAD5CA', accent) });
      break;
    case 'tee-shorts':
      chest('tee');
      L.shin = S;
      L.foot = toon('#FFFFFF', { map: shoeTex('sneaker', '#F2F0EA', '#DAD5CA', top) });
      break;
    case 'tourist':
      chest('tee');
      L.shin = S;
      L.foot = toon('#FFFFFF', { map: shoeTex('sneaker', '#F2F0EA', '#DAD5CA', accent) });
      L.extras.push(['tote', accent], ['strap', '#2B2A30']);
      break;
    case 'jogger':
      chest('tank');
      L.upper = S;
      L.shin = S;
      L.foot = toon('#FFFFFF', { map: shoeTex('sneaker', '#F2F0EA', '#DAD5CA', top) });
      break;
    case 'delivery':
      chest('jacket');
      L.fore = L.upper;
      L.foot = toon('#FFFFFF', { map: shoeTex('sneaker', '#3A3A40', '#DAD5CA', '#3A3A40') });
      L.extras.push(['bag', accent]);
      break;
    case 'painter':
      chest('painter');
      L.foot = toon('#FFFFFF', { map: shoeTex('sneaker', '#8A8478', '#5A554C', '#8A8478') });
      break;
    default:
      chest('tee');
  }
  return L;
}

// Chest garment profiles: [radius, y] from the hem up to the neck ring, in
// units of the body width (w) and chest length (T). Resampled evenly so the
// texture's v follows height.
function chestProfile(kind, D, fem) {
  const w = D.ws;
  const T = D.T;
  const hs = D.hs;
  const s = D.shW;
  let pts;
  if (kind === 'kebaya') pts = [[0.172 * w, -0.17 * hs], [0.14 * w, -0.06 * hs], [0.122 * w, 0.03 * T], [0.135 * w, 0.35 * T], [0.152 * w, 0.58 * T], [s, 0.86 * T]];
  else if (kind === 'tunic') pts = [[0.19 * w, -0.17 * hs], [0.175 * w, -0.06 * hs], [0.165 * w, 0.2 * T], [0.165 * w, 0.55 * T], [s + 0.005, 0.86 * T]];
  else if (kind === 'suit' || kind === 'mandarin' || kind === 'jacket') pts = [[0.17 * w, -0.16 * hs], [0.163 * w, -0.04 * hs], [0.165 * w, 0.4 * T], [0.175 * w, 0.68 * T], [s + 0.008, 0.86 * T]];
  else if (kind === 'tee' || kind === 'painter' || kind === 'polo' || kind === 'tank') pts = [[0.155 * w, -0.12 * hs], [0.15 * w, 0.0], [0.155 * w, 0.4 * T], [fem ? 0.158 * w : 0.168 * w, 0.68 * T], [s, 0.86 * T]];
  else pts = [[0.148 * w, -0.06 * hs], [0.146 * w, 0.02 * T], [fem ? 0.14 * w : 0.155 * w, 0.4 * T], [fem ? 0.155 * w : 0.168 * w, 0.68 * T], [s, 0.86 * T]];
  pts.push([s * 0.72, 0.97 * T], [0.05 * w, T + 0.005]);
  const y0 = pts[0][1];
  const at = (y) => {
    for (let i = 1; i < pts.length; i++) {
      if (y <= pts[i][1]) {
        const [r0, a] = pts[i - 1];
        const [r1, b] = pts[i];
        return mix(r0, r1, smooth((y - a) / (b - a)) * 0.5 + ((y - a) / (b - a)) * 0.5);
      }
    }
    return pts[pts.length - 1][0];
  };
  const out = [];
  for (let i = 0; i < 7; i++) {
    const y = mix(y0, T + 0.005, i / 6);
    out.push([at(y), y]);
  }
  out.push([0, T + 0.012]);
  return { pts: out, at };
}

// How far out from the body the arms hang (radians at the shoulder), so the
// elbows, forearms and hands clear the widest part of the torso and the
// pelvis beside them instead of sinking into the clothes.
function armClearance(D, prof) {
  const w = D.ws;
  const top = -0.4 * D.waist; // the pelvis top, in the chest frame
  const width = (y) => {
    let r = y >= prof.pts[0][1] ? prof.at(y) : 0;
    if (y <= top && y >= -0.15 * w - D.spineY - D.waist) r = Math.max(r, 0.145 * w);
    return r;
  };
  let abd = 0.1;
  for (const [drop, r] of [[D.upper * 0.7, 0.043 * w], [D.upper, 0.038 * w], [D.upper + D.fore * 0.5, 0.034 * w], [D.upper + D.fore, D.handR * 0.9]]) {
    const need = width(D.shY - drop) + r + 0.006 - D.shX;
    if (need > 0) abd = Math.max(abd, Math.asin(Math.min(0.9, need / drop)));
  }
  return abd;
}

// ---------------------------------------------------------------------------
// Head, face and hair.

function headGeo(D, skinKey) {
  const { Rh, neckLen, ws, child } = D;
  return cached(key('head', Rh, neckLen, ws, child, skinKey), () => {
    const c = 0.8 * Rh;
    const parts = [
      sphere(Rh, 14, 10, { at: [0, c, 0.005], scale: [1, 1.06, 0.98] }),
      // Ears, nose and the neck (down into the chest).
      sphere(Rh * 0.2, 5, 4, { at: [Rh * 0.97, c - 0.03 * Rh, -0.02 * Rh], scale: [0.55, 1, 0.85] }),
      sphere(Rh * 0.2, 5, 4, { at: [-Rh * 0.97, c - 0.03 * Rh, -0.02 * Rh], scale: [0.55, 1, 0.85] }),
      sphere(Rh * (child ? 0.08 : 0.095), 5, 3, { at: [0, D.eyeY - 0.2 * Rh, 0.98 * Rh], scale: [1, 0.85, 0.8] }),
      xf(new THREE.CylinderGeometry(0.043 * ws, 0.047 * ws, neckLen + 0.06, 8, 1, true), { at: [0, -(neckLen + 0.06) / 2 + 0.03, -0.01] }),
    ];
    return merge(parts);
  });
}

// A point on the head ellipsoid at (x, y) relative to the head pivot, and its
// outward normal; used to seat the eyes and cheeks on the surface.
function onHead(D, x, y, out, nrm) {
  const Rx = D.Rh;
  const Ry = D.Rh * 1.06;
  const Rz = D.Rh * 0.98;
  const cy = 0.8 * D.Rh;
  const dy = y - cy;
  const zz = Rz * Math.sqrt(Math.max(0, 1 - (x * x) / (Rx * Rx) - (dy * dy) / (Ry * Ry)));
  out.set(x, y, zz + 0.005);
  nrm.set(x / (Rx * Rx), dy / (Ry * Ry), zz / (Rz * Rz)).normalize();
}

function faceGeos(D) {
  return cached(key('face', D.Rh, D.child), () => {
    const { Rh, child } = D;
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const Z = new THREE.Vector3(0, 0, 1);
    const q = new THREE.Quaternion();
    const seat = (g, x, y, push = 0) => {
      onHead(D, x, y, p, n);
      q.setFromUnitVectors(Z, n);
      g.applyQuaternion(q);
      return g.translate(p.x + n.x * push, p.y + n.y * push, p.z + n.z * push);
    };
    const ex = (child ? 0.31 : 0.29) * Rh;
    const er = (child ? 0.1 : 0.085) * Rh;
    // Eyes are built around y = 0 so the mesh can blink by scaling y.
    const eyes = [-1, 1].map((s) => {
      // Deep enough to read as a small bump from the side, too.
      const g = sphere(1, 6, 4, { scale: [er * 0.78, er, er * 0.8] });
      seat(g, s * ex, D.eyeY, -er * 0.15);
      return g.translate(0, -D.eyeY, 0);
    });
    const glints = [-1, 1].map((s) => {
      const g = sphere(er * 0.3, 4, 2);
      seat(g, s * ex + er * 0.3, D.eyeY + er * 0.35, er * 0.55);
      return g.translate(0, -D.eyeY, 0);
    });
    const cheeks = [-1, 1].map((s) => seat(new THREE.CircleGeometry(Rh * 0.15, 10), s * (ex + 0.14 * Rh), D.eyeY - 0.27 * Rh, 0.004));
    const brows = child ? [] : [-1, 1].map((s) => {
      const g = sphere(1, 6, 3, { scale: [0.11 * Rh, 0.035 * Rh, 0.03 * Rh], rot: [0, 0, -s * 0.12] });
      return seat(g, s * ex, D.eyeY + 0.27 * Rh, 0.0);
    });
    // A small closed smile: a thin arc, never an open mouth.
    const mouth = torus(0.11 * Rh, 0.022 * Rh, 3, 6, PI * 0.8, { rot: [0, 0, PI + PI * 0.1] });
    mouth.scale(1, 0.75, 0.6);
    seat(mouth, 0, D.eyeY - 0.43 * Rh, 0.0);
    return { eyes: merge(eyes), glints: merge(glints), cheeks: merge(cheeks), brows: brows.length ? merge(brows) : null, mouth };
  });
}

// Hair cap: a partial sphere tilted back so the hairline clears the brows.
function partialCap(Rh, thetaLen, tilt, grow, flare) {
  // A little proud of the head so its facets never poke through.
  const g = new THREE.SphereGeometry(Rh * (grow + 0.035), 12, 6, 0, TAU, 0, thetaLen);
  g.scale(flare, 1.06, 0.98);
  g.rotateX(-tilt);
  g.translate(0, 0.8 * Rh, 0.005);
  return g;
}

function hairGeos(style, D) {
  return cached(key('hair', style, D.Rh), () => {
    const R = D.Rh;
    const c = 0.8 * R;
    const hair = [];
    const acc = [];
    const ell = (sx, sy, sz, at, rot) => sphere(1, 7, 5, { scale: [sx, sy, sz], at, rot });
    switch (style) {
      case 'crop':
        hair.push(partialCap(R, 1.75, 0.62, 1.06, 1));
        break;
      case 'side-part':
        hair.push(partialCap(R, 1.75, 0.6, 1.07, 1), ell(0.55 * R, 0.24 * R, 0.62 * R, [-0.28 * R, c + 0.78 * R, 0.28 * R], [0.35, 0, 0.42]));
        break;
      case 'bob':
        hair.push(partialCap(R, 2.1, 0.58, 1.08, 1.06), ell(0.78 * R, 0.24 * R, 0.4 * R, [0, c + 0.62 * R, 0.62 * R], [0.55, 0, 0]));
        break;
      case 'perm':
        // 1930s short crimped / permed crop with side waves (Roots).
        hair.push(partialCap(R, 1.95, 0.6, 1.08, 1.05), ell(0.42 * R, 0.5 * R, 0.6 * R, [0.82 * R, c + 0.05 * R, -0.12 * R], [0, 0, -0.2]), ell(0.42 * R, 0.5 * R, 0.6 * R, [-0.82 * R, c + 0.05 * R, -0.12 * R], [0, 0, 0.2]), ell(0.62 * R, 0.28 * R, 0.4 * R, [-0.18 * R, c + 0.66 * R, 0.55 * R], [0.6, 0, 0.3]));
        break;
      case 'pigtails':
        hair.push(partialCap(R, 1.9, 0.6, 1.07, 1), ell(0.75 * R, 0.22 * R, 0.4 * R, [0, c + 0.64 * R, 0.6 * R], [0.55, 0, 0]));
        for (const s of [-1, 1]) {
          hair.push(lathe([[0, -0.75 * R], [0.2 * R, -0.62 * R], [0.25 * R, -0.3 * R], [0.16 * R, 0], [0, 0.05 * R]], 7, { at: [s * 0.92 * R, c - 0.05 * R, -0.25 * R], rot: [0.15, 0, s * 0.25] }));
          acc.push(sphere(0.1 * R, 6, 4, { at: [s * 0.95 * R, c - 0.08 * R, -0.25 * R] }));
        }
        break;
      case 'long':
        hair.push(partialCap(R, 1.85, 0.6, 1.07, 1), lathe([[0, -1.1 * R], [0.2 * R, -0.95 * R], [0.24 * R, -0.5 * R], [0.17 * R, -0.05 * R], [0, 0.05 * R]], 7, { at: [0, c + 0.1 * R, -1.0 * R], rot: [-0.25, 0, 0] }));
        acc.push(sphere(0.12 * R, 6, 4, { at: [0, c + 0.1 * R, -1.02 * R] }));
        break;
      case 'sanggul':
      case 'elder-bun': {
        // High, tight bun with three pins: two plain knobbed pins and one
        // flower pin (Roots 1131174).
        hair.push(partialCap(R, 1.85, 0.58, 1.05, 1), sphere(0.44 * R, 9, 6, { at: [0, c + 0.6 * R, -0.8 * R], scale: [1, 0.85, 0.95] }));
        const bun = [0, c + 0.6 * R, -0.8 * R];
        for (const s of [-1, 1]) {
          acc.push(xf(new THREE.CylinderGeometry(0.025 * R, 0.025 * R, 1.1 * R, 4, 1, true), { at: bun, rot: [0.3, 0, s * 1.2] }), sphere(0.08 * R, 5, 3, { at: [bun[0] + s * 0.51 * R, bun[1] + 0.2 * R, bun[2] - 0.05 * R] }));
        }
        acc.push(sphere(0.13 * R, 5, 3, { at: [0.15 * R, bun[1] + 0.38 * R, bun[2] + 0.12 * R] }), sphere(0.13 * R, 5, 3, { at: [0.28 * R, bun[1] + 0.32 * R, bun[2] + 0.12 * R] }), sphere(0.13 * R, 5, 3, { at: [0.2 * R, bun[1] + 0.27 * R, bun[2] + 0.22 * R] }));
        break;
      }
      case 'chignon':
        hair.push(partialCap(R, 1.9, 0.58, 1.06, 1), sphere(0.36 * R, 8, 6, { at: [0, c - 0.25 * R, -0.95 * R], scale: [1.1, 0.85, 0.9] }));
        acc.push(cyl(0.025 * R, 0.025 * R, 0.9 * R, 4, { at: [0, c - 0.2 * R, -1.0 * R], rot: [0.2, 0, 1.3] }));
        break;
      default:
        hair.push(partialCap(R, 1.75, 0.62, 1.06, 1));
    }
    return { hair: merge(hair), acc: acc.length ? merge(acc) : null };
  });
}

const dome = (r, theta, at, tilt) => {
  const g = new THREE.SphereGeometry(r, 12, 6, 0, TAU, 0, theta);
  g.rotateX(tilt);
  return g.translate(...at);
};

// Hats sit on the head pivot frame; lathes with a band painted along v.
function hatGeo(kind, D) {
  const R = D.Rh;
  const top = 0.8 * R + 1.0 * R;
  return cached(key('hat', kind, R), () => {
    switch (kind) {
      case 'boater':
        return [
          ['#E8D29A', lathe([[1.0 * R, -0.01 * R], [1.62 * R, -0.01 * R], [1.63 * R, 0.03 * R], [1.08 * R, 0.04 * R], [1.04 * R, 0.42 * R], [0.98 * R, 0.48 * R], [0, 0.48 * R]], 12, { at: [0, top - 0.32 * R, -0.05 * R], rot: [-0.1, 0, 0] })],
          ['#2B2A3A', xf(new THREE.CylinderGeometry(1.06 * R, 1.06 * R, 0.14 * R, 12, 1, true), { at: [0, top - 0.32 * R + 0.12 * R, -0.05 * R], rot: [-0.1, 0, 0] })],
        ];
      case 'fedora':
        return [
          ['#8C8478', lathe([[1.0 * R, -0.02 * R], [1.5 * R, -0.02 * R], [1.56 * R, 0.08 * R], [1.5 * R, 0.03 * R], [1.05 * R, 0.03 * R], [1.0 * R, 0.5 * R], [0.75 * R, 0.62 * R], [0.2 * R, 0.5 * R], [0, 0.55 * R]], 12, { at: [0, top - 0.35 * R, -0.05 * R], rot: [-0.08, 0, 0] })],
          ['#3A3236', xf(new THREE.CylinderGeometry(1.04 * R, 1.06 * R, 0.14 * R, 12, 1, true), { at: [0, top - 0.35 * R + 0.1 * R, -0.05 * R], rot: [-0.08, 0, 0] })],
        ];
      case 'conical':
        // Woven straw sun hat [design guess for the exact shape].
        return [['#D8BE7C', lathe([[0.9 * R, 0.0], [2.0 * R, -0.02 * R], [2.0 * R, 0.02 * R], [1.0 * R, 0.42 * R], [0.12 * R, 0.8 * R], [0, 0.82 * R]], 12, { at: [0, top - 0.42 * R, -0.03 * R], rot: [-0.08, 0, 0] })]];
      case 'sunhat':
        return [
          ['#EFE2BF', lathe([[1.0 * R, 0.02 * R], [1.9 * R, -0.1 * R], [1.9 * R, -0.06 * R], [1.08 * R, 0.08 * R], [1.04 * R, 0.5 * R], [0.9 * R, 0.62 * R], [0, 0.64 * R]], 12, { at: [0, top - 0.4 * R, -0.05 * R], rot: [-0.12, 0, 0] })],
        ];
      case 'songkok':
        return [['#232026', lathe([[1.0 * R, 0], [1.02 * R, 0.55 * R], [0.96 * R, 0.62 * R], [0, 0.62 * R]], 12, { at: [0, top - 0.42 * R, -0.05 * R], rot: [-0.15, 0, 0], scale: [1, 1, 0.9] })]];
      case 'cap':
        return [['cap', merge([dome(1.1 * R, PI / 2, [0, 0.9 * R, -0.02 * R], -0.2), sphere(1, 10, 3, { scale: [0.62 * R, 0.04 * R, 0.5 * R], at: [0, 1.22 * R, 0.95 * R], rot: [0.15, 0, 0] })])]];
      case 'helmet':
        return [['cap', dome(1.22 * R, PI * 0.55, [0, 0.82 * R, -0.03 * R], -0.15)], ['#2B2A30', rbox(1.4 * R, 0.08 * R, 0.45 * R, 0.03 * R, { at: [0, 1.62 * R, 0.95 * R], rot: [0.5, 0, 0] })]];
      default:
        return [];
    }
  });
}

// ---------------------------------------------------------------------------
// The person.

let nextSeed = 1;
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const group = (parent, x = 0, y = 0, z = 0, name = '') => {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};
const mesh = (parent, geo, mat, name = '') => {
  const m = new THREE.Mesh(geo, mat);
  m.name = name;
  parent.add(m);
  return m;
};

export function createPerson(specOrPresetName, { seed = 0 } = {}) {
  const spec = typeof specOrPresetName === 'string' ? PRESETS[specOrPresetName] : specOrPresetName;
  if (!spec) throw new Error(`Unknown person preset: ${specOrPresetName}`);
  const D = dims(spec);
  const rand = rng((seed || nextSeed++) * 9973 + Math.round(spec.height * 1000));
  const look = outfitLook(spec);
  const skinMat = toon(spec.skin);
  const hairCol = spec.hair === 'elder-bun' ? GREY : spec.hairColour || HAIR;

  // Skeleton.
  const root = new THREE.Group();
  root.name = spec.name || 'person';
  root.userData.person = true;
  if (spec.fact) root.userData.fact = spec.fact;
  const shadow = blobShadow(0.3 * D.ws, 0.26 * D.ws);
  root.add(shadow);
  const hips = group(root, 0, D.hipY, 0, 'hips');
  const spine = group(hips, 0, D.spineY, 0, 'spine');
  const chest = group(spine, 0, D.waist, 0, 'chest');
  const neck = group(chest, 0, D.T, 0, 'neck');
  const head = group(neck, 0, D.neckLen, 0, 'head');
  const arms = [0, 1].map((side) => {
    const sg = side ? -1 : 1;
    const shoulder = group(chest, sg * D.shX, D.shY, 0, side ? 'shoulderR' : 'shoulderL');
    const upper = group(shoulder, 0, 0, 0, 'upperArm');
    const fore = group(upper, 0, -D.upper, 0, 'forearm');
    const hand = group(fore, 0, -D.fore, 0, side ? 'handR' : 'handL');
    return { shoulder, upper, fore, hand };
  });
  const legs = [0, 1].map((side) => {
    const sg = side ? -1 : 1;
    const thigh = group(hips, sg * D.hipX, -D.hipJ, 0, side ? 'thighR' : 'thighL');
    const shin = group(thigh, 0, -D.thigh, 0, 'shin');
    const foot = group(shin, 0, -D.shin, 0, 'foot');
    return { thigh, shin, foot };
  });

  // Body meshes.
  const w = D.ws;
  const prof = chestProfile(look.chest, D, D.fem);
  mesh(chest, cached(key('chest', look.chest, D.ws, D.T, D.hs, D.shW, D.fem), () => lathe(prof.pts, 11, { scale: [1, 1, 0.74] })), look.chestMat, 'chestMesh');
  // A baju panjang covers the hips from every angle, so no pelvis under it.
  if (!look.over) mesh(hips, cached(key('pelvis', w, D.waist), () => lathe([[0, -0.15 * w], [0.1 * w, -0.14 * w], [0.142 * w, -0.07 * w], [0.145 * w, 0.02 * w], [0.135 * w, D.spineY + D.waist * 0.6], [0, D.spineY + D.waist * 0.6]], 9, { scale: [1, 1, 0.72] })), look.pelvis, 'pelvis');
  mesh(head, headGeo(D, spec.skin), skinMat, 'headMesh');
  const face = faceGeos(D);
  const eyes = mesh(head, face.eyes, flat(EYE), 'eyes');
  eyes.position.y = D.eyeY;
  mesh(eyes, face.glints, memo('glint', () => flat('#FFFFFF')));
  mesh(head, face.cheeks, memo('cheek', () => flat('#F08C8C', { transparent: true, opacity: 0.5, depthWrite: false })), 'cheeks');
  if (face.brows) mesh(head, face.brows, plain(shade(hairCol, 0.1)), 'brows');
  mesh(head, face.mouth, plain('#8A4B45'), 'mouth');
  const hg = hairGeos(spec.hair, D);
  mesh(head, hg.hair, toon(hairCol), 'hair');
  if (hg.acc) mesh(head, hg.acc, toon(spec.hair === 'pigtails' || spec.hair === 'long' ? spec.colours.accent : GOLD), 'hairPins');
  if (spec.headwear) for (const [c, g] of hatGeo(spec.headwear, D)) mesh(head, g, toon(c === 'cap' ? spec.colours.accent : c), 'hat');

  const sleeveR = 0.047 * w * look.sleeve;
  for (const a of arms) {
    mesh(a.upper, limbGeo(sleeveR, 0.04 * w, D.upper, 6), look.upper);
    mesh(a.fore, limbGeo(0.038 * w, 0.03 * w, D.fore, 6), look.fore);
    mesh(a.hand, cached(key('hand', D.handR), () => sphere(D.handR, 6, 4, { scale: [0.85, 1.15, 0.75], at: [0, -D.handR * 0.8, 0] })), skinMat);
  }
  const tr = look.trouser;
  // Thighs inside an ankle-length sarong are never seen, so they are skipped.
  const hideThighs = look.skirt?.len === 'ankle';
  for (const l of legs) {
    // Shorts flare a little at the hem so the knee never shows through.
    const hem = look.shin === skinMat && look.thigh !== skinMat ? 0.064 * w : 0.054 * w * tr;
    if (!hideThighs) mesh(l.thigh, limbGeo(0.074 * w * tr, hem, D.thigh), look.thigh);
    // Shins inside a sarong only show at the hem, so they get fewer sides.
    mesh(l.shin, limbGeo(0.05 * w * Math.max(1, tr * 0.95), 0.04 * w * Math.max(1, tr * 0.95), D.shin, hideThighs ? 5 : 7), look.shin);
    mesh(l.foot, cached(key('foot', D.footL, D.ankleH, w), () => sphere(1, 7, 5, { scale: [0.047 * w, 0.04 * w, D.footL], at: [0, -D.ankleH + 0.034 * w, 0.045 * w] })), look.foot);
  }

  // Skirt: an upper tube that follows the mean thigh angle and a lower tube
  // that follows the mean knee, so a seated sarong drapes over the knees.
  let skirtTop = null;
  let skirtLow = null;
  if (look.skirt) {
    const ankle = look.skirt.len === 'ankle';
    const flare = look.skirt.flare || 1;
    skirtTop = group(hips, 0, -D.hipJ, 0, 'skirt');
    const rT = 0.168 * w;
    if (ankle) {
      mesh(skirtTop, cached(key('sarongTop', w, D.thigh), () => lathe([[0.168 * w, -D.thigh - 0.02], [0.17 * w, -D.thigh * 0.5], [0.16 * w, 0.0], [0.15 * w, 0.06 * w]], 11)), look.skirt.mat);
      skirtLow = group(skirtTop, 0, -D.thigh, 0, 'skirtLow');
      const hem = D.shin + D.ankleH * 0.15;
      mesh(skirtLow, cached(key('sarongLow', w, D.shin, D.ankleH), () => lathe([[0, -hem], [0.15 * w, -hem], [0.155 * w, -hem * 0.5], [0.17 * w, 0.0], [0.168 * w, 0.04]], 11)), look.skirt.mat);
      if (look.over) {
        // Baju panjang: the calf-length tunic over the sarong.
        // In two parts like the sarong, so it drapes over the lap when seated.
        mesh(skirtTop, cached(key('tunicTop', w, D.thigh), () => lathe([[0.19 * w, -D.thigh - 0.03], [0.185 * w, -D.thigh * 0.6], [0.178 * w, 0.0], [0.17 * w, 0.08 * w]], 11)), look.over);
        mesh(skirtLow, cached(key('tunicLow', w, D.thigh), () => lathe([[0, -D.thigh * 0.45], [0.192 * w, -D.thigh * 0.45], [0.19 * w, 0.0], [0.188 * w, 0.05]], 11)), look.over);
      }
    } else {
      mesh(skirtTop, cached(key('skirtKnee', w, D.thigh, flare), () => lathe([[0, -D.thigh - 0.03], [rT * flare, -D.thigh - 0.03], [mix(rT, rT * flare, 0.5), -D.thigh * 0.5], [0.155 * w, 0.0], [0.148 * w, 0.06 * w]], 12)), look.skirt.mat);
    }
  }

  // Extras on the chest.
  const front = (y) => prof.at(y) * 0.74;
  for (const [kind, val] of look.extras) {
    if (kind === 'kerosang') {
      // Three brooches down the front (Roots 1118898).
      mesh(chest, cached(key('kerosang', D.T, w), () => merge([0.78, 0.6, 0.42].map((f, i) => sphere((i ? 0.016 : 0.021) * w, 6, 4, { at: [0, f * D.T, front(f * D.T) + 0.012], scale: [1, i ? 1 : 0.9, 0.6] })))), toon(val), 'kerosang');
    } else if (kind === 'towel') {
      // Towel folded over the right shoulder, hanging front and back.
      mesh(chest, cached(key('towel', D.T, w, D.shX), () => {
        const x = -D.shX * 0.55;
        const y = D.T * 0.8;
        const r = prof.at(y) * 0.74 + 0.012;
        // The arc lies on the shoulder: flattened to just clear the chest
        // under it instead of standing up off it like a hoop.
        let sy = 0.2;
        for (let z = -0.9 * r; z <= 0.9 * r; z += 0.1 * r) {
          const top = chestTop(chest, x, z);
          if (Number.isFinite(top)) sy = Math.max(sy, (top + 0.016 - y) / Math.sqrt(r * r - z * z));
        }
        const arc = torus(r, 0.016, 4, 8, PI).rotateY(PI / 2).scale(2.4, Math.min(1, sy), 1).translate(x, y, 0);
        const hang = (z) => sphere(1, 6, 4, { scale: [0.038, 0.11, 0.016], at: [x, y - 0.08, z] });
        return merge([arc, hang(r), hang(-r)]);
      }), toon(val), 'towel');
    } else if (kind === 'badge') {
      const g = cached(key('badge', w, D.upper), () => rbox(0.065 * w, 0.04 * w, 0.012, 0.004, { at: [0.047 * w, -D.upper * 0.3, 0], rot: [0, PI / 2, 0] }));
      mesh(arms[0].upper, g, toon('#FFFFFF', { map: badgeTex(val) }), 'badge');
    } else if (kind === 'tote') {
      // Canvas tote hanging from the right shoulder.
      mesh(arms[1].shoulder, cached(key('tote', w), () => merge([lathe([[0, -0.15], [0.14, -0.15], [0.15, 0.0], [0.13, 0.12], [0, 0.12]], 6, { at: [-0.06 * w, -0.4, 0], scale: [1, 1, 0.28], rot: [0, PI / 2, 0] }), torus(0.12, 0.008, 3, 6, PI, { rot: [0, PI / 2, 0], at: [-0.06 * w, -0.28, 0] })])), toon(val), 'tote');
    } else if (kind === 'strap') {
      mesh(chest, cached(key('strap', w, D.T), () => torus(0.2 * w, 0.006, 3, 8, TAU, { at: [0, D.T * 0.55, 0], rot: [PI / 2, 0.5, 0], scale: [1, 0.76, 1] })), toon(val), 'strap');
    } else if (kind === 'bag') {
      const b = makeProp('bag');
      b.position.set(0, D.T * 0.5, -0.125 * w - 0.115);
      chest.add(b);
    }
  }
  if (spec.outfit === 'suit') {
    mesh(neck, cached(key('collar', w), () => torus(0.05 * w, 0.012 * w, 4, 12, TAU, { rot: [PI / 2, 0, 0], at: [0, 0.0, 0.003] })), toon('#FBF8F1'), 'collar');
  }

  // Props held in the hands.
  const held = { handL: arms[0].hand, handR: arms[1].hand, back: chest };
  const attach = (name, obj) => {
    (held[name] || held.handR).add(obj);
    return obj;
  };
  const carried = [];
  let umbrella = null;
  for (const name of spec.props || []) {
    if (name === 'basket' || name === 'tingkat') {
      const p = makeProp(name);
      // The basket's handle passes through the fist (its arc tops out 7 cm
      // above the basket's origin), clear of the wrist.
      p.position.set(0, -D.handR * 0.9 - (name === 'basket' ? 0.07 : 0), 0.02);
      arms[0].hand.add(p);
      p.userData.carried = true;
      carried.push(p);
    } else if (name === 'umbrella') {
      // Oil-paper umbrella held upright over the head; the right hand
      // follows its pole (see evalAction).
      const p = makeProp('umbrella');
      p.position.set(-0.16 * w, D.T * 0.3, 0.2 * w);
      chest.add(p);
      carried.push(p);
      umbrella = p;
    } else if (name === 'phone') {
      // A phone in the right hand, screen up.
      const p = makeProp('phone');
      p.position.set(0, -D.handR * 0.9, 0.03);
      p.rotation.set(-1.2, 0, 0);
      arms[1].hand.add(p);
      carried.push(p);
    }
  }

  const P = new Float32Array(NCH);
  const P0 = new Float32Array(NCH);
  const P1 = new Float32Array(NCH);
  const c = {
    spec, D, root, hips, spine, chest, neck, head, arms, legs, eyes, rand,
    action: 'idle',
    prev: null,
    opts: {},
    prevOpts: {},
    at: 0,
    prevAt: 0,
    fade: 1,
    phase: rand(),
    crank: 0,
    sarong: look.skirt?.len === 'ankle',
    idlePhase: rand() * 100,
    blinkIn: 1 + rand() * 3,
    blinkT: -1,
    tools: new Map(),
    skirtTop,
    skirtLow,
    carrying: carried.some((o) => o.parent === arms[0].hand),
    carried,
    umbrella,
    lastDt: 0,
    footW: [D.hipX + 0.015, D.hipX + 0.015],
    ground: null,
    armAbd: armClearance(D, prof),
  };

  function tool(name, parent) {
    let o = c.tools.get(name);
    if (!o) {
      o = makeProp(name);
      o.userData.tool = true;
      c.tools.set(name, o);
    }
    if (o.parent !== parent) parent.add(o);
    return o;
  }

  function setAction(name, opts = {}) {
    if (!ACTIONS[name]) name = 'idle';
    if (name === c.action && opts === c.opts) return;
    c.prev = c.action;
    c.prevOpts = c.opts;
    c.prevAt = c.at;
    c.action = name;
    c.opts = opts;
    c.at = 0;
    c.fade = c.prev ? 0 : 1;
    for (const o of c.tools.values()) o.removeFromParent();
    for (const o of c.carried) o.visible = FREE_HANDS.has(name);
    // A basket or tingkat in the left hand: that arm holds it out from the hip.
    c.carrying = FREE_HANDS.has(name) && c.carried.some((o) => o.parent === arms[0].hand);
    // A rider's root is the saddle; the vehicle casts the shadow.
    shadow.visible = name !== 'pedal';
    ACTIONS[name].enter?.(c, tool, opts);
  }

  function update(dt, t, speed = 0) {
    const act = ACTIONS[c.action];
    c.lastDt = dt;
    c.at += dt;
    c.prevAt += dt;
    // Gait phase: one cycle = two steps.
    if (act.gait) c.phase = (c.phase + dt / cycleTime(c, speed, act.gait)) % 1;
    else if (c.prev && ACTIONS[c.prev].gait && c.fade < 1) c.phase = (c.phase + dt / cycleTime(c, speed, ACTIONS[c.prev].gait)) % 1;
    if (c.fade < 1) {
      c.fade = Math.min(1, c.fade + dt / FADE);
      evalAction(c, ACTIONS[c.prev], c.prevOpts, c.prevAt, P0, t, speed);
      evalAction(c, act, c.opts, c.at, P1, t, speed);
      const k = smooth(c.fade);
      for (let i = 0; i < NCH; i++) P[i] = mix(P0[i], P1[i], k);
    } else {
      evalAction(c, act, c.opts, c.at, P, t, speed);
    }
    act.props?.(c, t, speed, dt);
    applyPose(c, P);
    // Blink every 3-6 s for about 120 ms.
    c.blinkIn -= dt;
    if (c.blinkIn <= 0) {
      c.blinkT = 0;
      c.blinkIn = 3 + c.rand() * 3;
    }
    if (c.blinkT >= 0) {
      c.blinkT += dt;
      const k = c.blinkT / 0.12;
      eyes.scale.y = k >= 1 ? 1 : 1 - 0.9 * Math.sin(PI * k);
      if (k >= 1) c.blinkT = -1;
    }
  }

  update(0, 0, 0);

  return {
    root,
    height: D.H,
    spec,
    dims: D,
    get action() {
      return c.action;
    },
    setAction,
    update,
    attach,
    // fn(x, z) -> height of the surface under the root-frame point (x, z),
    // relative to the root, so feet stand on kerbs, steps and yards. null: flat.
    setGround(fn) {
      c.ground = fn || null;
    },
    setPedalAngle(a) {
      c.crank = a;
      c.crankSet = true;
    },
    dispose() {
      root.removeFromParent();
      shadow.geometry.dispose();
      shadow.material.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// Apply a pose to the bones.

function applyPose(c, P) {
  const { D } = c;
  c.hips.position.set(P[HX], D.hipY + P[HY], P[HZ]);
  c.hips.rotation.set(P[HRX], P[HRY], P[HRZ]);
  c.spine.rotation.set(P[SX], P[SY], P[SZ]);
  c.chest.rotation.set(P[CX], P[CY], P[CZ]);
  c.neck.rotation.set(P[NX], P[NY], 0);
  c.head.rotation.set(P[DX], P[DY], P[DZ]);
  for (let s = 0; s < 2; s++) {
    const a = c.arms[s];
    const b = ARM[s];
    a.upper.rotation.set(P[b], P[b + 1], P[b + 2]);
    a.fore.rotation.set(-P[b + 3], 0, 0);
    a.hand.rotation.set(P[b + 4], 0, P[b + 5]);
    const l = c.legs[s];
    const k = LEG[s];
    l.thigh.rotation.set(P[k], P[k + 1], P[k + 2]);
    l.shin.rotation.set(P[k + 3], 0, 0);
    l.foot.rotation.set(P[k + 4], P[k + 5], P[k + 6]);
  }
  if (c.skirtTop) {
    const tx = (P[LEG[0]] + P[LEG[1]]) / 2;
    const kn = (P[LEG[0] + 3] + P[LEG[1] + 3]) / 2;
    c.skirtTop.rotation.set(tx, 0, -P[HRZ] * 0.6);
    if (c.skirtLow) c.skirtLow.rotation.x = kn * smooth((kn - 0.25) / 0.7);
  }
}

// ---------------------------------------------------------------------------
// Gait.

// Contact length is how far a planted foot travels backwards (relative to the
// hips) while it is on the ground. It is capped by the leg's reach; a sarong
// shortens it (Nyonyas take small steps in a sarong).
const GP = { duty: 0, cycle: 0, contact: 0, run: false }; // reused, no per-frame allocation
const GF = [new Float64Array(5), new Float64Array(5)]; // foot targets: x, y, z, pitch, ground
function gaitParams(c, speed, kind) {
  const { D } = c;
  const run = kind === 'run';
  const duty = run ? 0.36 : 0.62;
  const reach = (run ? 0.78 : c.sarong ? 0.52 : 0.84) * D.legL;
  let cycle = run ? Math.max(0.3, speed) / 1.45 : (reach / duty) * Math.min(1.15, Math.pow(Math.max(speed, 0.02) / 1.2, 0.6));
  if (duty * cycle > reach) cycle = reach / duty;
  GP.duty = duty;
  GP.cycle = cycle;
  GP.contact = duty * cycle;
  GP.run = run;
  return GP;
}

function cycleTime(c, speed, kind) {
  const g = gaitParams(c, speed, kind);
  return g.cycle / Math.max(speed, 0.02);
}

const tgt = new THREE.Vector3();
const hint = new THREE.Vector3();
const tmpV = new THREE.Vector3();

// Hips matrix (root frame) from pose channels into ik.mA; returns it.
function hipsMatrix(c, P, out) {
  ik.e.set(P[HRX], P[HRY], P[HRZ]);
  ik.q.setFromEuler(ik.e);
  return out.compose(ik.p.set(P[HX], c.D.hipY + P[HY], P[HZ]), ik.q, ik.one);
}

// The walking surface under a whole foot whose ankle is at (x, z), relative
// to the root (0 on flat ground, 0.12 on a kerb the person stands beside):
// the highest of heel, middle and toes, so a foot by a kerb stands on it
// rather than in it. The street supplies the sampler (setGround); without
// one it is flat.
function gFoot(c, x, z) {
  if (!c.ground) return 0;
  const { D } = c;
  const m = z + 0.045 * D.ws; // the middle of the sole
  return Math.max(c.ground(x, m - 0.95 * D.footL), c.ground(x, m), c.ground(x, m + 0.95 * D.footL));
}
// The foot mesh is an ellipsoid (radii 0.047 w, 0.04 w, footL, centred
// 0.034 w above the ankle plane and 0.045 w forward). Pitched by p (toes up
// positive), its lowest point is FR.y below the ankle and FR.z ahead of it,
// and FR.s is how far along the sole that point is from the one a flat foot
// stands on (toes positive). A foot rolls over its heel and toes like a
// wheel: the contact point moves on by FR.s over the ground, so nothing slips
// or digs in.
const FR = { y: 0, z: 0, s: 0 };
function footRoll(c, p) {
  const { D } = c;
  const a = D.footL;
  const b = 0.04 * D.ws;
  const cy = -D.ankleH + 0.034 * D.ws;
  const cz = 0.045 * D.ws;
  const sp = Math.sin(p);
  const cp = Math.cos(p);
  const R = Math.sqrt(b * b * cp * cp + a * a * sp * sp);
  FR.y = R - (cy * cp + cz * sp);
  FR.z = -cy * sp + cz * cp + (sp * cp * (b * b - a * a)) / R;
  // Arc length from the bottom of the ellipse to the contact point (Simpson).
  const phi = Math.atan2(-a * sp, b * cp);
  const f = (t) => Math.sqrt(a * a * Math.cos(t) ** 2 + b * b * Math.sin(t) ** 2);
  let sum = f(0) + f(phi);
  for (let i = 1; i < 6; i++) sum += (i % 2 ? 4 : 2) * f((phi * i) / 6);
  FR.s = (sum * phi) / 18;
  return FR;
}

// Place one ankle at (x, y, z) in the root frame with the foot pitched
// (toes up = positive) and yawed. Knee points along the foot's yaw.
// y is above the surface under (x, z) unless abs is set (pedals, a swinging foot).
function legTo(c, P, side, x, y, z, pitch = 0, yaw = 0, abs = false) {
  const { D } = c;
  if (!abs) y += gFoot(c, x, z);
  const mH = hipsMatrix(c, P, ik.mA);
  ik.inv.copy(mH).invert();
  tgt.set(x, y, z).applyMatrix4(ik.inv);
  tgt.x -= (side ? -1 : 1) * D.hipX;
  tgt.y += D.hipJ;
  ik.qH.setFromEuler(ik.e.set(P[HRX], P[HRY], P[HRZ]));
  hint.set(Math.sin(yaw), 0.1, Math.cos(yaw)).applyQuaternion(ik.q.copy(ik.qH).invert());
  const b = LEG[side];
  const K = solve(P, b, tgt, D.thigh, D.shin, hint, true);
  P[b + 3] = K;
  // Foot: desired orientation in the root frame, expressed under the shin.
  ik.qT.setFromEuler(ik.e.set(P[b], P[b + 1], P[b + 2]));
  ik.qK.setFromAxisAngle(ik.X, K);
  ik.qD.setFromEuler(ik.e.set(-pitch, yaw, 0, 'YXZ'));
  ik.q.copy(ik.qH).multiply(ik.qT).multiply(ik.qK).invert().multiply(ik.qD);
  ik.e.setFromQuaternion(ik.q, 'XYZ');
  P[b + 4] = ik.e.x;
  P[b + 5] = ik.e.y;
  P[b + 6] = ik.e.z;
}

// Place one hand (palm centre) at (x, y, z) in the root frame, or in the
// chest frame when inChest. elbowOut pushes the elbow sideways.
function handTo(c, P, side, x, y, z, inChest = false, elbowOut = 0.4) {
  const { D } = c;
  const sg = side ? -1 : 1;
  const mH = hipsMatrix(c, P, ik.mA);
  ik.q.setFromEuler(ik.e.set(P[SX], P[SY], P[SZ]));
  ik.mB.compose(ik.p.set(0, D.spineY, 0), ik.q, ik.one);
  mH.multiply(ik.mB);
  ik.q.setFromEuler(ik.e.set(P[CX], P[CY], P[CZ]));
  ik.mB.compose(ik.p.set(0, D.waist, 0), ik.q, ik.one);
  mH.multiply(ik.mB); // chest frame -> root
  tgt.set(x, y, z);
  if (!inChest) tgt.applyMatrix4(ik.inv.copy(mH).invert());
  tgt.x -= sg * D.shX;
  tgt.y -= D.shY;
  // Elbow hint: back, down and out, in the chest frame.
  hint.set(sg * elbowOut, -0.8, -0.6);
  const b = ARM[side];
  const reachFore = D.fore + D.handR * 0.8;
  P[b + 3] = solve(P, b, tgt, D.upper, reachFore, hint, false);
  P[b + 4] = 0;
  P[b + 5] = 0;
}

function gait(c, P, speed, kind, at, t, opts) {
  const { D } = c;
  const g = gaitParams(c, speed, kind);
  const amp = clamp(speed / 0.35);
  const ph = c.phase;
  const L = g.contact * amp;
  const lift = (g.run ? 0.2 : c.sarong ? 0.05 : 0.11) * D.hs * amp;
  const bob = (g.run ? 0.035 : 0.025) * D.hs * amp;
  const s2 = Math.cos(4 * PI * ph);
  // Walking: lowest at heel strike (double support), highest mid-stance.
  // Running: lowest mid-stance, highest in flight.
  P[HY] = g.run ? -0.025 * D.hs * amp - bob * (0.5 + 0.5 * Math.cos(4 * PI * (ph - g.duty / 2))) : -0.012 * D.hs - bob * (0.5 + 0.5 * s2);
  const c1 = Math.cos(TAU * ph);
  const s1 = Math.sin(TAU * ph);
  P[HX] = 0.018 * D.ws * s1 * amp * (g.run ? 0.4 : 1);
  P[HRY] = -0.09 * c1 * amp;
  P[HRZ] = 0.045 * s1 * amp;
  P[SX] = (g.run ? 0.14 : 0.04) * amp + (opts.lean || 0);
  P[SY] = 0.0;
  P[CY] = 0.15 * c1 * amp;
  P[CX] = 0;
  P[NX] = -P[SX] * 0.7;
  P[NY] = -P[HRY] - P[CY];
  P[DX] = 0;
  P[DY] = 0;
  // Feet first, then the hips drop to the lower foot's surface (a step
  // down off a kerb), then the legs are solved.
  // The toes-down pitch the stance ends on and the swing starts from.
  const pEnd = -Math.asin(clamp((0.05 * D.hs * amp * (g.run ? 1.6 : 1)) / D.footL, 0, 0.9));
  const z0 = 0.02 * D.hs;
  for (let side = 0; side < 2; side++) {
    const q = (ph + side * 0.5) % 1; // 0 = this foot's heel strike
    const x = (side ? -1 : 1) * c.footW[side];
    let z; // where the ankle would be with the foot flat
    let y = 0; // lift of the foot's lowest point off the ground
    let pitch = 0;
    let gy;
    if (q < g.duty) {
      // Stance: the contact point is planted and moves back at exactly the
      // root speed; the foot rolls onto it from the heel and off it over
      // the toes.
      const u = q / g.duty;
      z = L / 2 - u * L;
      if (u < 0.12) pitch = 0.22 * amp * (1 - smooth(u / 0.12));
      if (u > 0.68) pitch = pEnd * smooth((u - 0.68) / 0.32);
      // Planted: the ground under it stays put while the root moves on.
      gy = gFoot(c, x, z + z0);
    } else {
      // Swing: forward with a lift that peaks early, toes down then up.
      const u = (q - g.duty) / (1 - g.duty);
      z = -L / 2 + L * smooth(u);
      // From the surface it left to the one it lands on (both in today's
      // root frame: the root keeps moving while the foot is in the air).
      const left = (1 - g.duty) * g.cycle * amp;
      const g0 = gFoot(c, x, -L / 2 - u * left + z0);
      const g1 = gFoot(c, x, L / 2 + (1 - u) * left + z0);
      gy = mix(g0, g1, smooth(u));
      if (g.run) {
        // Running: the heel folds up behind towards the seat, then the
        // foot reaches forward for the next landing.
        z -= 0.28 * D.legL * amp * Math.sin(PI * u) * (1 - u);
        y += 0.42 * D.legL * amp * Math.sin(PI * Math.pow(u, 0.65));
      } else y += lift * Math.sin(PI * Math.pow(u, 0.75));
      pitch = mix(pEnd, 0.22 * amp, smooth(u));
    }
    // Ankle from the contact point: the lowest point of the pitched foot sits
    // where a flat foot's would, y above the ground.
    footRoll(c, pitch);
    const F = GF[side];
    F[0] = x;
    F[1] = gy + y + FR.y;
    F[2] = z + z0 + 0.045 * D.ws + FR.s - FR.z;
    F[3] = pitch;
    F[4] = gy;
  }
  P[HY] += Math.min(GF[0][4], GF[1][4]);
  for (let side = 0; side < 2; side++) {
    const F = GF[side];
    // Never into the surface under the foot (a kerb edge mid-swing).
    footRoll(c, F[3]);
    const y = Math.max(F[1], gFoot(c, F[0], F[2]) + FR.y);
    legTo(c, P, side, F[0], y, F[2], F[3], (side ? -1 : 1) * 0.06, true);
  }
  // Arms swing opposite to the legs with the elbows slightly bent.
  const armAmp = (g.run ? 0.55 : c.sarong ? 0.25 : 0.38) * amp;
  for (let side = 0; side < 2; side++) {
    const f = (side ? 1 : -1) * armAmp * c1;
    arm(P, side, f, c.armAbd + (g.run ? 0.06 : 0), (g.run ? 1.35 : 0.22) + Math.max(0, f) * 0.6, 0);
  }
}

// Feet planted on the ground at the given spread and stagger.
function stand(c, P, spread = 1, zL = 0, zR = 0, yawOut = 0.12) {
  const { D } = c;
  const x = (D.hipX + 0.02) * spread;
  P[HY] += Math.min(gFoot(c, x, zL), gFoot(c, -x, zR));
  legTo(c, P, 0, x, D.sole, zL, 0, yawOut);
  legTo(c, P, 1, -x, D.sole, zR, 0, -yawOut);
}

// Feet for a low seat or a squat. In a sarong the knees stay together.
function crouchFeet(c, P, wide, z, yaw) {
  const x = c.D.hipX + (c.sarong ? 0.005 : c.skirtTop ? Math.min(wide, 0.035) : wide);
  const y = c.sarong ? 0.05 : yaw;
  legTo(c, P, 0, x, c.D.sole, z, 0, y);
  legTo(c, P, 1, -x, c.D.sole, z, 0, -y);
}

// Slow organic sway (sum of sines, phase per person).
const wob = (t, a, b = 1.7) => Math.sin(t * 0.61 * b + a) * 0.6 + Math.sin(t * 1.13 * b + a * 2.3) * 0.4;

function idleTorso(c, P, t, amt = 1) {
  const p = c.idlePhase;
  P[HX] = 0.022 * c.D.ws * wob(t * 0.5, p) * amt;
  P[HRZ] = -0.03 * wob(t * 0.5, p) * amt;
  P[HY] = -0.008 * c.D.hs;
  P[SX] = 0.02;
  P[SZ] = 0.03 * wob(t * 0.5, p) * amt;
  P[NY] = 0.28 * wob(t * 0.23, p + 4) * amt;
  P[NX] = 0.05 * wob(t * 0.31, p + 7) * amt;
  P[DZ] = 0.04 * wob(t * 0.27, p + 2) * amt;
}

// Hips height for sitting so the seat bones rest at seatH above the root.
const sitHY = (c, seatH) => seatH + 0.13 * c.D.ws - c.D.hipY;

// ---------------------------------------------------------------------------
// Actions. eval(c, P, at, t, speed, opts) fills the pose; props() moves tools
// held outside the hands after the pose is applied.

const tmpA = new THREE.Vector3();

function evalAction(c, act, opts, at, P, t, speed) {
  P.fill(0);
  act.eval(c, P, at, t, speed, opts || {});
  if (c.umbrella?.visible) handTo(c, P, 1, c.umbrella.position.x, c.umbrella.position.y + 0.06, c.umbrella.position.z, true, 0.5);
}

function relaxedArms(c, P, t, p, amt = 1) {
  // A basket or tingkat held clear of the leg and skirt, as when walking.
  if (c.carrying) arm(P, 0, 0.12, 0.3, 0.5);
  else arm(P, 0, 0.04 + 0.03 * wob(t * 0.4, p + 1) * amt, c.armAbd, 0.22);
  arm(P, 1, 0.04 + 0.03 * wob(t * 0.4, p + 3) * amt, c.armAbd, 0.22);
}

// World-space Object3D target -> root frame, for vehicle slots.
function slotTo(c, obj, out) {
  obj.getWorldPosition(out);
  return c.root.worldToLocal(out);
}

const ACTIONS = {
  idle: {
    eval(c, P, at, t) {
      idleTorso(c, P, t);
      stand(c, P);
      relaxedArms(c, P, t, c.idlePhase);
    },
  },
  walk: {
    gait: 'walk',
    eval(c, P, at, t, speed, o) {
      gait(c, P, speed, 'walk', at, t, o);
      // Something carried in the left hand: elbow bent, less swing, held out
      // from the hip so the basket clears the swinging leg and skirt.
      if (c.carrying) arm(P, 0, 0.12, 0.3, 0.5);
    },
  },
  run: {
    gait: 'run',
    eval(c, P, at, t, speed, o) {
      gait(c, P, speed, 'run', at, t, o);
    },
  },
  wave: {
    eval(c, P, at, t) {
      idleTorso(c, P, t, 0.6);
      stand(c, P);
      relaxedArms(c, P, t, c.idlePhase);
      const k = smooth(at / 0.4);
      // Hand up beside the head, swinging side to side from the elbow.
      arm(P, 1, 0.5 * k, (0.75 + 0.22 * Math.sin(at * 9)) * k, 2.0 * k, 0);
      P[NY] = 0.0;
      P[DZ] = 0.06 * k;
      P[SZ] = 0.04 * k;
    },
  },
  talk: {
    eval(c, P, at, t) {
      const p = c.idlePhase;
      idleTorso(c, P, t, 0.7);
      stand(c, P);
      const g1 = wob(t * 1.6, p + 5);
      const g2 = wob(t * 1.3, p + 9);
      arm(P, 0, 0.35 + 0.15 * g1, c.armAbd + 0.02, 1.25 + 0.25 * g2);
      arm(P, 1, 0.4 + 0.2 * g2, c.armAbd, 1.15 + 0.3 * g1);
      P[ARM[0] + 5] = -0.3;
      P[ARM[1] + 5] = 0.3;
      P[NX] = 0.06 * Math.max(0, Math.sin(t * 2.3 + p));
      P[SY] = 0.06 * g1;
    },
  },
  sit: {
    eval(c, P, at, t, speed, o) {
      const { D } = c;
      P[HY] = sitHY(c, o.seat ?? 0.45 * D.hs);
      P[HZ] = -0.02;
      P[HRX] = -0.05;
      P[SX] = 0.08;
      idleSeated(c, P, t);
      const knee = 0.06 + D.thigh;
      // A passenger's feet rest on the vehicle's floor (o.floor), below the seat.
      let fy = D.sole;
      let fz = knee;
      let pitch = 0;
      if (o.floor) {
        slotTo(c, o.floor, tmpA);
        // Feet a little back from the knee (shins slope back), on the floor,
        // which may slope (toes down for a negative pitch): its height under
        // the middle of the sole, then the sole's thickness square to it.
        fz = Math.min(knee - 0.06, tmpA.z + 0.12);
        pitch = o.floor.userData.pitch || 0;
        fy = tmpA.y + (fz + 0.045 * D.ws - tmpA.z) * Math.tan(pitch) + D.sole / Math.cos(pitch);
      }
      legTo(c, P, 0, D.hipX + 0.03, fy, fz, pitch, 0.12, Boolean(o.floor));
      legTo(c, P, 1, -D.hipX - 0.03, fy, fz, pitch, -0.12, Boolean(o.floor));
      const ky = D.hipY + P[HY] - D.hipJ + 0.06;
      handTo(c, P, 0, D.hipX + 0.02, ky, D.thigh * 0.85, false, 0.6);
      handTo(c, P, 1, -D.hipX - 0.02, ky, D.thigh * 0.85, false, 0.6);
    },
  },
  read: {
    enter(c, tool) {
      tool('newspaper', c.root);
    },
    eval(c, P, at, t, speed, o) {
      const { D } = c;
      P[HY] = sitHY(c, o.seat ?? 0.45 * D.hs);
      P[HZ] = -0.02;
      P[SX] = 0.06;
      P[NX] = 0.2;
      P[NY] = 0.05 * wob(t * 0.4, c.idlePhase);
      const knee = 0.06 + D.thigh;
      legTo(c, P, 0, D.hipX + 0.03, D.sole, knee, 0, 0.12);
      legTo(c, P, 1, -D.hipX - 0.03, D.sole, knee, 0, -0.12);
      // Both hands hold the outer edges from the reader's side; the right hand
      // turns a page over every 7 s (see readTurn).
      const T = readTurn(at);
      newsMatrix(c, P, t, T.push, NM);
      newsGrip(NEWS.open, false, tmpA).applyMatrix4(NM);
      handTo(c, P, 0, tmpA.x, tmpA.y, tmpA.z, false, 0.55);
      newsGrip(PI - NEWS.open, true, tmpA);
      if (T.follow > 0) {
        newsGrip(T.handPhi, true, tmpV, true);
        tmpA.lerp(tmpV, T.follow);
      }
      tmpA.applyMatrix4(NM);
      // Turning, the elbow rises out to the side so the forearm comes in over
      // the page rather than across the chest.
      handTo(c, P, 1, tmpA.x, tmpA.y, tmpA.z, false, mix(0.55, 1.4, T.follow));
    },
    props(c, t) {
      const n = c.tools.get('newspaper');
      if (!n) return;
      const T = readTurn(c.at);
      newsMatrix(c, null, t, T.push, n.matrix);
      n.matrix.decompose(n.position, n.quaternion, n.scale);
      const leaf = n.children[2];
      leaf.visible = T.leaf;
      leaf.rotation.y = T.phi;
    },
  },
  pound: {
    enter(c, tool) {
      tool('pestle', c.root);
    },
    eval(c, P, at, t, speed, o) {
      const { D } = c;
      P[HY] = sitHY(c, o.seat ?? 0.3 * D.hs);
      P[HZ] = -0.05;
      P[SX] = 0.38;
      P[CX] = 0.12;
      P[NX] = 0.15;
      crouchFeet(c, P, 0.12, 0.26 * D.hs, 0.3);
      const y = pestleY(c, at, o);
      handTo(c, P, 0, 0.035, y, 0.42 * D.hs, false, 0.8);
      handTo(c, P, 1, -0.035, y + 0.05, 0.42 * D.hs, false, 0.8);
    },
    props(c) {
      const p = c.tools.get('pestle');
      if (p) p.position.set(0, pestleY(c, c.at, c.opts) + 0.06, 0.42 * c.D.hs);
    },
  },
  stir: {
    enter(c, tool) {
      tool('spatula', c.root);
    },
    eval(c, P, at, t) {
      const { D } = c;
      idleTorso(c, P, t, 0.4);
      P[SX] = 0.14;
      P[NX] = 0.25;
      stand(c, P, 1.2, 0.03, -0.04);
      const a = at * 4.2;
      // Elbows out, clear of the waist.
      handTo(c, P, 1, -0.08 + 0.07 * Math.cos(a), 0.96 * D.hs + 0.03 * Math.sin(a * 2), 0.4 * D.hs + 0.06 * Math.sin(a), false, 0.9);
      handTo(c, P, 0, 0.26 * D.ws, 0.94 * D.hs, 0.36 * D.hs, false, 0.9);
    },
    props(c) {
      const s = c.tools.get('spatula');
      if (!s) return;
      const a = c.at * 4.2;
      const { D } = c;
      s.position.set(-0.08 + 0.07 * Math.cos(a), 0.96 * D.hs + 0.03 * Math.sin(a * 2) - 0.02, 0.4 * D.hs + 0.06 * Math.sin(a) + 0.05);
      // Handle back towards the cook, blade down into the wok.
      s.rotation.set(-0.6, 0, 0.2 * Math.cos(a));
    },
  },
  fan: {
    enter(c, tool) {
      const f = tool('fan', c.arms[1].hand);
      f.position.set(0, -c.D.handR, 0);
      f.rotation.set(-0.3, 0, 0);
    },
    eval(c, P, at, t, speed, o) {
      const { D } = c;
      P[HY] = sitHY(c, o.seat ?? 0.3 * D.hs);
      P[HZ] = -0.03;
      P[SX] = 0.3;
      P[NX] = 0.1;
      P[NY] = -0.15;
      crouchFeet(c, P, 0.06, 0.3 * D.hs, 0.2);
      const ky = D.hipY + P[HY] + 0.06;
      handTo(c, P, 0, D.hipX + 0.04, ky, 0.25 * D.hs, false, 0.6);
      const f = Math.sin(at * 13);
      // Fanning out past the right knee, towards the stove's mouth.
      handTo(c, P, 1, -0.2 * D.ws + 0.07 * f, 0.44 * D.hs, 0.44 * D.hs, false, 0.6);
      P[ARM[1] + 5] = 0.5 * f;
    },
  },
  pedal: {
    eval(c, P, at, t, speed, o) {
      const { D } = c;
      // Seated: the root is the saddle top (a vehicle's riderSlot).
      P[HY] = 0.1 * D.ws - D.hipY;
      P[HZ] = 0.02;
      P[HRX] = 0.12;
      P[SX] = 0.3;
      P[CX] = 0.08;
      P[NX] = -0.45;
      if (!c.crankSet) c.crank = (c.crank + (speed / 0.34 / 2.2) * (c.lastDt || 0)) % TAU;
      // The ball of each foot stays on its pedal. The toes point down as the
      // pedal goes down and back (ankling), which lifts the ankle; if a pedal
      // is still out of reach the hips rock down on the saddle, as real
      // riders do, by up to 6 cm.
      for (let side = 0; side < 2; side++) {
        const pedal = side ? o.footR : o.footL;
        if (pedal) slotTo(c, pedal, tmpA).y += 0.015; // the pedal's top face
        else crankPedal(c, P, side, tmpA).y -= D.ankleH;
        PB[side].copy(tmpA);
      }
      for (let side = 0; side < 2; side++) {
        // How far round the stroke, from the other pedal: 1 at the bottom, 0 at the top.
        const low = clamp((PB[1 - side].y - PB[side].y) / 0.68 + 0.5);
        const pitch = -mix(0.05, 0.6, smooth(low));
        ankleFromBall(c, PB[side], pitch, PF[side]);
        PF[side][3] = pitch;
      }
      for (let pass = 0; pass < 2; pass++) {
        let need = 0;
        for (let side = 0; side < 2; side++) {
          hipJoint(c, P, side, tmpV);
          const d = tmpV.distanceTo(tmpA.set(PF[side][0], PF[side][1], PF[side][2]));
          need = Math.max(need, d - 0.97 * D.legL);
        }
        if (need <= 0) break;
        P[HY] -= Math.min(need * 1.05, 0.06 - (0.1 * D.ws - D.hipY - P[HY]));
      }
      for (let side = 0; side < 2; side++) {
        const sg = side ? -1 : 1;
        const F = PF[side];
        legTo(c, P, side, F[0], F[1], F[2], F[3], sg * 0.04, true);
        const grip = side ? o.gripR : o.gripL;
        if (grip) slotTo(c, grip, tmpA);
        else tmpA.set(sg * 0.26 * D.ws, 0.0 + D.T * 0.15, 0.45 * D.hs);
        handTo(c, P, side, tmpA.x, tmpA.y, tmpA.z, false, 0.6);
      }
    },
  },
  push: {
    gait: 'walk',
    eval(c, P, at, t, speed, o) {
      const { D } = c;
      gait(c, P, speed, 'walk', at, t, { lean: 0.12 });
      for (let side = 0; side < 2; side++) {
        const grip = side ? o.gripR : o.gripL;
        if (grip) slotTo(c, grip, tmpA);
        else tmpA.set((side ? -1 : 1) * 0.24 * D.ws, D.hipY + 0.1 * D.hs, 0.45 * D.hs);
        handTo(c, P, side, tmpA.x, tmpA.y, tmpA.z, false, 0.5);
      }
    },
  },
  pull: {
    gait: 'walk',
    eval(c, P, at, t, speed, o) {
      const { D } = c;
      gait(c, P, speed, 'walk', at, t, { lean: 0.2 });
      for (let side = 0; side < 2; side++) {
        const grip = side ? o.gripR : o.gripL;
        if (grip) slotTo(c, grip, tmpA);
        else tmpA.set((side ? -1 : 1) * 0.3, 0.81 * D.hs, 0.14);
        handTo(c, P, side, tmpA.x, tmpA.y, tmpA.z, false, 0.3);
      }
    },
  },
  'carry-pole': {
    gait: 'walk',
    enter(c, tool) {
      const p = tool('pole', c.chest);
      // Out on the right shoulder, clear of the jaw (a child's head is wide
      // for its shoulders), resting on the shoulder or the towel folded over
      // it: the highest point of the chest's own meshes under the pole, plus
      // the pole's radius (0.018) and a few mm for its flex.
      const x = -Math.max(c.D.shX * 0.75, c.D.Rh * 0.5 + 0.035);
      let top = -Infinity;
      for (let z = -0.16; z <= 0.16; z += 0.02) top = Math.max(top, chestTop(c.chest, x, z));
      p.position.set(x, (Number.isFinite(top) ? top : c.D.T) + 0.022, 0.0);
    },
    eval(c, P, at, t, speed) {
      gait(c, P, speed, 'walk', at, t, { lean: 0.06 });
      P[CZ] = 0.06;
      const p = c.tools.get('pole');
      handTo(c, P, 1, p ? p.position.x : -c.D.shX * 0.75, p ? p.position.y - 0.04 : c.D.T - 0.02, 0.32, true, 0.6);
    },
    props(c) {
      const p = c.tools.get('pole');
      if (!p) return;
      // The pole flexes with each step; baskets lag the shoulder.
      const b = Math.sin(4 * PI * c.phase - 1.2);
      p.rotation.x = 0.03 * b;
      for (let i = 1; i < p.children.length; i++) p.children[i].position.y = -0.02 * b;
    },
  },
  carry: {
    gait: 'walk',
    enter(c, tool) {
      // A child carries a smaller box (kidScale), its back kept off the chest.
      const k = kidScale(c.D);
      const b = tool('box', c.chest);
      b.scale.setScalar(k);
      b.position.set(0, c.D.T - 0.24 * c.D.hs, 0.22 * c.D.ws - 0.04 + 0.16 * k);
    },
    eval(c, P, at, t, speed) {
      const { D } = c;
      gait(c, P, speed, 'walk', at, t, { lean: -0.05 });
      // Palms flat on the box's sides (0.21 out, less for a child): the hand
      // and forearm stay outside it rather than sinking into the cardboard.
      const k = kidScale(D);
      for (let side = 0; side < 2; side++) handTo(c, P, side, (side ? -1 : 1) * (0.21 * k + 0.036 * D.ws), D.T - 0.26 * D.hs, 0.26 * D.ws - 0.04 + 0.14 * k, true, 0.7);
    },
  },
  photo: {
    enter(c, tool) {
      const cam = c.spec.props?.includes('camera');
      tool(cam ? 'camera' : 'phone', c.root);
    },
    eval(c, P, at, t) {
      const { D } = c;
      idleTorso(c, P, t, 0.4);
      stand(c, P, 1.1, 0.06, -0.06);
      const k = photoK(at);
      const p = photoPos(c, k, tmpA);
      P[NX] = mix(0.3, 0.02, k);
      P[NY] = 0;
      P[SX] = mix(0.05, -0.03, k);
      handTo(c, P, 0, p.x + 0.065 * D.ws, p.y - 0.015, p.z - 0.01, false, 0.7);
      handTo(c, P, 1, p.x - 0.065 * D.ws, p.y - 0.015, p.z - 0.01, false, 0.7);
    },
    props(c) {
      const o = c.tools.get('camera') || c.tools.get('phone');
      if (!o) return;
      const k = photoK(c.at);
      photoPos(c, k, o.position);
      o.rotation.set(mix(-0.9, 0, k), 0, 0);
    },
  },
  chapteh: {
    enter(c, tool) {
      tool('chapteh', c.root);
    },
    eval(c, P, at, t) {
      const { D } = c;
      idleTorso(c, P, t, 0.3);
      const T0 = 0.9;
      const u = (at % T0) / T0;
      // Kick with the inside of the right foot at u = 0.5.
      const k = Math.max(0, Math.sin(PI * clamp((u - 0.3) / 0.4)));
      P[HX] = 0.04 * D.ws * (0.5 + 0.5 * k);
      P[HY] = -0.02 * D.hs;
      P[NX] = 0.2;
      legTo(c, P, 0, D.hipX + 0.04, D.sole, 0.0, 0, 0.2);
      legTo(c, P, 1, mix(-D.hipX - 0.03, -0.02, k), D.sole + 0.28 * D.hs * k, mix(0, 0.2 * D.hs, k), 0.2 * k, mix(-0.1, -1.1, k));
      arm(P, 0, 0.2, 0.55 + 0.1 * k, 0.5);
      arm(P, 1, 0.1, 0.55 + 0.15 * k, 0.4);
    },
    props(c) {
      const s = c.tools.get('chapteh');
      if (!s) return;
      const { D } = c;
      const u = (c.at % 0.9) / 0.9;
      // Leaves the foot at u = 0.5, peaks about chest high out in front of
      // the face, and lands back on it at u = 1.5.
      const v = (u + 0.5) % 1;
      const y0 = D.ankleH + 0.3 * D.hs;
      s.position.set(-0.03, y0 + 4 * 0.62 * D.hs * v * (1 - v), 0.3 * D.hs);
      s.rotation.set(0, 0, 0);
    },
  },
  'five-stones': {
    enter(c, tool) {
      tool('stone', c.root);
      const s = tool('stones', c.root);
      s.position.set(0, 0, 0.32 * c.D.hs);
    },
    eval(c, P, at) {
      const { D } = c;
      P[HY] = -D.hipY + 0.33 * D.hs;
      P[HZ] = -0.06;
      P[SX] = 0.45;
      P[NX] = 0.1;
      crouchFeet(c, P, 0.1, 0.12 * D.hs, 0.35);
      const u = (at % 1.3) / 1.3;
      const toss = Math.sin(PI * clamp(u / 0.25)) * 0.12;
      const grab = Math.sin(PI * clamp((u - 0.35) / 0.35));
      handTo(c, P, 1, -0.1, 0.28 * D.hs + toss - 0.18 * D.hs * grab, 0.3 * D.hs, false, 0.6);
      handTo(c, P, 0, D.hipX + 0.12, 0.42 * D.hs, 0.22 * D.hs, false, 0.6);
      P[NX] = 0.1 + 0.25 * (1 - grab);
    },
    props(c) {
      const s = c.tools.get('stone');
      if (!s) return;
      const { D } = c;
      const u = (c.at % 1.3) / 1.3;
      const v = clamp(u / 0.85);
      // Up out of the palm and back into it, arcing out in front of the
      // hand, which dips to the stones on the ground meanwhile.
      // At rest it sits on the fingers, in front of the hand.
      s.position.set(-0.1, 0.28 * D.hs + 0.01 + Math.sin(PI * v) * 0.38 * D.hs, (0.3 + 0.1 * Math.sin(PI * v)) * D.hs + 0.045);
    },
  },
  'clap-tok': {
    enter(c, tool) {
      const tb = tool('tube', c.arms[0].hand);
      tb.position.set(0, -c.D.handR, 0.02);
      tb.rotation.set(PI / 2, 0, 0);
      const st = tool('stick', c.arms[1].hand);
      st.position.set(0, -c.D.handR, 0);
      st.rotation.set(PI / 2 - 0.3, 0, 0);
    },
    eval(c, P, at, t) {
      idleTorso(c, P, t, 0.4);
      stand(c, P);
      // "Tok tok" then a pause.
      const u = at % 1.2;
      const hit = Math.max(Math.exp(-Math.pow((u - 0.15) / 0.06, 2)), Math.exp(-Math.pow((u - 0.45) / 0.06, 2)));
      arm(P, 0, 0.75, 0.15, 1.35);
      arm(P, 1, 0.6 + 0.18 * (1 - hit), 0.05, 1.55 - 0.4 * hit);
      P[NX] = 0.15;
    },
  },
  sweep: {
    enter(c, tool) {
      tool('broom', c.root);
    },
    eval(c, P, at, t) {
      idleTorso(c, P, t, 0.4);
      const sx = 0.28 * Math.sin(at * 2.2);
      P[SX] = 0.22;
      P[SY] = -sx * 0.6;
      P[NX] = 0.2;
      P[HX] = sx * 0.06;
      stand(c, P, 1.35, 0.06, -0.08);
      broomPoint(c, sx, 0.88, tmpA);
      // The top hand's forearm lines up with the handle, so the fist sits
      // beside it (the handle in the fingers) rather than threading it
      // through the wrist.
      handTo(c, P, 0, tmpA.x + GRIP_OFF, tmpA.y, tmpA.z, false, 0.9);
      broomPoint(c, sx, 0.55, tmpA);
      handTo(c, P, 1, tmpA.x, tmpA.y, tmpA.z, false, 0.6);
    },
    props(c) {
      const b = c.tools.get('broom');
      if (!b) return;
      const sx = 0.28 * Math.sin(c.at * 2.2);
      broomPoint(c, sx, 0, b.position);
      broomPoint(c, sx, 1, tmpA);
      b.scale.setScalar(kidScale(c.D));
      const dx = tmpA.x - b.position.x;
      const dy = tmpA.y - b.position.y;
      const dz = tmpA.z - b.position.z;
      b.rotation.set(Math.atan2(dz, dy), 0, -Math.atan2(dx, Math.hypot(dy, dz)));
    },
  },
  paint: {
    enter(c, tool) {
      tool('roller', c.root);
    },
    eval(c, P, at, t) {
      idleTorso(c, P, t, 0.3);
      stand(c, P, 1.2, 0.05, -0.1);
      const y = rollerY(c, at);
      P[NX] = -0.35 - 0.15 * (y - 2);
      P[SX] = -0.04;
      rollerPoint(c, y, 0.1, tmpA);
      handTo(c, P, 0, tmpA.x + 0.03, tmpA.y, tmpA.z, false, 0.7);
      rollerPoint(c, y, 0.36, tmpA);
      handTo(c, P, 1, tmpA.x - 0.03, tmpA.y, tmpA.z, false, 0.7);
    },
    props(c) {
      const r = c.tools.get('roller');
      if (!r) return;
      const y = rollerY(c, c.at);
      rollerPoint(c, y, 1, r.position);
      // Pole from the roller head down to its bottom end.
      rollerPoint(c, y, 0, tmpA);
      r.rotation.set(Math.atan2(r.position.z - tmpA.z, r.position.y - tmpA.y), 0, 0);
    },
  },
};

// Action helpers.

// Built-in crank when no vehicle pedals are given, sized so the leg is nearly
// straight at the bottom of the stroke. Same rotation sense as vehicles.js.
function crankPedal(c, P, side, out) {
  const { D } = c;
  const R = 0.16 * D.hs;
  const cz = 0.3 * D.hs;
  const hy = D.hipY + P[HY] - D.hipJ;
  const reach = 0.96 * D.legL;
  const cy = hy - Math.sqrt(reach * reach - (cz - 0.05) ** 2) + R - D.ankleH;
  const s = R * Math.sin(c.crank) * (side ? -1 : 1);
  const k = R * Math.cos(c.crank) * (side ? 1 : -1);
  return out.set((side ? -1 : 1) * 0.12 * D.ws, cy + s + D.ankleH, cz + k - 0.05);
}
// Foot contact geometry: the sole is 0.006 w below the ankle-height plane
// and the ball of the foot sits ballZ ahead of the ankle.
const PF = [new Float64Array(4), new Float64Array(4)]; // pedal ankle targets: x, y, z, pitch
const PB = [new THREE.Vector3(), new THREE.Vector3()]; // balls of the feet on the pedals
function ankleFromBall(c, ball, pitch, out) {
  const { D } = c;
  const up = D.ankleH + 0.006 * D.ws;
  const back = 0.045 * D.ws + 0.25 * D.footL;
  // legTo turns the foot by -pitch about x; (0, up, -back) turns with it.
  const a = -pitch;
  out[0] = ball.x;
  out[1] = ball.y + up * Math.cos(a) + back * Math.sin(a);
  out[2] = ball.z + up * Math.sin(a) - back * Math.cos(a);
  return out;
}
// The hip joint of one leg, in the root frame.
function hipJoint(c, P, side, out) {
  const { D } = c;
  return out.set((side ? -1 : 1) * D.hipX, -D.hipJ, 0).applyMatrix4(hipsMatrix(c, P, ik.mB));
}
function idleSeated(c, P, t) {
  P[NY] = 0.25 * wob(t * 0.23, c.idlePhase + 4);
  P[NX] = 0.05 * wob(t * 0.31, c.idlePhase + 7);
  P[SZ] = 0.02 * wob(t * 0.4, c.idlePhase);
}
function readY(c, P) {
  const hy = P ? P[HY] : sitHY(c, c.opts.seat ?? 0.45 * c.D.hs);
  return c.D.hipY + hy + c.D.waist + c.D.T * 0.55;
}
// The newspaper's frame in the root frame: held up at reading distance, top
// tipped back towards the reader, swaying a little. For a page turn it goes
// out to arm's length (push 0..1), so the page edge lifted towards the reader
// and the hand turning it stay clear of the chest. A child holds a smaller one.
const NM = new THREE.Matrix4();
const _nq = new THREE.Quaternion();
const _ne = new THREE.Euler();
const _ns = new THREE.Vector3();
function newsMatrix(c, P, t, push, out) {
  const { D } = c;
  const k = kidScale(D);
  _nq.setFromEuler(_ne.set(-0.3, 0, 0.02 * Math.sin(t * 0.7)));
  return out.compose(_p.set(0, readY(c, P) + 0.1 * D.hs, (0.4 + 0.1 * push) * D.hs), _nq, _ns.set(k, k, k));
}
// Where a hand holds a leaf at angle phi (rotation.y of a page running from
// the fold along +x): pinching its outer edge, the palm just past the edge on
// the reader's side, so a page turned over onto it lands short of the hand.
// right: the leaf started on the right (its reader side is the other face).
// tip: the fingertips on the very edge while turning a page, so the leaf can
// swing away either way without touching the hand.
function newsGrip(phi, right, out, tip = false) {
  const u = NEWS.w + (tip ? 0.045 : 0.03);
  const r = tip ? 0 : 0.016;
  const cx = Math.cos(phi);
  const sz = -Math.sin(phi);
  // Reader-side normal: (-sin, -cos) for the left page; the right page's
  // reader side is the other face.
  const nx = right ? Math.sin(phi) : -Math.sin(phi);
  const nz = right ? Math.cos(phi) : -Math.cos(phi);
  return out.set(cx * u + nx * r, -0.03, sz * u + nz * r);
}
// Page turns: every 7 s the right hand lifts the right page's edge over to
// the middle (0.6 s), lets it fall onto the left page (0.45 s) and goes back.
const RT = { leaf: false, phi: 0, handPhi: 0, follow: 0, push: 0 };
function readTurn(at) {
  const u = at % 7;
  const start = PI - NEWS.open - 0.04;
  RT.push = smooth((u - 5.0) / 0.4) * (1 - smooth((u - 6.4) / 0.5));
  RT.leaf = u > 5.4 && u < 6.45;
  RT.phi = start;
  RT.follow = 0;
  if (u > 5.4 && u < 6.0) {
    RT.phi = mix(start, PI / 2, smooth((u - 5.4) / 0.6));
    RT.handPhi = RT.phi;
    RT.follow = smooth((u - 5.4) / 0.15);
  } else if (u >= 6.0 && u < 6.7) {
    const k = clamp((u - 6.0) / 0.45);
    RT.phi = mix(PI / 2, NEWS.open + 0.04, k * k);
    RT.handPhi = PI / 2;
    RT.follow = 1 - smooth((u - 6.0) / 0.7);
  }
  return RT;
}
// Pestle: lift on a long ease-out, strike fast, rest a beat.
// The hands' height; at the bottom of the stroke the pestle's tip (0.2 below
// its top, which is 0.06 above the hands) lands at o.strike, the floor of the
// mortar's bowl in the root frame (default: props.js mortarPestle's, 0.075).
function pestleY(c, at, o) {
  const u = (at % 0.95) / 0.95;
  const lo = (o?.strike ?? 0.075) + 0.2 - 0.06;
  const hi = lo + 0.24 * c.D.hs;
  if (u < 0.55) return mix(lo, hi, 1 - Math.pow(1 - u / 0.55, 3));
  if (u < 0.72) return mix(hi, lo, Math.pow((u - 0.55) / 0.17, 2));
  return lo;
}
// Photo: raise to frame the shot, hold, lower to check it, raise again.
function photoK(at) {
  const u = at % 7;
  if (u < 0.6) return smooth(u / 0.6);
  if (u < 4.6) return 1;
  if (u < 5.0) return 1 - smooth((u - 4.6) / 0.4);
  if (u < 6.4) return 0;
  return smooth((u - 6.4) / 0.6);
}
function photoPos(c, k, out) {
  const { D } = c;
  const eye = D.headPivot + D.eyeY;
  return out.set(0, mix(D.hipY + D.waist + D.T * 0.6, eye - 0.01, k), mix(0.28, 0.24, k) * D.hs);
}
// A point f of the way up the broom (1.2 m handle, a child's in proportion,
// see kidScale): from its head on the ground (f = 0) to the handle's end
// (f = 1), which stays out in front of the chest; the head lands wherever the
// handle reaches.
const kidScale = (D) => Math.min(1, D.hs / 0.92);
// How far the top hand sits beside the broom handle (see sweep): the handle
// still runs through the fingers (hand radius about 3 cm).
const GRIP_OFF = 0.03;
function broomPoint(c, sx, f, out) {
  const { D } = c;
  const len = 1.2 * kidScale(D);
  const ex = 0.05 + sx * 0.25;
  const ey = 1.0 * D.hs;
  const ez = 0.28 * D.hs;
  const hz = ez + Math.sqrt(Math.max(0.01, len * len - ey * ey - (ex - sx) ** 2));
  return out.set(mix(sx, ex, f), mix(0, ey, f), mix(hz, ez, f));
}
// The highest point of the chest's own meshes (body, towel, collar; not what
// it holds) on the vertical line through (x, z) in the chest's frame, or
// -Infinity if the line misses them. Their geometry is in the chest frame.
export function chestTop(chest, x, z) {
  let top = -Infinity;
  for (const m of chest.children) {
    if (!m.isMesh || m.userData.tool) continue;
    const pos = m.geometry.attributes.position;
    const idx = m.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const a = idx ? idx.getX(i) : i;
      const b = idx ? idx.getX(i + 1) : i + 1;
      const d = idx ? idx.getX(i + 2) : i + 2;
      const ax = pos.getX(a), az = pos.getZ(a);
      const bx = pos.getX(b) - ax, bz = pos.getZ(b) - az;
      const cx = pos.getX(d) - ax, cz = pos.getZ(d) - az;
      const det = bx * cz - bz * cx;
      if (Math.abs(det) < 1e-12) continue;
      const px = x - ax, pz = z - az;
      const u = (px * cz - pz * cx) / det;
      const v = (bx * pz - bz * px) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      top = Math.max(top, pos.getY(a) + u * (pos.getY(b) - pos.getY(a)) + v * (pos.getY(d) - pos.getY(a)));
    }
  }
  return top;
}
function rollerY(c, at) {
  const u = (Math.sin(at * 2.1) + 1) / 2;
  return mix(1.75, 2.55, u) * c.D.hs;
}
function rollerPoint(c, y, f, out) {
  const { D } = c;
  const z = 1.05 * D.hs;
  // f = 0 is the pole's bottom end, held low in front; 1 is the roller.
  return out.set(0, mix(0.72 * D.hs, y, f), mix(0.3 * D.hs, z, f));
}

// ---------------------------------------------------------------------------
// Collision shapes of a person, for the self-checks (people.check.mjs,
// interior.check.mjs, street.check.mjs): capsules on the bones, sized from the
// body meshes, plus the soles. Not used at run time.
//
// bodyShapes(person) -> { capsules: [{ name, bone, a, b, r, sx }], soles: [mesh, mesh] }
//   a, b: segment ends in the bone's frame; r: radius; sx: x is divided by sx
//   before measuring (an elliptic cross-section, wider than deep).
// shapeDepth(cap, worldPoint) -> how deep the point is inside (negative: outside).
export function bodyShapes(person) {
  const r = person.root;
  const D = person.dims;
  const w = D.ws;
  const by = (n) => r.getObjectByName(n);
  const caps = [];
  const cap = (name, bone, a, b, rad, sx = 1) => caps.push({ name, bone, a: new THREE.Vector3(...a), b: new THREE.Vector3(...b), r: rad, sx });
  cap('torso', by('chest'), [0, -D.waist * 0.6, 0], [0, D.T * 0.84, 0], 0.118 * w, 1.35);
  cap('pelvis', by('hips'), [0, -0.07 * w, 0], [0, D.spineY + D.waist * 0.4, 0], 0.1 * w, 1.4);
  cap('head', by('head'), [0, 0.7 * D.Rh, 0.02 * D.Rh], [0, 0.95 * D.Rh, 0.02 * D.Rh], 0.92 * D.Rh);
  for (const [s, n] of [['L', 'thighL'], ['R', 'thighR']]) {
    const thigh = by(n);
    const shin = thigh.getObjectByName('shin');
    cap(`thigh${s}`, thigh, [0, -0.02, 0], [0, -D.thigh, 0], 0.068 * w);
    cap(`shin${s}`, shin, [0, 0, 0], [0, -D.shin + 0.02, 0], 0.045 * w);
  }
  for (const [s, n] of [['L', 'shoulderL'], ['R', 'shoulderR']]) {
    const upper = by(n).children.find((o) => o.name === 'upperArm');
    const fore = upper.children.find((o) => o.name === 'forearm');
    const hand = fore.children.find((o) => o.name.startsWith('hand'));
    cap(`upper${s}`, upper, [0, -0.03, 0], [0, -D.upper, 0], 0.042 * w);
    cap(`fore${s}`, fore, [0, 0, 0], [0, -D.fore + 0.01, 0], 0.033 * w);
    cap(`hand${s}`, hand, [0, -D.handR * 0.8, 0], [0, -D.handR * 0.8, 0], D.handR * 0.9);
  }
  const soles = ['thighL', 'thighR'].map((n) => by(n).getObjectByName('foot').children.find((o) => o.isMesh));
  return { capsules: caps, soles };
}
// Points spread over a geometry's surface (its vertices plus a grid on every
// triangle, about `step` apart), in its own frame: big flat props such as a
// newspaper page have vertices only at their corners. Cached per geometry.
const _samples = new WeakMap();
export function surfaceSamples(geometry, step = 0.02) {
  let out = _samples.get(geometry);
  if (out) return out;
  const pos = geometry.attributes.position;
  const idx = geometry.index;
  const pts = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = idx ? idx.count : pos.count;
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, idx ? idx.getX(i) : i);
    b.fromBufferAttribute(pos, idx ? idx.getX(i + 1) : i + 1);
    c.fromBufferAttribute(pos, idx ? idx.getX(i + 2) : i + 2);
    const k = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / step));
    for (let u = 0; u <= k; u++) {
      for (let v = 0; u + v <= k; v++) {
        const w = k - u - v;
        pts.push((a.x * u + b.x * v + c.x * w) / k, (a.y * u + b.y * v + c.y * w) / k, (a.z * u + b.z * v + c.z * w) / k);
      }
    }
  }
  out = new Float32Array(pts);
  _samples.set(geometry, out);
  return out;
}
const _sp = new THREE.Vector3();
const _sm = new THREE.Matrix4();
const _sab = new THREE.Vector3();
export function shapeDepth(cap, p) {
  if (cap.inv) {
    // Quick reject against the world segment (shapesUpdate), elliptic radius included.
    const far = distToSeg(p, cap.wa, cap.wb) - cap.r * Math.max(1, cap.sx) * cap.k;
    if (far > 0.02) return -far;
    _sp.copy(p).applyMatrix4(cap.inv);
  } else _sp.copy(p).applyMatrix4(_sm.copy(cap.bone.matrixWorld).invert());
  // The bone frames carry no scale; the person's root may (the table diorama).
  const k = cap.inv ? cap.k : cap.bone.matrixWorld.getMaxScaleOnAxis();
  _sp.x /= cap.sx;
  _sab.subVectors(cap.b, cap.a);
  const len2 = _sab.lengthSq();
  const u = len2 > 0 ? clamp(_sd.subVectors(_sp, cap.a).dot(_sab) / len2) : 0;
  const d = _sp.distanceTo(_sab.multiplyScalar(u).add(cap.a));
  return (cap.r - d) * k;
}
// Caches each capsule's world placement after the person's matrices are
// updated, so many shapeDepth calls in one frame are cheap.
export function shapesUpdate(shapes) {
  for (const cap of shapes.capsules) {
    cap.inv = (cap.inv || new THREE.Matrix4()).copy(cap.bone.matrixWorld).invert();
    cap.k = cap.bone.matrixWorld.getMaxScaleOnAxis();
    cap.wa = (cap.wa || new THREE.Vector3()).copy(cap.a).applyMatrix4(cap.bone.matrixWorld);
    cap.wb = (cap.wb || new THREE.Vector3()).copy(cap.b).applyMatrix4(cap.bone.matrixWorld);
  }
  return shapes;
}
const _sd = new THREE.Vector3();
const _se = new THREE.Vector3();
function distToSeg(p, a, b) {
  _se.subVectors(b, a);
  const l2 = _se.lengthSq();
  const u = l2 > 0 ? clamp(_sd.subVectors(p, a).dot(_se) / l2) : 0;
  return _sd.copy(a).addScaledVector(_se, u).distanceTo(p);
}

// ---------------------------------------------------------------------------
// Dev gallery: every preset doing its usual thing. Walkers pace back and forth
// in their own lanes at a real speed so the feet can be checked for sliding.

function stool(h, r = 0.16) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(cyl(r, r, 0.04, 12), toon('#8A5A3A'));
  top.position.y = h - 0.02;
  g.add(top);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + PI / 4;
    const leg = new THREE.Mesh(cyl(0.015, 0.018, h - 0.04, 5), toon('#6E4428'));
    leg.position.set(Math.cos(a) * r * 0.7, (h - 0.04) / 2, Math.sin(a) * r * 0.7);
    g.add(leg);
  }
  return g;
}

export function showcase() {
  const all = new THREE.Group();
  const walkers = new Set(['walk', 'run', 'pull', 'push', 'carry-pole', 'carry']);
  const eras = ['1930s', '1960s', '1980s', '1990s', '2020s'];
  const rows = eras.map(() => ({ still: 0, moving: 0 }));
  Object.keys(PRESETS).forEach((n, i) => {
    const spec = PRESETS[n];
    const r = Math.max(0, eras.findIndex((e) => n.endsWith(e)));
    const row = rows[r];
    // One block per era, left to right; walkers pace in lanes in front.
    const x0 = (r - 2) * 7.5;
    const p = createPerson(n, { seed: i + 1 });
    const act = spec.action || 'idle';
    p.setAction(act);
    all.add(p.root);
    if (walkers.has(act)) {
      // Back and forth along x in a lane of its own, turning to face the camera.
      const speed = spec.speed || (act === 'run' ? 2.2 : act === 'pull' ? 1.3 : 1.1);
      const span = 5;
      const z = 1.2 + row.moving * 0.75;
      let x = -span / 2 + row.moving * 1.3;
      let dir = 1;
      let turn = 0;
      row.moving++;
      p.root.position.set(x0 + x, 0, z);
      p.root.rotation.y = PI / 2;
      p.root.userData.update = (dt, t) => {
        if (turn > 0) {
          turn = Math.max(0, turn - dt);
          const k = smooth(1 - turn / 0.8);
          p.root.rotation.y = dir > 0 ? mix(-PI / 2, PI / 2, k) : mix(PI / 2, -PI / 2, k);
          p.update(dt, t, speed * 0.3);
          return;
        }
        x += dir * speed * dt;
        if ((dir > 0 && x > span / 2) || (dir < 0 && x < -span / 2)) {
          dir = -dir;
          turn = 0.8;
        }
        p.root.position.x = x0 + x;
        p.update(dt, t, speed);
      };
    } else {
      const x = x0 + row.still * 1.15 - 3.4;
      row.still++;
      p.root.position.set(x, 0, 0);
      const seat = { read: 0.45, sit: 0.45, fan: 0.3, pound: 0.3 }[act];
      if (act === 'pedal') {
        // A saddle on a post: the rider's root is the saddle top.
        p.root.position.y = 0.95 * p.height / 1.65;
        const s = stool(p.root.position.y, 0.1);
        s.position.set(x, 0, -0.04);
        all.add(s);
      } else if (seat) {
        const s = stool(seat * p.height / 1.65);
        s.position.set(x, 0, -0.04);
        all.add(s);
      }
      const speed = act === 'pedal' ? 2.5 : 0;
      p.root.userData.update = (dt, t) => p.update(dt, t, speed);
    }
  });
  return all;
}
