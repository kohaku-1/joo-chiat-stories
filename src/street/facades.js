// Facade textures for the 3D street: the same house illustration as the Lens,
// recoloured per era, with era details (bamboo blinds, iron grilles) and weathering.
import { houseBody, tilePattern, PAL, toDataUrl, loadImage } from '../art/art';
import { shade, mix, desat } from './colour';

export function makePalette(wall, shutter, { sat = 0 } = {}) {
  const base = PAL.pink;
  const w = desat(wall, sat);
  return {
    ...base,
    wall: w,
    shade: shade(w, 0.86),
    line: shade(w, 0.74),
    trim: desat(mix('#FFF6E8', w, 0.08), sat),
    shutter: desat(shutter, sat),
    shutterLine: shade(desat(shutter, sat), 0.7),
    accent: desat('#D9A944', sat),
    accentLine: desat('#A97E2A', sat),
    glass: desat('#FFE9B0', sat),
    glassLine: desat('#D2A23E', sat),
    roof: desat('#C8623A', sat * 0.8),
    roofLine: desat('#A24B2A', sat * 0.8),
    tileBg: desat('#FFF6E2', sat),
    tileA: desat('#2F5D8C', sat),
    tileB: desat('#3E8E7E', sat),
    tileC: desat('#E8B84A', sat),
    step: desat('#A39A90', sat),
    stepLine: desat('#8A8178', sat),
  };
}

function blinds() {
  // Bamboo chick blinds (bidai) over the porch.
  let s = `<rect x="34" y="332" width="332" height="58" fill="#C2A577" opacity="0.95"/>`;
  for (let x = 36; x < 366; x += 4) s += `<line x1="${x}" y1="332" x2="${x}" y2="390" stroke="#9A7E52" stroke-width="1.5"/>`;
  s += `<rect x="34" y="386" width="332" height="7" rx="3.5" fill="#7E6440"/>`;
  return s;
}

function grilles(p) {
  // Iron grilles fitted over windows (common later additions).
  let s = '';
  for (const x of [62, 238]) {
    for (let bx = x + 8; bx < x + 100; bx += 12)
      s += `<line x1="${bx}" y1="146" x2="${bx}" y2="262" stroke="${shade(p.wall, 0.4)}" stroke-width="2.5"/>`;
    s += `<line x1="${x}" y1="190" x2="${x + 100}" y2="190" stroke="${shade(p.wall, 0.4)}" stroke-width="2.5"/>`;
  }
  return s;
}

export function facadeSvg(p, { withBlinds = false, withGrilles = false } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 570" width="400" height="570"><defs>${tilePattern('f', p)}</defs>${houseBody(p, 'f')}${withGrilles ? grilles(p) : ''}${withBlinds ? blinds() : ''}</svg>`;
}

// Seeded random so each house weathers the same way every time.
function rng(seed) {
  let s = seed * 9301 + 49297;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function weather(ctx, w, h, amount, seed) {
  if (amount <= 0) return;
  const r = rng(seed);
  ctx.save();
  // Rain streaks from the cornices and window sills.
  for (let i = 0; i < 26 * amount; i++) {
    const x = r() * w;
    const y = [0.02, 0.48, 0.55][Math.floor(r() * 3)] * h;
    const len = (0.08 + r() * 0.25) * h;
    const g = ctx.createLinearGradient(0, y, 0, y + len);
    g.addColorStop(0, `rgba(60,50,40,${0.22 * amount})`);
    g.addColorStop(1, 'rgba(60,50,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 3 + r() * 9, len);
  }
  // Blotchy grime and damp near the ground.
  for (let i = 0; i < 40 * amount; i++) {
    ctx.fillStyle = `rgba(70,60,45,${0.06 * amount})`;
    ctx.beginPath();
    ctx.ellipse(r() * w, (0.3 + r() * 0.7) * h, 10 + r() * 40, 6 + r() * 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const damp = ctx.createLinearGradient(0, h * 0.85, 0, h);
  damp.addColorStop(0, 'rgba(50,45,35,0)');
  damp.addColorStop(1, `rgba(50,45,35,${0.35 * amount})`);
  ctx.fillStyle = damp;
  ctx.fillRect(0, h * 0.85, w, h * 0.15);
  ctx.restore();
}

const cache = new Map();

// Returns a canvas (512 x 730) for one house in one era.
export async function facadeCanvas(era, index) {
  const key = `${era.id}:${index}`;
  if (cache.has(key)) return cache.get(key);
  const wall = era.walls[index % era.walls.length];
  const shutter = era.shutters[index % era.shutters.length];
  // In the 1990s, some houses are freshly restored and some still faded.
  const restored = era.id === '1990s' && index % 2 === 0;
  const p = makePalette(wall, shutter, { sat: restored ? 0 : era.sat });
  const svg = facadeSvg(p, {
    withBlinds: (era.id === '1930s' && index % 2 === 0) || (era.id === '1960s' && index % 3 === 0),
    withGrilles: era.id === '1980s' || (era.id === '1990s' && !restored),
  });
  const img = await loadImage(toDataUrl(svg));
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 730;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, c.width, c.height);
  weather(ctx, c.width, c.height, restored ? 0 : era.grime, index * 17 + era.id.length);
  cache.set(key, c);
  return c;
}

// --- Simple procedural textures for walls, roads and gates ---

export function latticeCanvas(color) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#FFF8EC';
  ctx.fillRect(16, 18, 224, 92);
  // Ventilation-block lattice (as on Koon Seng Road front walls).
  ctx.strokeStyle = shade(color, 0.8);
  ctx.lineWidth = 4;
  for (let x = 16; x <= 240; x += 28) {
    for (let y = 18; y <= 110; y += 23) {
      ctx.beginPath();
      ctx.arc(x + 14, y + 11.5, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = shade(color, 0.7);
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 18, 224, 92);
  return c;
}

export function gateCanvas(color = '#2B2B2B') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 170;
  const ctx = c.getContext('2d');
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 10, 248, 156);
  ctx.beginPath();
  ctx.moveTo(128, 10);
  ctx.lineTo(128, 166);
  ctx.stroke();
  ctx.lineWidth = 3;
  for (let x = 20; x < 252; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 40);
    ctx.lineTo(x, 166);
    ctx.stroke();
  }
  for (const cx of [64, 192]) {
    ctx.beginPath();
    ctx.arc(cx, 40, 26, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, 40, 10, 0, Math.PI * 2);
    ctx.stroke();
  }
  return c;
}

export function roadCanvas(kind) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const base = { laterite: '#B5714A', worn: '#6F6A62', asphalt: '#55565A' }[kind] || '#55565A';
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  const r = rng(kind.length * 31);
  for (let i = 0; i < 2600; i++) {
    const v = r();
    ctx.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
    ctx.fillRect(r() * 256, r() * 256, 2, 2);
  }
  if (kind === 'laterite') {
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(120,70,40,0.25)';
      ctx.beginPath();
      ctx.ellipse(r() * 256, r() * 256, 6 + r() * 18, 3 + r() * 8, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return c;
}

export function tilesCanvas() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#C9B79A' : '#B8A07E';
      ctx.fillRect(x * 32, y * 32, 32, 32);
    }
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  for (let i = 0; i <= 128; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  return c;
}

export function roofCanvas() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#B8582F';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, y, 128, 3);
  }
  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, 0, 6, 128);
  }
  return c;
}
