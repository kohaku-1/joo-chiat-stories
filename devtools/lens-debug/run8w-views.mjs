// How well the Lens finds the printed card over a set of card views, in
// headless Chrome as a phone, with fakecam.js as the camera. For each view it
// opens #/lens, taps "Start camera" and reports how long after the camera went
// live the card was first found, the share of later polls it was in view, and
// when its pose first became placeable (target.stable) with the card's width
// and height above the SLAM floor at that moment. For a card on a table,
// cardWExp is the width it should have if SLAM took the table as its ground
// (camera height in world units over the camera's true height above the card
// in card widths, from fakecam's truth): cardW at stable should match it and
// cardY should be about 0.
// usage: node devtools/lens-debug/run8w-views.mjs [seconds per view] [engine] [phone]
//   engine: 8thwall (default) | mindar | auto      phone: android (default) | iphone
//   VIEWS=hard for the harder set, or VIEWS='[{...fakecam options, name}]'
// Needs the dev server (npm run dev). One JSON line per view.
import { launch, sleep } from './cdp.mjs';

const seconds = +(process.argv[2] || 20);
const engine = process.argv[3] || '8thwall';
const phone = process.argv[4] || 'android';
const BASIC = [
  { name: 'table 30cm', dist: 1.15, elev: 65 },
  { name: 'table 40cm', dist: 1.5, elev: 60 },
  { name: 'table 60cm', dist: 2.3, elev: 55 },
  { name: 'table 90cm', dist: 3.4, elev: 50 },
  { name: 'wall 60cm', card: 'wall', dist: 2.3, elev: 5 },
];
const HARD = [
  { name: 'table 1.2m', dist: 4.5, elev: 50 },
  { name: 'near edge', dist: 2.6, elev: 55, aim: [0.55, -0.45] },
  { name: 'grazing 25deg', dist: 2.3, elev: 25 },
  { name: 'pale print dim', dist: 2.3, elev: 55, contrast: 0.55, exposure: 0.75, blur: 1.8, noise: 0.1 },
  { name: 'pale far edge', dist: 3.6, elev: 50, aim: [0.4, -0.3], contrast: 0.6, exposure: 0.8, blur: 1.2, noise: 0.08 },
];
const VIEWS = process.env.VIEWS === 'hard' ? HARD : process.env.VIEWS ? JSON.parse(process.env.VIEWS) : BASIC;

const tapStart = `(() => {
  const btn = [...document.querySelectorAll('button')].find((el) => el.offsetParent && /start the camera|start camera/i.test(el.textContent));
  if (!btn) return null;
  btn.click();
  return btn.textContent.trim();
})()`;
const poll = `(() => {
  const tr = window.__lensTracker;
  if (!tr) return { none: true, fakecam: !!window.__fakecam };
  const d = tr.debug;
  const st = tr.frame();
  const e = st.target.matrix.elements;
  const m = window.__fakecam?.truth()?.camFromTarget;
  const hTrue = m ? Math.abs(m[8] * m[12] + m[9] * m[13] + m[10] * m[14]) / Math.hypot(m[8], m[9], m[10]) : null;
  return { visible: st.target.visible, stable: st.target.stable, pose: d.pose, scaleEstimate: d.scaleEstimate, mpu: st.metresPerUnit, cardWExp: hTrue ? +(st.camera.elements[13] / hTrue).toFixed(3) : null, camera: d.camera, engine: tr.engine, found: d.found, lost: d.lost, feed: d.feed, input: d.input || d.finderInput, finder: d.finder, finderFound: d.finderFound, finderScale: d.finderScale, grounded: d.grounded, card: [e[12], e[13], e[14]].map((v) => +v.toFixed(2)), cardW: +Math.hypot(e[0], e[1], e[2]).toFixed(3), fakecam: !!window.__fakecam };
})()`;

async function runView(b, view) {
  const cam = { w: 720, h: 1280, card: 'table', ...view };
  delete cam.name;
  await b.send('Page.navigate', { url: 'about:blank' });
  await sleep(200);
  const id = await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `${fakecam}\nwindow.addEventListener('DOMContentLoaded', () => window.__installFakecam(${JSON.stringify(cam)}));`,
  });
  await b.send('Page.navigate', { url: `http://localhost:5173/?ar=${engine}&debug=1#/lens` });
  const t0 = Date.now();
  let liveAt = null;
  let firstAt = null;
  let polls = 0;
  let seen = 0;
  let last = null;
  let atStable = null;
  let tapped = 0;
  while (Date.now() - t0 < seconds * 1000 + 8000) {
    await sleep(250);
    if (!liveAt && Date.now() - tapped > 3000) {
      const tap = await b.evaluate(tapStart);
      if (tap && !tap.evalError) tapped = Date.now();
    }
    const s = await b.evaluate(poll);
    if (!s || s.evalError || s.none) continue;
    if (!s.fakecam) return null; // reloaded without the fake camera: redo
    last = s;
    if (!liveAt && s.camera === 'live') liveAt = Date.now();
    if (!liveAt) continue;
    polls++;
    if (s.visible) {
      seen++;
      firstAt ??= Date.now();
    }
    if (s.stable && !atStable) atStable = { t: Date.now(), card: s.card, cardW: s.cardW, cardWExp: s.cardWExp };
    if (Date.now() - liveAt > seconds * 1000) break;
  }
  await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: id.result?.identifier });
  return {
    view: view.name,
    engine: last?.engine,
    live: liveAt ? +((liveAt - t0) / 1000).toFixed(1) : null,
    firstFoundS: firstAt ? +((firstAt - liveAt) / 1000).toFixed(1) : null,
    firstStableS: atStable ? +((atStable.t - liveAt) / 1000).toFixed(1) : null,
    atStable: atStable && { card: atStable.card, cardW: atStable.cardW, cardWExp: atStable.cardWExp },
    seenPct: polls ? Math.round((100 * seen) / polls) : 0,
    found: last?.found,
    lost: last?.lost,
    feed: last?.feed,
    input: last?.input,
    finder: last?.finder,
    finderFound: last?.finderFound,
    finderScale: last?.finderScale,
    grounded: last?.grounded,
    card: last?.card,
    cardW: last?.cardW,
    cardWExp: last?.cardWExp,
    stable: last?.stable,
    pose: last?.pose,
    mpu: last?.mpu && +last.mpu.toFixed(3),
  };
}

const fakecam = await (await fetch('http://localhost:5173/devtools/lens-debug/fakecam.js')).text();
const b = await launch({ phone });
try {
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('jcs-tour', 'skipped'); } catch {}` });
  for (const view of VIEWS) {
    let r = null;
    for (let i = 0; i < 3 && !r; i++) r = await runView(b, view);
    console.log(JSON.stringify(r ?? { view: view.name, error: 'page kept reloading' }));
  }
} finally {
  const errs = b.logs.filter((l) => /exception|\[error\]/i.test(l) && !/vite|React DevTools/.test(l)).slice(0, 10);
  if (errs.length) console.log(errs.join('\n'));
  await b.close();
}
