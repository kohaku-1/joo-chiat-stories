// Flat SVG characters and props for the 3D street. Each sprite has a few frames
// (for simple animation), an SVG size and a real-world height in metres.
// All art is original illustration, drawn in the same style as the facades.

const SKIN = { a: '#E6B48C', b: '#D39C72', c: '#B98058', d: '#F0C7A2' };

const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

// Batik-like sarong pattern.
const batik = (id, base, motif) => `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse">
  <rect width="12" height="12" fill="${base}"/><circle cx="6" cy="6" r="2.6" fill="${motif}"/>
  <path d="M0 0 L3 3 M12 0 L9 3 M0 12 L3 9 M12 12 L9 9" stroke="${motif}" stroke-width="1.2"/></pattern>`;

function arm(x, y, angle, sleeve, skin, { sleeveLen = 24, hold = '' } = {}) {
  return `<g transform="translate(${x} ${y}) rotate(${angle})">
    <rect x="-5" y="0" width="10" height="${sleeveLen + 2}" rx="5" fill="${sleeve}"/>
    <rect x="-4.3" y="${sleeveLen}" width="8.6" height="${50 - sleeveLen}" rx="4.3" fill="${skin}"/>
    <circle cx="0" cy="51" r="5.4" fill="${skin}"/>${hold}</g>`;
}

function head(o) {
  const { skin, hair = '#1E1A1A', hairStyle = 'short', hat = null } = o;
  let back = '';
  let front = '';
  if (hairStyle === 'bun') back = `<circle cx="50" cy="14" r="8" fill="${hair}"/><rect x="47" y="8" width="6" height="2.4" fill="#D9A944"/>`;
  if (hairStyle === 'long') back = `<path d="M37 24 Q36 52 42 58 L58 58 Q64 52 63 24 Z" fill="${hair}"/>`;
  if (hairStyle === 'bun' || hairStyle === 'long') front = `<path d="M37.5 27 Q38 13 50 13 Q62 13 62.5 27 Q57 19 50 19 Q43 19 37.5 27 Z" fill="${hair}"/>`;
  if (hairStyle === 'short') front = `<path d="M37.5 27 Q37 13 50 13.5 Q63 13 62.5 27 Q60 18 50 18.5 Q40 18 37.5 27 Z" fill="${hair}"/>`;
  if (hairStyle === 'grey') front = `<path d="M37.5 27 Q37 14 50 14.5 Q63 14 62.5 27 Q60 19 50 19.5 Q40 19 37.5 27 Z" fill="#CFCAC2"/>`;
  let h = '';
  if (hat === 'sunhat') h = `<ellipse cx="50" cy="17" rx="20" ry="4.5" fill="#E9D7A8"/><path d="M41 17 Q42 7 50 7 Q58 7 59 17 Z" fill="#E9D7A8"/><rect x="41" y="13" width="18" height="3" fill="#C2577B"/>`;
  if (hat === 'cap') h = `<path d="M38 20 Q39 10 50 10 Q61 10 62 20 Z" fill="${o.capColor || '#2E5D8C'}"/><path d="M50 19 L68 21 L62 23 Z" fill="${o.capColor || '#2E5D8C'}"/>`;
  if (hat === 'songkok') h = `<rect x="39.5" y="9" width="21" height="10" rx="2" fill="#1C1C22"/>`;
  if (hat === 'terendak') h = `<path d="M26 20 L50 5 L74 20 Q50 25 26 20 Z" fill="#D9C08A"/><path d="M50 5 L50 20" stroke="#B39A62" stroke-width="1"/>`;
  if (hat === 'helmet') h = `<path d="M37 25 Q37 9 50 9 Q63 9 63 25 Z" fill="${o.capColor || '#C94040'}"/><rect x="38" y="20" width="24" height="5" fill="#2A2A2A" opacity="0.6"/>`;
  return `${back}<rect x="46" y="37" width="8" height="10" fill="${skin}"/>
    <ellipse cx="50" cy="28" rx="12.5" ry="13.5" fill="${skin}"/>
    <circle cx="45.5" cy="29" r="1.5" fill="#2A1E1A"/><circle cx="54.5" cy="29" r="1.5" fill="#2A1E1A"/>
    <path d="M47 35 Q50 37 53 35" stroke="#8A4A3A" stroke-width="1.2" fill="none"/>${front}${h}`;
}

