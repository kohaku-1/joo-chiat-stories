// Dev-only page (devtools/compile.html): compiles the AR target photo into a
// MindAR .mind file. The bytes are offered as a download and also exposed as
// window.__mind (base64) so a script can pick them up.
import { Compiler } from '../vendor/mindar/mindar-image.prod.js';
import { TARGET } from '../world/units.js';

const $ = (id) => document.getElementById(id);

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function run() {
  const img = $('target');
  img.src = TARGET.url;
  await img.decode();
  $('status').textContent = `Compiling ${img.naturalWidth} x ${img.naturalHeight} image…`;
  const started = performance.now();
  const compiler = new Compiler();
  await compiler.compileImageTargets([img], (percent) => {
    $('progress').value = percent;
  });
  const bytes = compiler.exportData();
  window.__mind = toBase64(bytes);
  window.__mindBytes = bytes.length;
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  $('progress').value = 100;
  $('status').textContent = `Done in ${seconds} s: ${(bytes.length / 1024).toFixed(0)} KB.`;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  link.download = 'koon-seng.mind';
  link.textContent = 'Download koon-seng.mind';
  $('download').append(link);
}

run().catch((err) => {
  console.error(err);
  window.__mindError = String(err);
  $('status').textContent = `Compile failed: ${err.message || err}`;
});
