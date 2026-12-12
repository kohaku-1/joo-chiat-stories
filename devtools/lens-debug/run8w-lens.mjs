// The Lens page itself (#/lens) in headless Chrome as a phone, with fakecam.js
// as the camera, logging the tracker every second: status line, tracker.debug,
// target visibility and the card distance against fakecam's ground truth.
// usage: node devtools/lens-debug/run8w-lens.mjs [seconds] [engine] [phone] [fakecam options JSON]
//   engine: 8thwall (default) | auto | mindar | sim ...   phone: android (default) | iphone
//   e.g. node devtools/lens-debug/run8w-lens.mjs 40 auto android '{"dist":2.3}'
// BLOCK=<url parts> fails matching requests; HANG=<url parts> never answers them.
// NET=<kilobytes per second> throttles the network after the page shell loads
// (e.g. NET=250 makes the 6.5 MB 8th Wall engine take ~25 s, to test 'auto' falling back;
// the dev server does not compress, so everything else is slow too).
// Needs the dev server (npm run dev). Screenshots: lens-<n>.png next to this file.
import { launch, sleep } from './cdp.mjs';

const seconds = +(process.argv[2] || 40);
const engine = process.argv[3] || '8thwall';
const phone = process.argv[4] || 'android';
const camOpts = { w: 720, h: 1280, card: 'table', dist: 2.3, elev: 55, ...JSON.parse(process.argv[5] || '{}') };
const url = `http://localhost:5173/?ar=${engine}&debug=1#/lens`;

const b = await launch({ phone });
const out = [];
const log = (line) => {
  out.push(line);
  console.log(line);
};
try {
  // A fresh profile: skip the first-visit tutorial so it does not cover the Lens.
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('jcs-tour', 'skipped'); } catch {}` });
  // Install the fake camera as early as possible on every load (Vite may reload the page).
  const fakecam = await (await fetch('http://localhost:5173/devtools/lens-debug/fakecam.js')).text();
  await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `${fakecam}\nwindow.addEventListener('DOMContentLoaded', () => window.__installFakecam(${JSON.stringify(camOpts)}).then((m) => console.log(m)));`,
  });
  // BLOCK=xr-slam blocks matching URLs (comma list), e.g. to make 8th Wall never finish loading.
  if (process.env.BLOCK) await b.send('Network.setBlockedURLs', { urls: process.env.BLOCK.split(',').map((u) => `*${u}*`) });
  // HANG=xr.js holds matching requests forever (paused, never answered), e.g. to
  // test that 'auto' stops waiting for 8th Wall and uses MindAR.
  if (process.env.HANG) await b.send('Fetch.enable', { patterns: process.env.HANG.split(',').map((u) => ({ urlPattern: `*${u}*` })) });
  if (process.env.NET) {
    const bps = +process.env.NET * 1024;
    await b.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: bps, uploadThroughput: bps });
  }
  await b.send('Page.navigate', { url });
  log(`open ${url} as ${phone}, fakecam ${JSON.stringify(camOpts)}`);

  // Tap whichever "start the camera" button is showing (intro card, then the finder's, if any).
  const tapStart = `(() => {
    const btn = [...document.querySelectorAll('button')].find((el) => el.offsetParent && /start the camera|start camera|open the camera|try ar/i.test(el.textContent));
    if (!btn) return null;
    btn.click();
    return btn.textContent.trim();
  })()`;
  const t0 = Date.now();
  let n = 0;
  let lastTap = 0;
  while (Date.now() - t0 < seconds * 1000) {
    await sleep(1000);
    const t = Math.round((Date.now() - t0) / 1000);
    if (Date.now() - lastTap > 3000) {
      const tapped = await b.evaluate(tapStart);
      if (tapped && !tapped.evalError) {
        lastTap = Date.now();
        log(`t=${t}s tapped "${tapped}"`);
      }
    }
    const s = await b.evaluate(`(() => {
      const tr = window.__lensTracker;
      const st = tr?.frame();
      const truth = window.__fakecam?.truth();
      const text = [...document.querySelectorAll('.lens-finder p, .lens-error p, .lens-pill, [role=status]')].map((el) => el.textContent.trim()).filter(Boolean).join(' | ');
      const r = { text, engine: tr?.engine, worldTracking: tr?.worldTracking };
      if (st) {
        const e = st.target.matrix.elements;
        const ce = st.camera.elements;
        Object.assign(r, { visible: st.target.visible, everSeen: st.target.everSeen, metric: st.metric, groundY: st.groundY, targetName: st.targetName,
          cam: [ce[12], ce[13], ce[14]].map((v) => +v.toFixed(3)), tgt: [e[12], e[13], e[14]].map((v) => +v.toFixed(3)),
          tgtScale: +Math.hypot(e[0], e[1], e[2]).toFixed(3), p0: +st.projection.elements[0].toFixed(3), p5: +st.projection.elements[5].toFixed(3), up: st.up && [st.up.x, st.up.y, st.up.z].map((v) => +v.toFixed(2)) });
        // Card distance from the camera, in card widths, against the fake camera's truth.
        const inv = st.camera.clone().invert().multiply(st.target.matrix).elements;
        r.dist = +(Math.hypot(inv[12], inv[13], inv[14]) / Math.hypot(e[0], e[1], e[2])).toFixed(3);
        if (truth) r.distTruth = +Math.hypot(truth.camFromTarget[12], truth.camFromTarget[13], truth.camFromTarget[14]).toFixed(3);
        r.debug = tr.debug;
      }
      r.canvases = [...document.querySelectorAll('.lens-stage canvas, .lens-stage video')].map((el) => el.tagName + ' ' + (el.videoWidth ? el.videoWidth + 'x' + el.videoHeight : el.width + 'x' + el.height) + ' op=' + (el.style.opacity || '1'));
      r.fakecam = window.__fakecam ? window.__fakecam.calls : 'none';
      return r;
    })()`);
    log(`t=${t}s ${JSON.stringify(s)}`);
    if (t >= n * (seconds / 4)) await b.shot(`lens-${n++}.png`);
  }
  await b.shot('lens-final.png');
} finally {
  const noise = /\[vite\]|ContentMain|ContentService|Download the React DevTools/;
  const logs = b.logs.filter((l) => !noise.test(l));
  console.log('--- page console ---');
  console.log(logs.slice(0, 60).join('\n'));
  await b.close();
}
