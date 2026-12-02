// All illustrations are hand-built SVG so the prototype has no copyright issues.
// The pink house is the Heritage Lens marker: its wall colour (#E9579B, hue ~332deg)
// is what the camera tracks. Keep other pinks out of the marker art.

const PAL = {
  pink: {
    wall: '#E9579B', shade: '#CC4384', line: '#B8377A', trim: '#FFF3E3',
    shutter: '#2E7D74', shutterLine: '#1F5C55', door: '#5B3A2E', doorLine: '#3E271F',
    accent: '#E1B24C', accentLine: '#B88A2C', glass: '#FFE7A6', glassLine: '#D9A93F',
    roof: '#C8623A', roofLine: '#A24B2A', tileBg: '#FFF6E2', tileA: '#2F5D8C',
    tileB: '#3E8E7E', tileC: '#E8B84A', step: '#A39A90', stepLine: '#8A8178',
  },
  mint: {
    wall: '#93D3B8', shade: '#76BDA2', line: '#5FA58A', trim: '#FFF8EC',
    shutter: '#3D6FA0', shutterLine: '#2C5480', door: '#4E3A30', doorLine: '#33261F',
    accent: '#D8A640', accentLine: '#AE8228', glass: '#FFEBB5', glassLine: '#D2A23E',
    roof: '#C8623A', roofLine: '#A24B2A', tileBg: '#FFF8EA', tileA: '#3D6FA0',
    tileB: '#C7843B', tileC: '#3E8E7E', step: '#A39A90', stepLine: '#8A8178',
  },
  blue: {
    wall: '#94C4E6', shade: '#77AAD0', line: '#5F93BA', trim: '#FFF8EC',
    shutter: '#2E7D74', shutterLine: '#1F5C55', door: '#4E3A30', doorLine: '#33261F',
    accent: '#E1B24C', accentLine: '#B88A2C', glass: '#FFEBB5', glassLine: '#D2A23E',
    roof: '#C8623A', roofLine: '#A24B2A', tileBg: '#FFF8EA', tileA: '#2E7D74',
    tileB: '#E1B24C', tileC: '#2F5D8C', step: '#A39A90', stepLine: '#8A8178',
  },
  // Extra facades for wide street scenes (not used on the marker).
  butter: {
    wall: '#F2D07C', shade: '#DDB765', line: '#C79F4C', trim: '#FFF8EC',
    shutter: '#2E7D74', shutterLine: '#1F5C55', door: '#4E3A30', doorLine: '#33261F',
    accent: '#C7843B', accentLine: '#9E6526', glass: '#FFF1C9', glassLine: '#D2A23E',
    roof: '#C8623A', roofLine: '#A24B2A', tileBg: '#FFF8EA', tileA: '#2F5D8C',
    tileB: '#2E7D74', tileC: '#C7843B', step: '#A39A90', stepLine: '#8A8178',
  },
  peach: {
    wall: '#F3AE8A', shade: '#E09774', line: '#C98260', trim: '#FFF8EC',
    shutter: '#3D6FA0', shutterLine: '#2C5480', door: '#4E3A30', doorLine: '#33261F',
    accent: '#E1B24C', accentLine: '#B88A2C', glass: '#FFEBB5', glassLine: '#D2A23E',
    roof: '#C8623A', roofLine: '#A24B2A', tileBg: '#FFF8EA', tileA: '#3E8E7E',
    tileB: '#3D6FA0', tileC: '#E1B24C', step: '#A39A90', stepLine: '#8A8178',
  },
  then: {
    wall: '#CBAA80', shade: '#B59368', line: '#9C7B53', trim: '#EBDDC3',
    shutter: '#7A6248', shutterLine: '#5E4935', door: '#4B3829', doorLine: '#33261B',
    accent: '#A88A5C', accentLine: '#806640', glass: '#E6D3AC', glassLine: '#A88A5C',
    roof: '#8D6E52', roofLine: '#6E5540', tileBg: '#EADBC0', tileA: '#7D6446',
    tileB: '#957A57', tileC: '#B79B6E', step: '#8E8072', stepLine: '#776A5D',
  },
};

