// Colour-blob tracker for the Heritage Lens.
// Each frame is shrunk to ~160px wide, every pixel close to the target hue is
// marked, and the trimmed bounding box of those pixels becomes the "house".
// A few consecutive hits lock on; a run of misses lets go. The box is smoothed
// so the overlay doesn't jitter.

// pad: how far the facade extends past the detected pink, as a fraction of the
// detected size (measured from the marker art). Custom colours use no padding.
export const DEFAULT_TARGET = {
  hue: 332, tol: 22, sMin: 0.3, vMin: 0.28,
  pad: { t: 0.022, b: 0.034, l: 0.01, r: 0.01 },
};

export function rgbToHsv(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max / 255 };
}

const lerp = (a, b, t) => a + (b - a) * t;
const lerpBox = (a, b, t) => ({
  x0: lerp(a.x0, b.x0, t),
  y0: lerp(a.y0, b.y0, t),
  x1: lerp(a.x1, b.x1, t),
  y1: lerp(a.y1, b.y1, t),
});

export function createDetector(target = DEFAULT_TARGET, opts = {}) {
  const sampleW = opts.sampleW || 160;
  const lockAfter = opts.lockAfter || 3;
  const releaseAfter = opts.releaseAfter || 12;
  const minCoverage = opts.minCoverage ?? 0.02;
  const minDensity = opts.minDensity ?? 0.22;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let mask = new Uint8Array(1);
  let hits = 0;
  let misses = 0;
  let locked = false;
  let box = null;

  const api = { info: null, mask, w: 0, h: 0 };

  api.process = (src, sw, sh) => {
    const w = sampleW;
    const h = Math.max(1, Math.round((sampleW * sh) / sw));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      mask = new Uint8Array(w * h);
    }
    ctx.drawImage(src, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data; // throws if the source is cross-origin

    const cols = new Uint32Array(w);
    const rows = new Uint32Array(h);
    let total = 0;
    const { hue, tol, sMin, vMin } = target;
    const vFloor = vMin * 255;

    for (let y = 0, i = 0, k = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i += 4, k++) {
        const r = px[i], g = px[i + 1], b = px[i + 2];
        const max = r > g ? (r > b ? r : b) : g > b ? g : b;
        const min = r < g ? (r < b ? r : b) : g < b ? g : b;
        const d = max - min;
        let on = 0;
        if (max >= vFloor && d > 0 && d >= sMin * max) {
          let hh;
          if (max === r) hh = ((g - b) / d) * 60;
          else if (max === g) hh = ((b - r) / d + 2) * 60;
          else hh = ((r - g) / d + 4) * 60;
          if (hh < 0) hh += 360;
          let diff = Math.abs(hh - hue);
          if (diff > 180) diff = 360 - diff;
          if (diff <= tol) {
            on = 1;
            cols[x]++;
            rows[y]++;
            total++;
          }
        }
        mask[k] = on;
      }
    }

    let found = false;
    let raw = null;
    const coverage = total / (w * h);
    let density = 0;
    if (total > 0) {
      // Grow outwards from the strongest row/column. Sparse rows (e.g. the tiled
      // ground floor) still count; isolated specks beyond a gap are ignored.
      const extent = (arr) => {
        const n = arr.length;
        let peak = 0;
        let pi = 0;
        for (let j = 0; j < n; j++) if (arr[j] > peak) { peak = arr[j]; pi = j; }
        const thr = Math.max(1.5, peak * 0.03);
        const gap = Math.max(4, Math.round(n * 0.06));
        let a = pi;
        let miss = 0;
        for (let j = pi - 1; j >= 0; j--) {
          if (arr[j] >= thr) { a = j; miss = 0; } else if (++miss > gap) break;
        }
        let b = pi;
        miss = 0;
        for (let j = pi + 1; j < n; j++) {
          if (arr[j] >= thr) { b = j; miss = 0; } else if (++miss > gap) break;
        }
        return [a, b + 1];
      };
      const [x0, x1] = extent(cols);
      const [y0, y1] = extent(rows);
      let inside = 0;
      for (let y = y0; y < y1; y++) for (let x = x0, k = y * w + x0; x < x1; x++, k++) inside += mask[k];
      const area = Math.max(1, (x1 - x0) * (y1 - y0));
      density = inside / area;
      const bw = (x1 - x0) / w;
      const bh = (y1 - y0) / h;
      found = inside / (w * h) >= minCoverage && density >= minDensity && bw >= 0.08 && bh >= 0.08;
      // The marker's pink stops just short of the facade edges; pad back out to them.
      const p = target.pad || { t: 0, b: 0, l: 0, r: 0 };
      const nx0 = x0 / w, nx1 = x1 / w, ny0 = y0 / h, ny1 = y1 / h;
      const ww = nx1 - nx0, hh = ny1 - ny0;
      raw = { x0: nx0 - p.l * ww, x1: nx1 + p.r * ww, y0: ny0 - p.t * hh, y1: ny1 + p.b * hh };
    }

    if (found) {
      hits++;
      misses = 0;
      // Light pre-smoothing only; the Lens applies a One Euro filter on top.
      box = box && locked ? lerpBox(box, raw, 0.7) : raw;
      if (hits >= lockAfter) locked = true;
    } else {
      misses++;
      hits = 0;
      if (misses >= releaseAfter) locked = false;
    }

    api.info = { coverage, density, total, found };
    api.mask = mask;
    api.w = w;
    api.h = h;
    return { locked, box, found };
  };

  return api;
}

// Average colour around a tapped point (nx, ny are 0..1 of the source frame).
export function sampleColor(src, sw, sh, nx, ny) {
  const w = 160;
  const h = Math.max(1, Math.round((w * sh) / sw));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(src, 0, 0, w, h);
  const cx = Math.min(w - 3, Math.max(2, Math.round(nx * w)));
  const cy = Math.min(h - 3, Math.max(2, Math.round(ny * h)));
  const d = ctx.getImageData(cx - 2, cy - 2, 5, 5).data;
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < d.length; i += 4) {
    r += d[i];
    g += d[i + 1];
    b += d[i + 2];
  }
  const n = d.length / 4;
  return rgbToHsv(r / n, g / n, b / n);
}

export function drawMask(canvas, det) {
  if (!det.w) return;
  canvas.width = det.w;
  canvas.height = det.h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(det.w, det.h);
  for (let k = 0; k < det.mask.length; k++) {
    const o = k * 4;
    const on = det.mask[k];
    img.data[o] = on ? 233 : 20;
    img.data[o + 1] = on ? 87 : 20;
    img.data[o + 2] = on ? 155 : 20;
    img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
}
