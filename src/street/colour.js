// Small colour helpers for generating era palettes.
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgbToHex = ([r, g, b]) => `#${[r, g, b].map((v) => clamp(v).toString(16).padStart(2, '0')).join('')}`;

export const shade = (hex, f) => rgbToHex(hexToRgb(hex).map((v) => v * f));

export const mix = (a, b, t) => {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
};

// Pull a colour towards grey (t = 0 keeps it, 1 = fully grey).
export const desat = (hex, t) => {
  const [r, g, b] = hexToRgb(hex);
  const l = 0.3 * r + 0.59 * g + 0.11 * b;
  return rgbToHex([r + (l - r) * t, g + (l - g) * t, b + (l - b) * t]);
};