const R = (x, y, w, h, fill, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;

const flower = (cx, cy, r, fill, mid) =>
  [[0, -1], [1, 0], [0, 1], [-1, 0]]
    .map(([dx, dy]) => `<circle cx="${cx + dx * r * 0.8}" cy="${cy + dy * r * 0.8}" r="${r * 0.6}" fill="${fill}"/>`)
    .join('') + `<circle cx="${cx}" cy="${cy}" r="${r * 0.45}" fill="${mid}"/>`;

function tilePattern(id, p) {
  const c = (x, y) => `<circle cx="${x}" cy="${y}" r="4" fill="${p.tileA}"/>`;
  return `<pattern id="tile-${id}" width="18" height="18" patternUnits="userSpaceOnUse">
    <rect width="18" height="18" fill="${p.tileBg}"/>
    <rect width="18" height="18" fill="none" stroke="${p.tileA}" stroke-width="1.2"/>
    ${c(0, 0)}${c(18, 0)}${c(0, 18)}${c(18, 18)}
    <path d="M9 3.5 L11 9 L9 14.5 L7 9Z M3.5 9 L9 7 L14.5 9 L9 11Z" fill="${p.tileB}"/>
    <circle cx="9" cy="9" r="2" fill="${p.tileC}"/>
  </pattern>`;
}

function shutterWindow(x, y, w, h, p) {
  const r = w / 2, cx = x + r, ab = y + r;
  let s = `<path d="M${x - 6} ${y + h + 6} V${ab} A${r + 6} ${r + 6} 0 0 1 ${x + w + 6} ${ab} V${y + h + 6}Z" fill="${p.trim}"/>`;
  s += `<path d="M${x} ${ab} A${r} ${r} 0 0 1 ${x + w} ${ab}Z" fill="${p.glass}"/>`;
  for (let i = 1; i < 6; i++) {
    const a = Math.PI - (i * Math.PI) / 6;
    s += `<line x1="${cx}" y1="${ab}" x2="${(cx + r * Math.cos(a)).toFixed(1)}" y2="${(ab - r * Math.sin(a)).toFixed(1)}" stroke="${p.glassLine}" stroke-width="2.5"/>`;
  }
  s += `<path d="M${cx - 11} ${ab} A11 11 0 0 1 ${cx + 11} ${ab}Z" fill="${p.glassLine}"/>`;
  s += R(x, ab, w, 5, p.trim);
  const sy = ab + 5, sh = y + h - sy, lw = w / 2;
  for (const lx of [x, x + lw]) {
    s += `<rect x="${lx + 1}" y="${sy}" width="${lw - 2}" height="${sh}" fill="${p.shutter}" stroke="${p.shutterLine}" stroke-width="2"/>`;
    for (let ly = sy + 8; ly < sy + sh - 4; ly += 8)
      s += `<line x1="${lx + 6}" y1="${ly}" x2="${lx + lw - 6}" y2="${ly}" stroke="${p.shutterLine}" stroke-width="2"/>`;
  }
  return s;
}

function pilaster(x, y, w, h, p) {
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${p.wall}" stroke="${p.line}" stroke-width="2"/>` +
    `<line x1="${x + w / 2}" y1="${y + 58}" x2="${x + w / 2}" y2="${y + h - 18}" stroke="${p.line}" stroke-width="2"/>` +
    R(x - 4, y, w + 8, 10, p.trim) +
    R(x - 3, y + h - 10, w + 6, 10, p.trim) +
    flower(x + w / 2, y + 36, 7, p.trim, p.accent)
  );
}

function column(x, y, w, h, p, id) {
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${p.wall}" stroke="${p.line}" stroke-width="2"/>` +
    R(x - 2, y, w + 4, 12, p.trim) +
    flower(x + w / 2, y + 42, 7, p.trim, p.accent) +
    `<rect x="${x + 6}" y="${y + 136}" width="${w - 12}" height="78" fill="url(#tile-${id})" stroke="${p.trim}" stroke-width="2"/>`
  );
}

