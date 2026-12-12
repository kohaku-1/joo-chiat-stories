// MindAR detection benchmark in headless Chrome: devtools/ar-test.html?ar=mindar
// with fakecam.js as the camera, over a grid of tunings x card views.
// usage: node devtools/lens-debug/run-mindar.mjs [seconds per run] [variants]
//   variants: comma list of names from VARIANTS below (default: all)
// Prints one line per run and writes result-mindar-<time>.json next to this file.
// Needs the dev server (npm run dev) on http://localhost:5173.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sleep, here } from './cdp.mjs';

const seconds = +(process.argv[2] || 20);
const VARIANTS = {
  // MindAR defaults on the full camera frame (the app before this change).
  stock: { shortSide: 100000, warmupTolerance: 5, missTolerance: 5, filterMinCF: 0.001, filterBeta: 1000 },
  full: { shortSide: 100000 }, // tuned tolerances, full frame
  s480: { shortSide: 480 },
  s400: { shortSide: 400 },
  s512: { shortSide: 512 },
};
const pick = (process.argv[3] || Object.keys(VARIANTS).join(',')).split(',');
// Views of a 0.265 m card (A4 print): dist is in card widths (1.5 = 40 cm).
const BASIC = [
  { name: 'table 40cm', card: 'table', dist: 1.5, elev: 60 },
  { name: 'table 60cm', card: 'table', dist: 2.3, elev: 55 },
  { name: 'table 90cm', card: 'table', dist: 3.4, elev: 50 },
  { name: 'table 30cm', card: 'table', dist: 1.15, elev: 65 },
  { name: 'table 60cm off-centre', card: 'table', dist: 2.3, elev: 55, aim: [0, -0.35] },
  { name: 'table 60cm soft+noisy', card: 'table', dist: 2.3, elev: 55, blur: 1.2, noise: 0.06, exposure: 0.8 },
  { name: 'wall 60cm', card: 'wall', dist: 2.3, elev: 5 },
];
// Harder views (VIEWS=hard): far, near the frame edge, grazing, a pale print in a dim room.
const HARD = [
  { name: 'table 1.2m', card: 'table', dist: 4.5, elev: 50 },
  { name: 'table 1.6m', card: 'table', dist: 6, elev: 45 },
  { name: 'table 25cm', card: 'table', dist: 0.95, elev: 70 },
  { name: 'near edge', card: 'table', dist: 2.6, elev: 55, aim: [0.55, -0.45] },
  { name: 'grazing 25deg', card: 'table', dist: 2.3, elev: 25 },
  { name: 'pale print dim', card: 'table', dist: 2.3, elev: 55, contrast: 0.55, exposure: 0.75, blur: 1.8, noise: 0.1 },
  { name: 'pale far edge', card: 'table', dist: 3.6, elev: 50, aim: [0.4, -0.3], contrast: 0.6, exposure: 0.8, blur: 1.2, noise: 0.08 },
];
const VIEWS = process.env.VIEWS === 'hard' ? HARD : process.env.VIEWS ? JSON.parse(process.env.VIEWS) : BASIC;
// CPU=4 slows the page's main thread about 4x, roughly a mid-range phone.
const CPU = +(process.env.CPU || 1);

async function runOnce(variant, tuning, view) {
  const url = `http://localhost:5173/devtools/ar-test.html?ar=mindar&debug=1&tuning=${encodeURIComponent(JSON.stringify(tuning))}`;
  await b.send('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 80 && !ready; i++) {
    await sleep(250);
    ready = await b.evaluate(`!!window.__ar && /needs-permission/.test(document.getElementById('status')?.textContent || '')`);
  }
  if (!ready) return { variant, view: view.name, error: 'page not ready' };
  const cam = { w: 720, h: 1280, ...view };
  delete cam.name;
  await b.evaluate(`(async () => { (0, eval)(await (await fetch('/devtools/lens-debug/fakecam.js')).text()); return window.__installFakecam(${JSON.stringify(cam)}); })()`);
  await b.evaluate(`document.getElementById('start').click()`);
  const t0 = Date.now();
  let first = null;
  let seen = 0;
  let polls = 0;
  const distErr = [];
  let dbg = null;
  while (Date.now() - t0 < seconds * 1000) {
    await sleep(250);
    const s = await b.evaluate(`(() => {
      if (!window.__fakecam) return { reloaded: true };
      const tr = window.__ar.tracker; const st = tr.frame(); const truth = window.__fakecam.truth();
      const e = st.target.matrix.elements; const c = truth?.camFromTarget;
      const d = Math.hypot(e[12], e[13], e[14]); const dt = c ? Math.hypot(c[12], c[13], c[14]) : null;
      return { vis: st.target.visible, d, dt, dbg: tr.debug };
    })()`);
    if (s?.reloaded) return null;
    if (!s || s.evalError) continue;
    polls++;
    dbg = s.dbg;
    if (s.vis) {
      seen++;
      if (first == null) first = Date.now() - t0;
      if (s.dt) distErr.push(Math.abs(s.d - s.dt) / s.dt);
    }
  }
  distErr.sort((x, y) => x - y);
  return {
    variant,
    view: view.name,
    firstMs: first,
    seenPct: polls ? Math.round((100 * seen) / polls) : 0,
    distErrPct: distErr.length ? +(100 * distErr[Math.floor(distErr.length / 2)]).toFixed(1) : null,
    fps: dbg?.fps,
    processed: dbg?.processed,
    input: dbg?.input,
    found: dbg?.found,
    lost: dbg?.lost,
  };
}

const b = await launch({ phone: null, size: [420, 900] });
if (CPU > 1) await b.send('Emulation.setCPUThrottlingRate', { rate: CPU });
const results = [];
try {
  for (const variant of pick) {
    const tuning = VARIANTS[variant];
    for (const view of VIEWS) {
      // Vite reloads the page when another file in its graph changes; redo the run then.
      let r = null;
      for (let attempt = 0; attempt < 4 && !r; attempt++) r = await runOnce(variant, tuning, view);
      r ??= { variant, view: view.name, error: 'page kept reloading' };
      results.push(r);
      console.log(JSON.stringify(r));
    }
  }
} finally {
  const file = join(here, `result-mindar-${Date.now()}.json`);
  writeFileSync(file, JSON.stringify(results, null, 1));
  console.log('wrote', file);
  const errs = b.logs.filter((l) => /exception|error|warn/i.test(l)).slice(0, 15);
  if (errs.length) console.log(errs.join('\n'));
  await b.close();
}
