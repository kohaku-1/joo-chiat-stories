// Headless Chrome driver for the 8th Wall checks (no browser-pane tab free).
// usage: node run8w.mjs load|track [seconds]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const mode = process.argv[2] || 'load';
const seconds = +(process.argv[3] || 40);
const port = 9333 + Math.floor(Math.random() * 500);
const prof = join(here, `prof-8w-${Date.now()}`);
mkdirSync(prof, { recursive: true });
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const args = [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
  '--no-first-run', '--no-default-browser-check', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
  '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${join(here, process.env.Y4M || 'facade.y4m')}`,
  '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--window-size=390,844', 'about:blank',
];
const proc = spawn(chrome, args, { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let ws;
for (let i = 0; i < 50; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = list.find((t) => t.type === 'page');
    if (page) { ws = new WebSocket(page.webSocketDebuggerUrl); break; }
  } catch { /* not up yet */ }
  await sleep(200);
}
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
const logs = [];
ws.addEventListener('message', ({ data }) => {
  const m = JSON.parse(data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === 'Runtime.consoleAPICalled') logs.push(`[${m.params.type}] ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
  if (m.method === 'Runtime.exceptionThrown') logs.push(`[exception] ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
  if (m.method === 'Log.entryAdded') logs.push(`[log:${m.params.entry.level}] ${m.params.entry.text} ${m.params.entry.url ?? ''}`);
  if (m.method === 'Network.loadingFailed') logs.push(`[netfail] ${m.params.errorText}`);
  if (m.method === 'Network.responseReceived' && /external|image-targets/.test(m.params.response.url)) logs.push(`[net ${m.params.response.status}] ${m.params.response.url}`);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(here, name), Buffer.from(r.result.data, 'base64'));
};

await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable'); await send('Network.enable');

if (mode === 'load') {
  // Plain desktop page on the dev server; inject the engine like eighthwall.js does.
  await send('Page.navigate', { url: 'http://localhost:5173/devtools/ar-test.html?ar=sim' });
  await sleep(3000);
  logs.push('--- injecting xr.js ---');
  const out = await evaluate(`new Promise((resolve) => {
    const t0 = performance.now();
    const s = document.createElement('script');
    s.src = '/external/xr/xr.js'; s.async = true; s.setAttribute('data-preload-chunks', 'slam');
    window.addEventListener('xrloaded', () => resolve({
      ms: Math.round(performance.now() - t0),
      XR8: typeof window.XR8,
      version: window.XR8?.version?.(),
      api: ['addCameraPipelineModules','removeCameraPipelineModules','run','stop'].map(k => k + ':' + typeof XR8[k]).join(' '),
      glTex: typeof XR8.GlTextureRenderer?.pipelineModule,
      xrc: typeof XR8.XrController?.pipelineModule + '/' + typeof XR8.XrController?.configure,
      device: JSON.stringify(XR8.XrConfig.device()), camera: JSON.stringify(XR8.XrConfig.camera()),
      compatDesktop: XR8.XrDevice.isDeviceBrowserCompatible({ allowedDevices: XR8.XrConfig.device().MOBILE }),
      reasons: XR8.XrDevice.incompatibleReasons({ allowedDevices: XR8.XrConfig.device().MOBILE }),
      reasonNames: JSON.stringify(XR8.XrDevice.IncompatibilityReasons),
    }), { once: true });
    s.onerror = () => resolve({ error: 'script failed' });
    document.head.append(s);
    setTimeout(() => resolve({ error: 'timeout' }), 60000);
  })`);
  logs.push(JSON.stringify(out, null, 1));
  // Configure with the shipped target to prove the JSON is accepted.
  const cfg = await evaluate(`fetch('/image-targets/koon-seng-facade.json').then(r => r.json()).then(j => {
    try { XR8.XrController.configure({ imageTargetData: [j], disableWorldTracking: false }); return 'configure ok: ' + j.name; }
    catch (e) { return 'configure threw: ' + e.message; } })`);
  logs.push(cfg);
  const mod = await evaluate(`import('/src/ar/eighthwall.js').then(m => Object.keys(m).join(','))`);
  logs.push('eighthwall.js exports: ' + mod);
  await sleep(1500);
} else {
  // Phone emulation + fake camera showing the facade card: run the real engine.
  await send('Emulation.setUserAgentOverride', {
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    platform: 'Linux armv8l',
    userAgentMetadata: { brands: [{ brand: 'Google Chrome', version: '131' }], fullVersion: '131.0.0.0', platform: 'Android', platformVersion: '14', architecture: '', model: 'Pixel 8', mobile: true },
  });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = (c) => { if (c?.video?.facingMode) delete c.video.facingMode; /* the fake camera has no facing */ console.log('gUM', JSON.stringify(c));
      return gum(c).then((s) => { const t = s.getVideoTracks()[0]; console.log('gUM ok', JSON.stringify(t?.getSettings())); return s; },
        (e) => { console.log('gUM fail', e.name, e.message, e.constraint); throw e; }); };` });
  await send('Page.navigate', { url: 'http://localhost:5173/devtools/ar-test.html?ar=8thwall' });
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    const st = await evaluate(`document.getElementById('status')?.textContent`);
    if (st && /needs-permission|error/.test(st)) break;
  }
  await sleep(4000);
  logs.push('before start: ' + (await evaluate(`document.getElementById('status')?.textContent + ' tracker=' + typeof window.__ar?.tracker`)));
  logs.push('click: ' + (await evaluate(`(() => { const b = document.getElementById('start'); b.click(); return 'disabled=' + b.disabled; })()`)));
  await sleep(500);
  logs.push('after click: ' + (await evaluate(`document.getElementById('status')?.textContent + ' btnHidden=' + document.getElementById('start').hidden`)));
  const t0 = Date.now();
  let n = 0;
  while (Date.now() - t0 < seconds * 1000) {
    await sleep(2500);
    const st = await evaluate(`document.getElementById('status')?.textContent + ' | ' + document.getElementById('readout')?.textContent`);
    const extra = await evaluate(`(() => { const s = window.__ar?.tracker.frame(); return s ? JSON.stringify({ vis: s.target.visible, ever: s.target.everSeen, cam: s.camera.elements.map(v => +v.toFixed(3)).slice(12, 15), p0: +s.projection.elements[0].toFixed(3), p5: +s.projection.elements[5].toFixed(3), tgt: s.target.matrix.elements.map(v => +v.toFixed(3)).slice(12, 15), sx: +Math.hypot(...s.target.matrix.elements.slice(0, 3)).toFixed(3) }) : 'no tracker'; })()`);
    logs.push(`t=${Math.round((Date.now() - t0) / 1000)}s ${st} ${extra}`);
    if (n < 6 && (Date.now() - t0) > n * (seconds * 1000 / 5)) await shot(`8w-track-${n++}.png`);
  }
  await shot('8w-track-final.png');
}

console.log(logs.join('\n'));
ws.close();
proc.kill();
process.exit(0);