function pintuLeaf(x, y, w, p) {
  let s = `<path d="M${x} ${y + 14} Q${x + w / 2} ${y - 6} ${x + w} ${y + 14} V${y + 96} H${x} Z" fill="${p.accent}" stroke="${p.accentLine}" stroke-width="2"/>`;
  s += `<rect x="${x + 6}" y="${y + 24}" width="${w - 12}" height="30" rx="3" fill="none" stroke="${p.accentLine}" stroke-width="2"/>`;
  s += flower(x + w / 2, y + 39, 7, p.accentLine, p.door);
  s += `<rect x="${x + 6}" y="${y + 62}" width="${w - 12}" height="26" rx="3" fill="none" stroke="${p.accentLine}" stroke-width="2"/>`;
  for (let lx = x + 11; lx < x + w - 6; lx += 6)
    s += `<line x1="${lx}" y1="${y + 64}" x2="${lx}" y2="${y + 86}" stroke="${p.accentLine}" stroke-width="1.6"/>`;
  return s;
}

function sideWindow(x, y, w, h, p) {
  let s = R(x - 8, y - 16, w + 16, 8, p.trim);
  s += R(x - 5, y - 5, w + 10, h + 10, p.trim);
  s += R(x, y, w, h, p.door);
  for (let bx = x + 7; bx < x + w; bx += 9)
    s += `<line x1="${bx}" y1="${y}" x2="${bx}" y2="${y + h}" stroke="${p.trim}" stroke-width="2.5"/>`;
  for (const sx of [x - 19, x + w + 6]) {
    s += `<rect x="${sx}" y="${y - 3}" width="13" height="${h + 6}" fill="${p.shutter}" stroke="${p.shutterLine}" stroke-width="1.6"/>`;
    for (let ly = y + 5; ly < y + h; ly += 7)
      s += `<line x1="${sx + 3}" y1="${ly}" x2="${sx + 10}" y2="${ly}" stroke="${p.shutterLine}" stroke-width="1.5"/>`;
  }
  return s;
}

function thenExtras() {
  // Bamboo chick blinds (bidai) and hanging lanterns along the five-foot way
  let s = `<rect x="34" y="332" width="332" height="46" fill="#B59A6C"/>`;
  for (let x = 36; x < 366; x += 4)
    s += `<line x1="${x}" y1="332" x2="${x}" y2="378" stroke="#9A7E52" stroke-width="1.5"/>`;
  s += `<rect x="34" y="375" width="332" height="8" rx="4" fill="#7E6440"/>`;
  for (const cx of [100, 300]) {
    s += `<line x1="${cx}" y1="383" x2="${cx}" y2="392" stroke="#4A3626" stroke-width="2"/>`;
    s += `<ellipse cx="${cx}" cy="408" rx="13" ry="16" fill="#8A5A3A"/>`;
    s += R(cx - 8, 390, 16, 4, '#4A3626') + R(cx - 8, 422, 16, 4, '#4A3626');
    s += `<line x1="${cx}" y1="426" x2="${cx}" y2="442" stroke="#8A5A3A" stroke-width="2"/>`;
  }
  return s;
}

