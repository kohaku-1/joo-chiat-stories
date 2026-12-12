// Minimal headless-Chrome driver over the DevTools protocol, shared by the
// run*.mjs scripts. Needs Node 22+ (global WebSocket). Chrome path: CHROME env
// or the default Windows install.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = dirname(fileURLToPath(import.meta.url));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const PHONES = {
  android: {
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    platform: 'Linux armv8l',
    userAgentMetadata: { brands: [{ brand: 'Google Chrome', version: '131' }], fullVersion: '131.0.0.0', platform: 'Android', platformVersion: '14', architecture: '', model: 'Pixel 8', mobile: true },
  },
  // Chrome cannot be Safari, but the UA makes the app and 8th Wall take their iOS paths.
  iphone: {
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
    platform: 'iPhone',
  },
};

// opts: { y4m: path for Chrome's fake camera, phone: 'android' | 'iphone' | null, size: [w, h], extraArgs }
export async function launch({ y4m = null, phone = 'android', size = [390, 844], extraArgs = [] } = {}) {
  const port = 9333 + Math.floor(Math.random() * 500);
  const prof = join(here, `prof-${process.pid}-${Date.now()}`);
  mkdirSync(prof, { recursive: true });
  const chrome = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const args = [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`,
    '--no-first-run', '--no-default-browser-check', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
    '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', `--window-size=${size[0]},${size[1]}`,
    ...(y4m ? ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`] : ['--use-fake-device-for-media-stream']),
    ...extraArgs, 'about:blank',
  ];
  const proc = spawn(chrome, args, { stdio: 'ignore' });
  let ws;
  for (let i = 0; i < 60 && !ws; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) ws = new WebSocket(page.webSocketDebuggerUrl);
    } catch {
      /* not up yet */
    }
    if (!ws) await sleep(200);
  }
  if (!ws) throw new Error('Chrome did not start');
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const pending = new Map();
  const logs = [];
  ws.addEventListener('message', ({ data }) => {
    const m = JSON.parse(data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
      return;
    }
    if (m.method === 'Runtime.consoleAPICalled') logs.push(`[${m.params.type}] ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
    if (m.method === 'Runtime.exceptionThrown') logs.push(`[exception] ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`);
    if (m.method === 'Network.loadingFailed') logs.push(`[netfail] ${m.params.errorText}`);
  });
  const send = (method, params = {}) =>
    new Promise((r) => {
      const i = ++id;
      pending.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const evaluate = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) return { evalError: r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text };
    return r.result?.result?.value;
  };
  const shot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    if (r.result?.data) writeFileSync(join(here, name), Buffer.from(r.result.data, 'base64'));
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  if (phone) {
    await send('Emulation.setUserAgentOverride', PHONES[phone]);
    await send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 2, mobile: true });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  }
  const close = async () => {
    try {
      ws.close();
    } catch {
      /* gone */
    }
    proc.kill();
    await sleep(500);
    try {
      rmSync(prof, { recursive: true, force: true });
    } catch {
      /* Chrome may still hold a file; the folder is git-ignored */
    }
  };
  return { send, evaluate, shot, logs, close, proc };
}
