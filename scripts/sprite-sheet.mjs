// Dev helper: renders every sprite's frames into one contact sheet PNG.
import { writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
import { SPRITES } from '../src/street/sprites.js';

const cell = 160;
const ids = Object.keys(SPRITES);
const items = ids.flatMap((id) => SPRITES[id].frames.map((f, i) => ({ id: `${id}${SPRITES[id].frames.length > 1 ? ` ${i}` : ''}`, f, s: SPRITES[id] })));
const cols = 8;
const rows = Math.ceil(items.length / cols);
let body = `<rect width="${cols * cell}" height="${rows * cell}" fill="#EFE4D3"/>`;
items.forEach((it, k) => {
  const x = (k % cols) * cell;
  const y = Math.floor(k / cols) * cell;
  const sc = Math.min((cell - 30) / it.s.w, (cell - 30) / it.s.h);
  const inner = it.f.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace(/id="([^"]+)"/g, `id="$1_${k}"`).replace(/url\(#([^)]+)\)/g, `url(#$1_${k})`);
  body += `<g transform="translate(${x + 15} ${y + 8}) scale(${sc})">${inner}</g><text x="${x + cell / 2}" y="${y + cell - 6}" font-family="Arial" font-size="11" text-anchor="middle">${it.id}</text>`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cell}" height="${rows * cell}">${body}</svg>`;
const png = new Resvg(svg, { font: { loadSystemFonts: true } }).render().asPng();
writeFileSync(process.argv[2], png);
console.log('items', items.length);