function houseBody(p, id, { then = false } = {}) {
  let s = R(0, 0, 400, 570, p.wall);
  // Parapet with plaster cartouche and swags
  s += R(0, 0, 400, 12, p.trim) + R(0, 50, 400, 10, p.trim);
  s += `<path d="M24 30 q38 20 76 0 M300 30 q38 20 76 0" stroke="${p.trim}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  s += `<ellipse cx="200" cy="31" rx="62" ry="16" fill="${p.trim}"/>`;
  s += `<ellipse cx="200" cy="31" rx="50" ry="10" fill="none" stroke="${p.accent}" stroke-width="2.5"/>`;
  s += flower(200, 31, 8, p.accent, p.line) + flower(160, 31, 4, p.accent, p.line) + flower(240, 31, 4, p.accent, p.line);
  // Upper floor
  for (const x of [8, 187, 366]) s += pilaster(x, 60, 26, 240, p);
  s += shutterWindow(62, 90, 100, 174, p) + shutterWindow(238, 90, 100, 174, p);
  for (const x of [56, 232]) {
    s += R(x, 274, 112, 20, p.trim);
    for (let i = 0; i < 6; i++) s += `<circle cx="${x + 12 + i * 17.6}" cy="284" r="5" fill="${p.shade}"/>`;
  }
  // Cornice over the five-foot way
  s += R(0, 300, 400, 10, p.trim) + R(0, 310, 400, 14, p.roof);
  for (let x = 6; x < 400; x += 12)
    s += `<line x1="${x}" y1="310" x2="${x}" y2="324" stroke="${p.roofLine}" stroke-width="2"/>`;
  s += R(0, 324, 400, 8, p.trim);
  // Ground floor (five-foot way)
  s += R(34, 332, 332, 220, p.shade);
  s += R(152, 348, 96, 204, p.trim);
  s += R(158, 353, 84, 17, p.glass);
  for (let x = 166; x < 242; x += 10)
    s += `<line x1="${x}" y1="353" x2="${x}" y2="370" stroke="${p.glassLine}" stroke-width="2"/>`;
  s += R(158, 374, 84, 178, p.door);
  for (const [x, y, h] of [[164, 382, 80], [202, 382, 80], [164, 470, 74], [202, 470, 74]])
    s += `<rect x="${x}" y="${y}" width="34" height="${h}" fill="none" stroke="${p.doorLine}" stroke-width="3"/>`;
  s += pintuLeaf(160, 422, 39, p) + pintuLeaf(201, 422, 39, p);
  s += sideWindow(62, 384, 70, 66, p) + sideWindow(268, 384, 70, 66, p);
  s += R(34, 462, 118, 6, p.trim) + R(248, 462, 118, 6, p.trim);
  s += `<rect x="34" y="468" width="118" height="84" fill="url(#tile-${id})"/><rect x="248" y="468" width="118" height="84" fill="url(#tile-${id})"/>`;
  for (const x of [0, 366]) s += column(x, 332, 34, 220, p, id);
  s += R(0, 552, 400, 18, p.step) + `<line x1="0" y1="560" x2="400" y2="560" stroke="${p.stepLine}" stroke-width="2"/>`;
  if (then) s += thenExtras();
  return s;
}

// Shared with the 3D street (src/street/facades.js).
export { houseBody, tilePattern, PAL };

// One house facade. `stretch` makes it fill any box (used for the AR overlay).
export function houseSvg(kind = 'pink', { stretch = false } = {}) {
  const p = PAL[kind];
  const then = kind === 'then';
  const size = stretch ? 'preserveAspectRatio="none"' : 'width="400" height="570"';
  const defs = then
    ? `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0.28  0 0 0 0 0.2  0 0 0 0 0.12  0 0 0 1 0"/></filter>
       <radialGradient id="vig" cx="50%" cy="50%" r="70%"><stop offset="55%" stop-color="#3C2A18" stop-opacity="0"/><stop offset="100%" stop-color="#3C2A18" stop-opacity="0.5"/></radialGradient>`
    : '';
  const overlay = then
    ? `<rect width="400" height="570" filter="url(#grain)" opacity="0.22"/><rect width="400" height="570" fill="url(#vig)"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 570" ${size}><defs>${tilePattern('h', p)}${defs}</defs>${houseBody(p, 'h', { then })}${overlay}</svg>`;
}

// The printable marker: three terrace houses, pink one in the middle.
export const STREET_W = 1200;
export const STREET_H = 760;
export const PINK_HOUSE = { x0: 400, y0: 150, x1: 800, y1: 720 }; // in street coords