// A standing/walking person, front view, feet at y=198 in a 100x200 box.
// leg: -1..1 walking phase. armL/armR: outward angle in degrees.
export function person(o) {
  const {
    skin = SKIN.b, top = '#F4F1EA', topStyle = 'shirt', bottom = '#2E3A4A', bottomStyle = 'trousers',
    sarong = null, leg = 0, armL = 6, armR = 6, holdL = '', holdR = '', sleeveLen = 24, seated = false, id = 'p',
  } = o;
  let defs = '';
  let legs = '';
  const lift = (v) => Math.max(0, v) * 7;
  if (seated) {
    // Seated on a low stool: knees forward, sarong spread.
    legs = `<path d="M30 104 L70 104 L82 150 L18 150 Z" fill="${sarong ? `url(#${id}b)` : bottom}"/>
      <ellipse cx="34" cy="152" rx="8" ry="4" fill="#3A2A22"/><ellipse cx="66" cy="152" rx="8" ry="4" fill="#3A2A22"/>`;
    if (sarong) defs += batik(`${id}b`, sarong[0], sarong[1]);
  } else if (bottomStyle === 'sarong') {
    defs += batik(`${id}b`, (sarong || ['#3D5A4A', '#C9A24A'])[0], (sarong || ['#3D5A4A', '#C9A24A'])[1]);
    legs = `<ellipse cx="${43 - leg * 2}" cy="${196 - lift(leg)}" rx="6.5" ry="3.2" fill="#3A2A22"/>
      <ellipse cx="${57 - leg * 2}" cy="${196 - lift(-leg)}" rx="6.5" ry="3.2" fill="#3A2A22"/>
      <path d="M33 102 L67 102 L${69 + leg * 1.5} 192 L${31 + leg * 1.5} 192 Z" fill="url(#${id}b)"/>`;
  } else {
    const shortsLen = bottomStyle === 'shorts' ? 30 : 0;
    const legPart = (x, l) => `<rect x="${x - 6}" y="104" width="12" height="${90 - l}" rx="5" fill="${shortsLen ? skin : bottom}"/>
      ${shortsLen ? `<rect x="${x - 6.5}" y="102" width="13" height="${shortsLen}" rx="3" fill="${bottom}"/>` : ''}
      <ellipse cx="${x}" cy="${195 - l}" rx="7" ry="3.4" fill="#2A2420"/>`;
    legs = `<rect x="33" y="98" width="34" height="14" fill="${bottom}"/>${legPart(43 + leg * 2, lift(leg))}${legPart(57 + leg * 2, lift(-leg))}`;
  }
  let torso;
  if (topStyle === 'kebaya') {
    torso = `<path d="M32 50 Q50 43 68 50 L71 122 L50 132 L29 122 Z" fill="${top}"/>
      <path d="M29 122 L50 132 L71 122" stroke="#FFFFFF" stroke-width="2.4" stroke-dasharray="2 2" fill="none"/>
      <path d="M50 48 L50 128" stroke="#FFFFFF" stroke-width="1.5" stroke-dasharray="2 2"/>
      <circle cx="50" cy="62" r="2.6" fill="#D9A944"/><circle cx="50" cy="74" r="2.2" fill="#D9A944"/><circle cx="50" cy="86" r="2.2" fill="#D9A944"/>`;
  } else if (topStyle === 'jacket') {
    torso = `<path d="M32 50 Q50 43 68 50 L69 112 L31 112 Z" fill="${top}"/>
      <path d="M50 47 L50 112" stroke="#D8D2C6" stroke-width="1.6"/>
      <circle cx="50" cy="62" r="1.8" fill="#C9A24A"/><circle cx="50" cy="76" r="1.8" fill="#C9A24A"/><circle cx="50" cy="90" r="1.8" fill="#C9A24A"/>`;
  } else if (topStyle === 'singlet') {
    torso = `<path d="M38 48 Q50 46 62 48 L66 106 L34 106 Z" fill="${top}"/>`;
  } else {
    torso = `<path d="M33 50 Q50 44 67 50 L68 106 L32 106 Z" fill="${top}"/>`;
  }
  const armsUnder = `${arm(33, 52, armL, topStyle === 'singlet' ? skin : top, skin, { sleeveLen: topStyle === 'singlet' ? 2 : sleeveLen, hold: holdL })}`;
  const armsOver = `${arm(67, 52, -armR, topStyle === 'singlet' ? skin : top, skin, { sleeveLen: topStyle === 'singlet' ? 2 : sleeveLen, hold: holdR })}`;
  return `<defs>${defs}</defs>${legs}${armsUnder}${torso}${armsOver}${head(o)}`;
}

const place = (x, y, s, inner) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;

// --- Props ---
const mortar = (x, y) => `<g transform="translate(${x} ${y})">
  <path d="M-20 0 Q-18 18 0 20 Q18 18 20 0 Z" fill="#8E8A84"/><ellipse cx="0" cy="0" rx="20" ry="6" fill="#A7A39C"/><ellipse cx="0" cy="0" rx="14" ry="3.5" fill="#B5462E"/></g>`;
const pestle = `<rect x="-3.5" y="44" width="7" height="30" rx="3.5" fill="#7E7A74" transform="rotate(180 0 52)"/>`;
const stove = (x, y) => `<g transform="translate(${x} ${y})">
  <path d="M-18 0 L18 0 L14 30 L-14 30 Z" fill="#A85A32"/><rect x="-10" y="10" width="20" height="9" rx="2" fill="#FF8A3D"/><rect x="-7" y="12" width="14" height="5" fill="#FFD36B"/>
  <rect x="-20" y="-16" width="40" height="16" fill="#D8B47A"/><rect x="-20" y="-32" width="40" height="16" fill="#CFA86C"/>
  <path d="M-20 -32 Q0 -46 20 -32 Z" fill="#E2C38E"/><path d="M-20 -16 L20 -16" stroke="#A7834C" stroke-width="2"/></g>`;
const tingkat = `<g transform="translate(0 52)"><rect x="-9" y="2" width="18" height="10" fill="#E8EEF2"/><rect x="-9" y="12" width="18" height="10" fill="#D7E4EC"/>
  <rect x="-9" y="22" width="18" height="10" fill="#E8EEF2"/><circle cx="0" cy="17" r="2.5" fill="#D46A7E"/><circle cx="0" cy="27" r="2.5" fill="#6AA884"/>
  <path d="M-8 2 L-8 -8 L8 -8 L8 2" stroke="#9AA6AD" stroke-width="2" fill="none"/></g>`;
const fan = `<path d="M0 52 L-12 40 Q0 32 12 40 Z" fill="#E8C35C"/>`;
const mould = `<g transform="translate(0 50)"><rect x="-10" y="-2" width="20" height="10" rx="2" fill="#8B5A33"/><ellipse cx="0" cy="3" rx="6" ry="3.5" fill="#6E4426"/></g>`;
const phone = `<rect x="-4" y="44" width="8" height="13" rx="1.5" fill="#1F2933"/>`;
const clapper = `<g transform="translate(0 50)"><rect x="-3" y="-2" width="6" height="22" rx="3" fill="#C9A86A"/></g>`;
const stick = `<g transform="translate(0 50)"><rect x="-1.5" y="-14" width="3" height="18" fill="#8B6B3E"/></g>`;
const roller = `<g transform="translate(0 50)"><rect x="-1.5" y="-40" width="3" height="40" fill="#8B6B3E"/><rect x="-9" y="-48" width="18" height="9" rx="3" fill="#F2EEE4"/></g>`;
const newspaper = (up) => `<g transform="translate(50 ${up ? 66 : 82})"><rect x="-24" y="-16" width="48" height="32" fill="#F1EDE2"/><path d="M-20 -10 H-4 M-20 -4 H-4 M-20 2 H-4 M4 -10 H20 M4 -4 H20 M4 2 H20 M4 8 H16" stroke="#8A867C" stroke-width="2"/><path d="M0 -16 V16" stroke="#C9C3B5" stroke-width="1.5"/></g>`;

// --- Sprite catalogue ---
const P = (o) => svg(100, 200, person(o));

export const SPRITES = {
  nyonyaPound: {
    meters: 1.25, w: 120, h: 170,
    frames: [0, 1].map((f) => svg(120, 170, `${place(10, 0, 1, person({ id: 'np', skin: SKIN.a, hairStyle: 'bun', top: '#F6D8E2', topStyle: 'kebaya', seated: true, sarong: ['#2F5D50', '#E1B24C'], armL: 20, armR: f ? 150 : 115, holdR: pestle }))}${mortar(84, 140)}`)),
    fact: 'rempah',
  },
  nyonyaSteam: {
    meters: 1.7, w: 150, h: 200,
    frames: [0, 1].map((f) => svg(150, 200, `${stove(112, 160)}${place(0, 0, 1, person({ id: 'ns', skin: SKIN.d, hairStyle: 'bun', top: '#DDEBF3', topStyle: 'kebaya', bottomStyle: 'sarong', sarong: ['#6B3A4A', '#E8C35C'], armL: 10, armR: f ? 70 : 50, holdR: fan }))}`)),
    fact: 'steam',
  },
  nyonyaMould: {
    meters: 1.25, w: 160, h: 170,
    frames: [0, 1].map((f) => svg(160, 170, `${place(0, 0, 1, person({ id: 'nm', skin: SKIN.b, hairStyle: 'bun', top: '#FFF1C9', topStyle: 'kebaya', seated: true, sarong: ['#3D4E7A', '#E2A0B8'], armL: 12, armR: f ? 60 : 40, holdR: mould }))}
      <rect x="92" y="118" width="64" height="8" fill="#8B5A33"/><rect x="96" y="126" width="5" height="30" fill="#6E4426"/><rect x="147" y="126" width="5" height="30" fill="#6E4426"/>
      ${[100, 116, 132].map((x) => `<rect x="${x}" y="108" width="14" height="10" rx="2" fill="#5E9E4A"/><ellipse cx="${x + 7}" cy="110" rx="5.5" ry="4" fill="#D8343E"/>`).join('')}`)),
    fact: 'angku',
  },
  nyonyaWalk: {
    meters: 1.62, w: 100, h: 200,
    frames: [-1, 1].map((l) => P({ id: 'nw', skin: SKIN.a, hairStyle: 'bun', top: '#E9F3E1', topStyle: 'kebaya', bottomStyle: 'sarong', sarong: ['#7A3D3D', '#E8C35C'], leg: l, armL: 4, armR: 14, holdR: tingkat })),
    fact: 'tingkat',
  },
  baba: {
    meters: 1.72, w: 100, h: 200,
    frames: [-1, 1].map((l) => P({ id: 'bb', skin: SKIN.b, hairStyle: 'short', top: '#F7F4EC', topStyle: 'jacket', bottom: '#2B2D35', leg: l, armL: 6 + l * 6, armR: 6 - l * 6 })),
    fact: 'trishaw',
  },
  hawkerCart: {
    meters: 1.95, w: 170, h: 200,
    frames: [0, 1].map((f) => svg(170, 200, `${place(35, f ? 2 : 0, 1, person({ id: 'hc', skin: SKIN.c, hairStyle: 'short', hat: 'terendak', top: '#F2EEE4', topStyle: 'singlet', bottom: '#3A4A5A', armL: 30, armR: 30 }))}
      <rect x="15" y="118" width="140" height="44" rx="4" fill="#7A4A2A"/><rect x="15" y="118" width="140" height="8" fill="#5A3420"/>
      <rect x="25" y="76" width="90" height="42" fill="#DCEAF0" opacity="0.85" stroke="#5A3420" stroke-width="3"/>
      ${[35, 55, 75, 95].map((x) => `<path d="M${x} 112 q4 -10 8 0 q4 -10 8 0" stroke="#E8C35C" stroke-width="2.4" fill="none"/>`).join('')}
      <rect x="122" y="88" width="26" height="30" rx="4" fill="#9AA6AD"/><ellipse cx="135" cy="88" rx="13" ry="4" fill="#C2CCD2"/>
      <circle cx="22" cy="170" r="20" fill="#2A2420"/><circle cx="22" cy="170" r="8" fill="#8B6B3E"/>
      <circle cx="148" cy="170" r="20" fill="#2A2420"/><circle cx="148" cy="170" r="8" fill="#8B6B3E"/>
      <rect x="40" y="128" width="70" height="20" fill="#C9A24A"/><text x="75" y="143" font-family="Georgia" font-size="13" font-weight="700" fill="#5A3420" text-anchor="middle">MEE</text>`)),
    fact: 'toktok',
  },
  clapperBoy: {
    meters: 1.2, w: 100, h: 200,
    frames: [0, 1].map((f) => P({ id: 'cb', skin: SKIN.c, hairStyle: 'short', top: '#F2EEE4', topStyle: 'singlet', bottom: '#6A5A3A', bottomStyle: 'shorts', leg: f ? 1 : -1, armL: 40, armR: f ? 70 : 40, holdL: clapper, holdR: stick })),
    fact: 'toktok',
  },
  basketSeller: {
    meters: 1.7, w: 160, h: 200,
    frames: [-1, 1].map((l) => svg(160, 200, `<path d="M10 46 L150 ${46 + l * 2}" stroke="#8B6B3E" stroke-width="5"/>
      <path d="M18 48 L12 120 M18 48 L28 120 M142 48 L132 120 M142 48 L152 120" stroke="#6E5A3A" stroke-width="1.5"/>
      <path d="M4 120 L36 120 L32 146 L8 146 Z" fill="#C9A86A"/><path d="M124 120 L156 120 L152 146 L128 146 Z" fill="#C9A86A"/>
      <ellipse cx="20" cy="120" rx="16" ry="5" fill="#5E9E4A"/><ellipse cx="140" cy="120" rx="16" ry="5" fill="#5E9E4A"/>
      ${place(30, 0, 1, person({ id: 'bs', skin: SKIN.c, hairStyle: 'short', hat: 'songkok', top: '#E8E2D2', topStyle: 'shirt', bottomStyle: 'sarong', sarong: ['#4A5A7A', '#C9A24A'], leg: l, armL: 120, armR: 120 }))}`)),
    fact: 'hawker',
  },
  kuehChangStall: {
    meters: 2.2, w: 190, h: 200,
    frames: [0, 1].map((f) => svg(190, 200, `<rect x="20" y="30" width="5" height="150" fill="#8B6B3E"/><rect x="165" y="30" width="5" height="150" fill="#8B6B3E"/><rect x="18" y="30" width="154" height="5" fill="#8B6B3E"/>
      ${[40, 58, 76, 94, 112, 130, 148].map((x, i) => `<path d="M${x} 35 L${x} ${50 + (i % 2) * 10}" stroke="#6E5A3A" stroke-width="1.5"/><path d="M${x - 8} ${58 + (i % 2) * 10} L${x} ${46 + (i % 2) * 10} L${x + 8} ${58 + (i % 2) * 10} Z" fill="${i % 3 ? '#6E8A3A' : '#8A7A3A'}"/>`).join('')}
      <rect x="40" y="120" width="110" height="10" fill="#8B5A33"/><rect x="46" y="130" width="6" height="50" fill="#6E4426"/><rect x="138" y="130" width="6" height="50" fill="#6E4426"/>
      ${[56, 76, 96, 116].map((x) => `<path d="M${x} 120 L${x + 7} 106 L${x + 14} 120 Z" fill="#6E8A3A"/>`).join('')}
      <rect x="30" y="80" width="72" height="18" fill="#F6E7C1" stroke="#8B5A33" stroke-width="2"/><text x="66" y="93" font-family="Georgia" font-size="10" font-weight="700" fill="#8B2E2E" text-anchor="middle">KUEH CHANG</text>
      ${place(118, 24, 0.85, person({ id: 'ks', skin: SKIN.a, hairStyle: 'bun', top: '#F6D8E2', topStyle: 'kebaya', seated: true, sarong: ['#2F5D50', '#E1B24C'], armL: 10, armR: f ? 50 : 30 }))}`)),
    fact: 'kuehchang',
  },
  trishaw: {
    meters: 1.85, w: 180, h: 200,
    frames: [0, 1].map((f) => svg(180, 200, `<ellipse cx="55" cy="170" rx="6" ry="26" fill="#2A2420"/>
      ${place(5, f ? 3 : 0, 1, person({ id: 'tr', skin: SKIN.c, hairStyle: 'short', hat: 'terendak', top: '#F2EEE4', topStyle: 'singlet', bottom: '#3A4A5A', bottomStyle: 'shorts', leg: f ? 1 : -1, armL: 25, armR: 25 }))}
      <path d="M95 60 Q135 30 172 60 L172 120 L95 120 Z" fill="#2F4A3A"/><rect x="95" y="118" width="77" height="34" rx="4" fill="#2F5D50"/>
      ${place(98, 24, 0.82, person({ id: 'tp', skin: SKIN.a, hairStyle: 'bun', top: '#F6D8E2', topStyle: 'kebaya', seated: true, sarong: ['#6B3A4A', '#E8C35C'], armL: 20, armR: 40, holdR: fan }))}
      <circle cx="160" cy="168" r="24" fill="none" stroke="#2A2420" stroke-width="6"/><path d="M160 144 V192 M136 168 H184" stroke="#4A4440" stroke-width="2"/>`)),
    fact: 'trishaw',
  },
  cyclist: {
    meters: 1.75, w: 100, h: 200,
    frames: [-1, 1].map((l) => svg(100, 200, `<ellipse cx="50" cy="172" rx="5" ry="25" fill="#2A2420"/><path d="M30 92 H70" stroke="#3A3A3A" stroke-width="3"/>
      ${person({ id: 'cy', skin: SKIN.b, hairStyle: 'short', top: '#E8D2A8', topStyle: 'shirt', bottom: '#4A4A4A', leg: l, armL: 28, armR: 28 })}`)),
    fact: 'play',
  },
  chaptehGirl: {
    meters: 1.25, w: 100, h: 200,
    frames: [0, 1].map((f) => P({ id: 'cg', skin: SKIN.a, hairStyle: 'long', top: '#F6E3A0', topStyle: 'shirt', sleeveLen: 10, bottom: '#C2577B', bottomStyle: 'shorts', leg: f ? 1 : 0, armL: 30, armR: 30 })),
    fact: 'play',
  },
  chapteh: {
    meters: 0.18, w: 40, h: 50,
    frames: [svg(40, 50, `<path d="M12 6 L20 32 L28 6 Z" fill="#E8C35C"/><path d="M8 10 L20 32 M32 10 L20 32" stroke="#C2577B" stroke-width="3"/><circle cx="20" cy="36" r="7" fill="#8B5A33"/>`)],
  },
  fiveStones: {
    meters: 0.85, w: 180, h: 110,
    frames: [0, 1].map((f) => svg(180, 110, `<ellipse cx="90" cy="100" rx="70" ry="8" fill="rgba(0,0,0,0.12)"/>
      ${place(10, -88, 0.95, person({ id: 'f1', skin: SKIN.c, hairStyle: 'short', top: '#BFD9E6', topStyle: 'shirt', sleeveLen: 10, bottom: '#4A5A3A', seated: true, armL: 10, armR: f ? 80 : 50 }))}
      ${place(85, -88, 0.95, person({ id: 'f2', skin: SKIN.a, hairStyle: 'long', top: '#F2B8C6', topStyle: 'shirt', sleeveLen: 10, seated: true, sarong: ['#4A5A7A', '#F6E3A0'], armL: f ? 50 : 70, armR: 10 }))}
      ${[78, 86, 94, 102].map((x) => `<circle cx="${x}" cy="96" r="3" fill="${['#D8343E', '#3D6FA0', '#E8C35C', '#6AA884'][x % 4]}"/>`).join('')}<circle cx="90" cy="${f ? 52 : 70}" r="3" fill="#D8343E"/>`)),
    fact: 'play',
  },
  lantern: {
    meters: 0.55, w: 60, h: 90, glow: true,
    frames: [svg(60, 90, `<defs><radialGradient id="lg"><stop offset="0" stop-color="#FFD36B" stop-opacity="0.9"/><stop offset="1" stop-color="#FF7A3D" stop-opacity="0"/></radialGradient></defs>
      <circle cx="30" cy="44" r="30" fill="url(#lg)"/><rect x="27" y="0" width="6" height="12" fill="#3A2A22"/><rect x="20" y="12" width="20" height="5" fill="#D9A944"/>
      <ellipse cx="30" cy="42" rx="20" ry="24" fill="#D8343E"/><path d="M14 42 Q30 30 46 42 M14 42 Q30 54 46 42" stroke="#9E1E28" stroke-width="1.5" fill="none"/>
      <rect x="20" y="64" width="20" height="5" fill="#D9A944"/><path d="M30 69 L30 88" stroke="#D9A944" stroke-width="3"/>`)],
  },
  firecrackers: {
    meters: 1.6, w: 50, h: 170,
    frames: [svg(50, 170, `<path d="M25 0 L25 160" stroke="#7A4A2A" stroke-width="2"/>${Array.from({ length: 13 }, (_, i) => `<rect x="${i % 2 ? 26 : 13}" y="${10 + i * 11}" width="11" height="7" rx="2" fill="#D8343E"/>`).join('')}`)],
    fact: 'firecrackers',
  },
  familyCny: {
    meters: 1.72, w: 230, h: 200,
    frames: [-1, 1].map((l) => svg(230, 200, `${place(0, 0, 1, person({ id: 'fa', skin: SKIN.b, hairStyle: 'short', top: '#D8343E', topStyle: 'shirt', bottom: '#2B2D35', leg: l, armL: 8, armR: 18 }))}
      ${place(72, 12, 0.94, person({ id: 'fb', skin: SKIN.a, hairStyle: 'bun', top: '#F6D8E2', topStyle: 'kebaya', bottomStyle: 'sarong', sarong: ['#2F5D50', '#E1B24C'], leg: -l, armL: 10, armR: 10 }))}
      ${place(150, 70, 0.66, person({ id: 'fc', skin: SKIN.a, hairStyle: 'short', top: '#F6E3A0', topStyle: 'shirt', sleeveLen: 10, bottom: '#C2577B', bottomStyle: 'shorts', leg: l, armL: 10, armR: 30, holdR: `<g transform="translate(0 56)"><path d="M-10 0 L10 0 L8 16 L-8 16 Z" fill="#D8343E"/><circle cx="-4" cy="2" r="4" fill="#F39A2E"/><circle cx="4" cy="2" r="4" fill="#F39A2E"/></g>` }))}`)),
    fact: 'firecrackers',
  },
  tokPanjang: {
    meters: 1.5, w: 240, h: 150,
    frames: [svg(240, 150, `<rect width="240" height="150" fill="#3A2418"/><rect x="0" y="0" width="240" height="150" fill="url(#tpGlow)"/>
      <defs><radialGradient id="tpGlow" cx="50%" cy="30%" r="70%"><stop offset="0" stop-color="#FFC56B" stop-opacity="0.75"/><stop offset="1" stop-color="#3A2418" stop-opacity="0"/></radialGradient></defs>
      <rect x="110" y="8" width="20" height="14" fill="#D8343E"/><ellipse cx="120" cy="30" rx="10" ry="12" fill="#D8343E"/>
      ${[30, 70, 110, 150, 190].map((x, i) => place(x - 22, 18, 0.6, person({ id: `t${i}`, skin: [SKIN.a, SKIN.b, SKIN.d, SKIN.c, SKIN.a][i], hairStyle: i % 2 ? 'short' : 'bun', top: ['#F6D8E2', '#F7F4EC', '#DDEBF3', '#F2EEE4', '#FFF1C9'][i], topStyle: i % 2 ? 'jacket' : 'kebaya', seated: true, armL: 20, armR: 20 }))).join('')}
      <rect x="10" y="104" width="220" height="14" fill="#7A3D22"/><rect x="10" y="100" width="220" height="6" fill="#F4ECE0"/>
      ${[24, 48, 72, 96, 120, 144, 168, 192, 216].map((x, i) => `<ellipse cx="${x}" cy="100" rx="9" ry="3.5" fill="${['#C9A24A', '#6AA884', '#D8343E', '#3D6FA0', '#E8C35C'][i % 5]}"/>`).join('')}`)],
    fact: 'tokpanjang',
  },
  car80s: {
    meters: 1.45, w: 190, h: 130,
    frames: [svg(190, 130, `<rect x="30" y="18" width="130" height="44" rx="8" fill="#D9CDB0"/><rect x="40" y="24" width="110" height="34" rx="4" fill="#6D8AA0" opacity="0.85"/>
      <rect x="8" y="58" width="174" height="44" rx="6" fill="#D9CDB0"/><rect x="60" y="74" width="70" height="18" rx="2" fill="#4A4A4A"/><path d="M62 80 H128 M62 86 H128" stroke="#8A8A8A" stroke-width="2"/>
      <circle cx="32" cy="80" r="11" fill="#F5F0D8" stroke="#9A9A9A" stroke-width="3"/><circle cx="158" cy="80" r="11" fill="#F5F0D8" stroke="#9A9A9A" stroke-width="3"/>
      <rect x="4" y="100" width="182" height="8" rx="4" fill="#B8B8B8"/><rect x="14" y="106" width="26" height="22" rx="4" fill="#2A2420"/><rect x="150" y="106" width="26" height="22" rx="4" fill="#2A2420"/>
      <rect x="78" y="94" width="34" height="9" fill="#F4F4F4"/><text x="95" y="101.5" font-family="Arial" font-size="7" font-weight="700" fill="#222" text-anchor="middle">SBC 4127</text>`)],
    fact: 'moving',
  },
  moto: {
    meters: 1.6, w: 100, h: 200,
    frames: [svg(100, 200, `<ellipse cx="50" cy="172" rx="7" ry="24" fill="#2A2420"/><rect x="38" y="100" width="24" height="56" rx="8" fill="#B8343E"/><path d="M28 96 H72" stroke="#3A3A3A" stroke-width="4"/><circle cx="50" cy="108" r="7" fill="#F5F0D8"/>
      ${person({ id: 'mo', skin: SKIN.b, hairStyle: 'short', hat: 'helmet', top: '#5C7FA0', topStyle: 'shirt', bottom: '#3A3A3A', armL: 30, armR: 30, leg: 0 })}`)],
    fact: 'moving',
  },
  uncle: {
    meters: 1.2, w: 100, h: 170,
    frames: [0, 1].map((f) => svg(100, 170, `<rect x="30" y="148" width="40" height="6" fill="#3D6FA0"/><rect x="34" y="154" width="4" height="16" fill="#3D6FA0"/><rect x="62" y="154" width="4" height="16" fill="#3D6FA0"/>
      ${person({ id: 'un', skin: SKIN.c, hairStyle: 'grey', top: '#F2EEE4', topStyle: 'singlet', bottom: '#5A5A6A', seated: true, armL: 40, armR: 40 })}${newspaper(f)}`)),
    fact: 'tolet',
  },
  movers: {
    meters: 1.7, w: 200, h: 200,
    frames: [-1, 1].map((l) => svg(200, 200, `${place(0, 0, 1, person({ id: 'm1', skin: SKIN.b, hairStyle: 'short', top: '#7A9AB8', topStyle: 'tee', sleeveLen: 10, bottom: '#3A3A4A', leg: l, armL: 10, armR: 70 }))}
      ${place(100, 0, 1, person({ id: 'm2', skin: SKIN.c, hairStyle: 'short', top: '#D9C08A', topStyle: 'tee', sleeveLen: 10, bottom: '#3A3A4A', leg: -l, armL: 70, armR: 10 }))}
      <rect x="66" y="88" width="68" height="46" fill="#C9A86A"/><path d="M66 100 H134" stroke="#A7834C" stroke-width="3"/>`)),
    fact: 'moving',
  },
  toLet: {
    meters: 0.6, w: 120, h: 80,
    frames: [svg(120, 80, `<rect x="2" y="2" width="116" height="76" fill="#FFFFFF" stroke="#C0392B" stroke-width="4"/><text x="60" y="42" font-family="Arial" font-size="26" font-weight="900" fill="#C0392B" text-anchor="middle">TO LET</text><text x="60" y="64" font-family="Arial" font-size="11" fill="#333" text-anchor="middle">Enquiries within</text>`)],
    fact: 'tolet',
  },
  painter: {
    meters: 1.7, w: 100, h: 200,
    frames: [0, 1].map((f) => P({ id: 'pa', skin: SKIN.c, hairStyle: 'short', hat: 'cap', capColor: '#E8C35C', top: '#E8E2D2', topStyle: 'tee', sleeveLen: 10, bottom: '#5C7FA0', leg: 0, armL: 10, armR: f ? 165 : 140, holdR: roller })),
    fact: 'restore',
  },
  plaque: {
    meters: 0.45, w: 120, h: 80,
    frames: [svg(120, 80, `<rect x="2" y="2" width="116" height="76" rx="6" fill="#1F4E6E" stroke="#C9A24A" stroke-width="4"/><text x="60" y="34" font-family="Georgia" font-size="13" font-weight="700" fill="#F6E7C1" text-anchor="middle">CONSERVED</text><text x="60" y="56" font-family="Georgia" font-size="18" font-weight="700" fill="#F6E7C1" text-anchor="middle">1993</text>`)],
    fact: 'award',
  },
  car90s: {
    meters: 1.4, w: 190, h: 130,
    frames: [svg(190, 130, `<path d="M36 60 Q50 16 95 16 Q140 16 154 60 Z" fill="#B23A48"/><path d="M48 58 Q60 26 95 26 Q130 26 142 58 Z" fill="#7D99AE" opacity="0.85"/>
      <rect x="8" y="56" width="174" height="46" rx="16" fill="#B23A48"/><rect x="66" y="76" width="58" height="12" rx="6" fill="#3A3A3A"/>
      <path d="M18 72 L48 70 L48 82 L20 84 Z" fill="#F5F0D8"/><path d="M172 72 L142 70 L142 82 L170 84 Z" fill="#F5F0D8"/>
      <rect x="6" y="98" width="178" height="8" rx="4" fill="#5A5A5A"/><rect x="16" y="104" width="24" height="22" rx="5" fill="#2A2420"/><rect x="150" y="104" width="24" height="22" rx="5" fill="#2A2420"/>`)],
  },
  tourist: {
    meters: 1.68, w: 100, h: 200,
    frames: [0, 1].map((f) => P({ id: 'to', skin: SKIN.d, hairStyle: 'long', hair: '#5A3A2A', hat: 'cap', capColor: '#F2F2F2', top: '#F2B8C6', topStyle: 'tee', sleeveLen: 10, bottom: '#4A6A8A', leg: 0, armL: f ? 150 : 20, armR: f ? 150 : 130, holdR: phone })),
    fact: 'tourists',
  },
  selfieCouple: {
    meters: 1.72, w: 180, h: 200,
    frames: [0, 1].map((f) => svg(180, 200, `${place(0, 0, 1, person({ id: 's1', skin: SKIN.b, hairStyle: 'short', top: '#3D6FA0', topStyle: 'tee', sleeveLen: 10, bottom: '#2B2D35', armL: 10, armR: 150, holdR: `<g transform="translate(0 50)"><rect x="-1.5" y="-40" width="3" height="42" fill="#3A3A3A"/><rect x="-5" y="-52" width="10" height="14" rx="2" fill="#1F2933"/></g>` }))}
      ${place(70, f ? 2 : 4, 0.97, person({ id: 's2', skin: SKIN.d, hairStyle: 'long', top: '#F6E3A0', topStyle: 'tee', sleeveLen: 10, bottom: '#C2577B', armL: 30, armR: 10 }))}`)),
    fact: 'tourists',
  },
  cat: {
    meters: 0.35, w: 80, h: 70,
    frames: [0, 1].map((f) => svg(80, 70, `<path d="M${f ? 64 : 60} 60 Q78 ${f ? 30 : 40} 70 ${f ? 18 : 26}" stroke="#E08A3A" stroke-width="6" fill="none" stroke-linecap="round"/>
      <ellipse cx="40" cy="50" rx="22" ry="16" fill="#E08A3A"/><circle cx="40" cy="26" r="13" fill="#E08A3A"/><path d="M29 18 L31 6 L38 15 Z M51 18 L49 6 L42 15 Z" fill="#E08A3A"/>
      <circle cx="35" cy="26" r="2" fill="#2A2420"/><circle cx="45" cy="26" r="2" fill="#2A2420"/><path d="M30 44 Q40 40 50 44" stroke="#C26A2A" stroke-width="3" fill="none"/>`)),
    fact: 'tourists',
  },
  carModern: {
    meters: 1.5, w: 190, h: 130,
    frames: [svg(190, 130, `<path d="M30 62 Q46 14 95 14 Q144 14 160 62 Z" fill="#F4F6F7"/><path d="M42 60 Q56 22 95 22 Q134 22 148 60 Z" fill="#2E3C48"/>
      <rect x="6" y="58" width="178" height="46" rx="18" fill="#F4F6F7"/><path d="M16 74 L56 76 L54 82 L18 82 Z" fill="#BFE6FF"/><path d="M174 74 L134 76 L136 82 L172 82 Z" fill="#BFE6FF"/>
      <rect x="62" y="80" width="66" height="14" rx="7" fill="#2E3C48"/><rect x="4" y="100" width="182" height="6" rx="3" fill="#C8CDD0"/>
      <rect x="16" y="104" width="24" height="22" rx="5" fill="#1F1F1F"/><rect x="150" y="104" width="24" height="22" rx="5" fill="#1F1F1F"/>`)],
  },
  workshopSign: {
    meters: 1.1, w: 120, h: 150,
    frames: [svg(120, 150, `<path d="M20 148 L36 6 L84 6 L100 148" stroke="#8B5A33" stroke-width="6" fill="none"/><rect x="24" y="14" width="72" height="104" rx="4" fill="#24302C" stroke="#8B5A33" stroke-width="4"/>
      <text x="60" y="36" font-family="Georgia" font-size="9" font-weight="700" fill="#F6E7C1" text-anchor="middle">KUEH CHANG</text><text x="60" y="50" font-family="Georgia" font-size="9" font-weight="700" fill="#F6E7C1" text-anchor="middle">WORKSHOP</text>
      ${[40, 60, 80].map((x) => `<path d="M${x - 8} 82 L${x} 66 L${x + 8} 82 Z" fill="#6E8A3A"/>`).join('')}<text x="60" y="104" font-family="Arial" font-size="10" fill="#E8C35C" text-anchor="middle">Saturday 10am</text>`)],
    fact: 'workshop',
  },
  frangipani: {
    meters: 5.2, w: 200, h: 300,
    frames: [svg(200, 300, `<path d="M98 300 L96 200 Q80 150 50 120 M97 210 Q120 150 150 110 M97 180 Q100 130 100 90" stroke="#7A5E48" stroke-width="10" fill="none" stroke-linecap="round"/>
      ${[[50, 110, 40], [150, 100, 42], [100, 80, 44], [70, 70, 32], [130, 66, 34], [30, 140, 26], [170, 135, 26]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#4F8A4A"/>`).join('')}
      ${Array.from({ length: 30 }, (_, i) => `<circle cx="${30 + ((i * 37) % 140)}" cy="${50 + ((i * 53) % 110)}" r="4.5" fill="#FFF8EC"/><circle cx="${30 + ((i * 37) % 140)}" cy="${50 + ((i * 53) % 110)}" r="1.8" fill="#F2C94C"/>`).join('')}`)],
  },
  coconut: {
    meters: 10, w: 160, h: 400,
    frames: [svg(160, 400, `<path d="M84 400 Q70 240 92 70" stroke="#8B6B4A" stroke-width="12" fill="none" stroke-linecap="round"/>
      ${[[-70, 30], [-40, 50], [10, 55], [55, 35], [75, 10], [-75, 0]].map(([dx, dy]) => `<path d="M92 70 Q${92 + dx / 2} ${70 - 40 + dy / 2} ${92 + dx} ${70 + dy}" stroke="#3F7A3A" stroke-width="9" fill="none" stroke-linecap="round"/>`).join('')}
      <circle cx="86" cy="80" r="7" fill="#7A5A2A"/><circle cx="98" cy="82" r="7" fill="#7A5A2A"/>`)],
  },
  banyan: {
    meters: 7.5, w: 260, h: 300,
    frames: [svg(260, 300, `<path d="M110 300 L114 150 M150 300 L146 150" stroke="#6E5A48" stroke-width="22" stroke-linecap="round"/>
      ${[60, 80, 180, 200, 220, 40].map((x) => `<path d="M${x} 120 L${x + 2} 260" stroke="#7A6652" stroke-width="2.5"/>`).join('')}
      ${[[130, 90, 90], [60, 110, 60], [200, 110, 60], [100, 50, 55], [170, 55, 55]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#3F6E3A"/>`).join('')}
      ${[[110, 70, 30], [170, 90, 28], [70, 100, 24]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#4F8A4A"/>`).join('')}`)],
    fact: 'kuehchang',
  },
  cloud: {
    meters: 9, w: 300, h: 120,
    frames: [svg(300, 120, `<defs><radialGradient id="cl" cx="50%" cy="60%" r="60%"><stop offset="0" stop-color="#FFFDF6" stop-opacity="0.95"/><stop offset="1" stop-color="#FFFDF6" stop-opacity="0"/></radialGradient></defs>
      ${[[70, 72, 52], [130, 56, 62], [195, 64, 56], [245, 80, 40], [110, 86, 46], [175, 88, 50]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#cl)"/>`).join('')}`)],
  },
  lampLantern: {
    meters: 0.6, w: 60, h: 80, glow: true,
    frames: [svg(60, 80, `<defs><radialGradient id="gl"><stop offset="0" stop-color="#FFE7A6" stop-opacity="0.8"/><stop offset="1" stop-color="#FFE7A6" stop-opacity="0"/></radialGradient></defs><circle cx="30" cy="42" r="30" fill="url(#gl)"/>
      <path d="M18 18 L42 18 L46 60 L14 60 Z" fill="#FFF3C8" stroke="#2F3A34" stroke-width="4"/><path d="M14 18 L30 4 L46 18 Z" fill="#2F3A34"/><rect x="12" y="60" width="36" height="6" fill="#2F3A34"/>`)],
  },
};

export const SPRITE_IDS = Object.keys(SPRITES);