// A row of terrace houses as SVG elements (no <svg> wrapper), 400 units per house.
// Returns { body, defs, w, h }.
export function houseRow(keys, { sky = true, idPrefix = 'r' } = {}) {
  const fy = 150;
  const w = keys.length * 400;
  const houses = keys.map((k, i) => [k, `${idPrefix}${i}`]);
  let defs = houses.map(([k, id]) => tilePattern(id, PAL[k])).join('');
  let s = '';
  if (sky) {
    defs += `<linearGradient id="${idPrefix}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF9F0"/><stop offset="1" stop-color="#F4E9D8"/></linearGradient>`;
    s += `<rect width="${w}" height="${STREET_H}" fill="url(#${idPrefix}sky)"/>`;
  }
  houses.forEach(([k], i) => {
    const p = PAL[k], x = i * 400;
    s += `<path d="M${x} ${fy} L${x + 14} ${fy - 48} H${x + 386} L${x + 400} ${fy} Z" fill="${p.roof}"/>`;
    for (let lx = x + 20; lx < x + 390; lx += 12)
      s += `<line x1="${lx}" y1="${fy - 46}" x2="${lx}" y2="${fy}" stroke="${p.roofLine}" stroke-width="2"/>`;
    s += `<rect x="${x + 10}" y="${fy - 54}" width="380" height="8" rx="3" fill="${p.roofLine}"/>`;
  });
  houses.forEach(([k, id], i) => {
    s += `<g transform="translate(${i * 400} ${fy})">${houseBody(PAL[k], id)}</g>`;
  });
  for (let i = 1; i < keys.length; i++) s += R(i * 400 - 4, fy - 60, 8, 720 - fy + 60, '#F3E4CC');
  s += R(0, 720, w, 18, '#CDBFAB') + R(0, 738, w, 8, '#8F867B') + R(0, 746, w, 14, '#5F5A54');
  return { body: s, defs, w, h: STREET_H };
}

// Collectible-card hero: a street of houses on jade, calm on the left for text.
// The left edge is plain jade (#0F5E57) so it melts into a jade pass background.
export function walletHeroSvg(W, H, { fade = true, texture = false, bg = '#0F5E57' } = {}) {
  const row = houseRow(['butter', 'mint', 'pink', 'blue', 'peach'], { sky: false, idPrefix: 'w' });
  const rowH = H * 1.12;
  const s = rowH / row.h;
  const rowW = row.w * s;
  const x = W - rowW * 0.9;
  const y = H - rowH + H * 0.13;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
    <defs>${row.defs}
      <pattern id="dots" width="${H / 7}" height="${H / 7}" patternUnits="userSpaceOnUse"><circle cx="${H / 14}" cy="${H / 14}" r="${H / 90}" fill="#FFF3E3" opacity="0.14"/></pattern>
      <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${bg}"/><stop offset="0.36" stop-color="${bg}"/><stop offset="0.68" stop-color="${bg}" stop-opacity="0"/></linearGradient>
      <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A4540" stop-opacity="0"/><stop offset="1" stop-color="#0A4540" stop-opacity="0.35"/></linearGradient>
    </defs>
    <clipPath id="frame"><rect width="${W}" height="${H}"/></clipPath>
    <rect width="${W}" height="${H}" fill="${bg}"/>
    ${texture ? `<rect width="${W}" height="${H}" fill="url(#dots)"/>` : ''}
    <g clip-path="url(#frame)"><g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(5)})">${row.body}</g></g>
    ${fade ? `<rect width="${W}" height="${H}" fill="url(#fade)"/>` : ''}
    ${texture ? `<rect width="${W}" height="${H}" fill="url(#glow)"/>` : ''}
  </svg>`;
}

// Square-ish thumbnail: the pink house on jade.
export function walletThumbSvg(S) {
  const p = PAL.pink;
  const hh = S * 0.86;
  const hw = hh * (400 / 570);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">
    <defs>${tilePattern('t', p)}</defs>
    <rect width="${S}" height="${S}" rx="${S * 0.12}" fill="#0F5E57"/>
    <g transform="translate(${(S - hw) / 2} ${S - hh}) scale(${hw / 400})">${houseBody(p, 't')}</g>
  </svg>`;
}

export function streetSvg() {
  const fy = 150;
  const houses = [['mint', 'l'], ['pink', 'c'], ['blue', 'r']];
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${STREET_W} ${STREET_H}" width="${STREET_W}" height="${STREET_H}"><defs>`;
  s += houses.map(([k, id]) => tilePattern(id, PAL[k])).join('');
  s += `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF9F0"/><stop offset="1" stop-color="#F4E9D8"/></linearGradient></defs>`;
  s += `<rect width="${STREET_W}" height="${STREET_H}" fill="url(#sky)"/>`;
  houses.forEach(([k], i) => {
    const p = PAL[k], x = i * 400;
    s += `<path d="M${x} ${fy} L${x + 14} ${fy - 48} H${x + 386} L${x + 400} ${fy} Z" fill="${p.roof}"/>`;
    for (let lx = x + 20; lx < x + 390; lx += 12)
      s += `<line x1="${lx}" y1="${fy - 46}" x2="${lx}" y2="${fy}" stroke="${p.roofLine}" stroke-width="2"/>`;
    s += `<rect x="${x + 10}" y="${fy - 54}" width="380" height="8" rx="3" fill="${p.roofLine}"/>`;
  });
  houses.forEach(([k, id], i) => {
    s += `<g transform="translate(${i * 400} ${fy})">${houseBody(PAL[k], id)}</g>`;
  });
  for (const x of [400, 800]) s += R(x - 4, fy - 60, 8, 720 - fy + 60, '#F3E4CC');
  s += R(0, 720, STREET_W, 18, '#CDBFAB') + R(0, 738, STREET_W, 8, '#8F867B') + R(0, 746, STREET_W, 14, '#5F5A54');
  return s + '</svg>';
}

// Portuguese-style azulejo tiles, used for the Eurasian season.
export function azulejoSvg() {
  const b = '#1F4E8C';
  const tile = `<pattern id="az" width="60" height="60" patternUnits="userSpaceOnUse">
    <rect width="60" height="60" fill="#F6F8FC"/>
    <rect width="60" height="60" fill="none" stroke="#C9D5EA" stroke-width="1"/>
    <circle cx="30" cy="30" r="14" fill="none" stroke="${b}" stroke-width="3"/>
    <path d="M30 18 C34 24 34 36 30 42 C26 36 26 24 30 18Z M18 30 C24 26 36 26 42 30 C36 34 24 34 18 30Z" fill="${b}"/>
    <circle cx="30" cy="30" r="3.5" fill="#F6F8FC"/>
    <path d="M0 10 A10 10 0 0 0 10 0 M50 0 A10 10 0 0 0 60 10 M60 50 A10 10 0 0 0 50 60 M10 60 A10 10 0 0 0 0 50" fill="none" stroke="${b}" stroke-width="3"/>
  </pattern>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><defs>${tile}</defs><rect width="240" height="240" fill="url(#az)"/></svg>`;
}

export function stampSvg({ label, color = '#C23C7C', glyph = 'house' }) {
  const text = `JOO CHIAT STORIES · ${label} · `;
  const house = `<g fill="${color}"><path d="M70 128 V96 a30 30 0 0 1 60 0 V128 Z"/><path d="M84 128 V100 a16 16 0 0 1 32 0 V128 Z" fill="#FFFDF9"/><rect x="93" y="110" width="14" height="18" fill="${color}"/><rect x="62" y="126" width="76" height="6" rx="3"/></g>`;
  const tiles = `<g fill="none" stroke="${color}" stroke-width="5"><circle cx="100" cy="102" r="22"/><path d="M100 80 C108 92 108 112 100 124 C92 112 92 92 100 80Z M78 102 C90 94 110 94 122 102 C110 110 90 110 78 102Z" fill="${color}" stroke="none"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
    <defs><path id="ring" d="M100 100 m-74 0 a74 74 0 1 1 148 0 a74 74 0 1 1 -148 0"/></defs>
    <circle cx="100" cy="100" r="94" fill="none" stroke="${color}" stroke-width="6"/>
    <circle cx="100" cy="100" r="62" fill="none" stroke="${color}" stroke-width="2.5"/>
    <text font-family="Georgia, serif" font-size="15" font-weight="700" letter-spacing="2" fill="${color}"><textPath href="#ring">${text}${text}</textPath></text>
    ${glyph === 'tiles' ? tiles : house}
  </svg>`;
}

// Event badge: a gold medallion with a Nyonya kueh chang (pyramid rice dumpling).
export function badgeSvg({ locked = false } = {}) {
  const gold = locked ? '#CFC8BC' : '#E1B24C';
  const goldDark = locked ? '#A39C92' : '#A8741C';
  const leaf = locked ? '#B9B3AA' : '#5E8A3A';
  const leafDark = locked ? '#9A948B' : '#3F6A2A';
  const text = 'KUEH CHANG MAKER · SEASON 1 · ';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240" width="200" height="240">
    <defs><path id="br" d="M100 106 m-66 0 a66 66 0 1 1 132 0 a66 66 0 1 1 -132 0"/>
      <radialGradient id="bg" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="${locked ? '#E4DFD6' : '#F6D98A'}"/><stop offset="1" stop-color="${gold}"/></radialGradient></defs>
    <path d="M62 160 L44 236 L70 222 L84 240 L96 176 Z" fill="${locked ? '#BDB6AC' : '#B8377A'}"/>
    <path d="M138 160 L156 236 L130 222 L116 240 L104 176 Z" fill="${locked ? '#ADA79E' : '#0F5E57'}"/>
    <circle cx="100" cy="106" r="92" fill="${goldDark}"/>
    <circle cx="100" cy="106" r="86" fill="url(#bg)"/>
    <circle cx="100" cy="106" r="54" fill="none" stroke="${goldDark}" stroke-width="2.5"/>
    <text font-family="Georgia, serif" font-size="13" font-weight="700" letter-spacing="1.6" fill="${goldDark}"><textPath href="#br">${text}${text}</textPath></text>
    <path d="M100 66 L134 132 L66 132 Z" fill="${leaf}"/>
    <path d="M100 66 L118 132 M100 66 L82 132 M76 112 L124 112" stroke="${leafDark}" stroke-width="2.5" fill="none"/>
    <path d="M90 96 Q100 104 110 96" stroke="#F4EFE4" stroke-width="3" fill="none"/>
    <path d="M100 60 L100 48" stroke="${goldDark}" stroke-width="3"/>
  </svg>`;
}

export const LOGO_SVG =`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" rx="16" fill="#0F5E57"/><path d="M17 51V30a15 15 0 0 1 30 0v21z" fill="#E9579B"/><path d="M24 51V32a8 8 0 0 1 16 0v19z" fill="#FFF3E3"/><path d="M28.5 51V41h7v10z" fill="#E1B24C"/><rect x="13" y="49" width="38" height="4" rx="2" fill="#FFF3E3"/></svg>`;

export const toDataUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

export const STREET_URL = toDataUrl(streetSvg());
export const HOUSE_NOW_URL = toDataUrl(houseSvg('pink'));
export const HOUSE_THEN_URL = toDataUrl(houseSvg('then'));
export const HOUSE_THEN_STRETCH_URL = toDataUrl(houseSvg('then', { stretch: true }));
export const AZULEJO_URL = toDataUrl(azulejoSvg());
export const WALLET_HERO_URL = toDataUrl(walletHeroSvg(1125, 369, { bg: '#0B3B36' }));
export const LOGO_URL = toDataUrl(LOGO_SVG);
export const STAMP_PERANAKAN_URL = toDataUrl(stampSvg({ label: 'PERANAKAN HOUSES' }));
export const BADGE_URL = toDataUrl(badgeSvg());
export const BADGE_LOCKED_URL = toDataUrl(badgeSvg({ locked: true }));
export const STAMP_EURASIAN_URL =toDataUrl(stampSvg({ label: 'EURASIAN QUARTER', color: '#1F4E8C', glyph: 'tiles' }));

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

// Draw an SVG once into a bitmap so animating it every frame stays cheap.
export async function rasterize(url, w, h) {
  const img = await loadImage(url);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  return c;
}
