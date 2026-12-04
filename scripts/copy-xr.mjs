// Copies the 8th Wall engine binary into public/external/xr so it is served
// from our own origin (the hosted 8th Wall CDN URLs stop working in 2027).
// Runs before `npm run dev` and `npm run build`; files that are already up to
// date are skipped, so repeat runs take a few milliseconds.
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, utimesSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', '@8thwall', 'engine-binary', 'dist');
const dest = join(root, 'public', 'external', 'xr');

// xr-face.js and the face models only serve face tracking, which we do not use.
const skip = (name) => name === 'xr-face.js' || /^face-.*\.tflite$/.test(name);

if (!existsSync(src)) {
  console.error(`copy-xr: ${src} is missing. Run npm install first.`);
  process.exit(1);
}

let copied = 0;
const sync = (from, to) => {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (skip(entry.name)) continue;
    const a = join(from, entry.name);
    const b = join(to, entry.name);
    if (entry.isDirectory()) {
      sync(a, b);
      continue;
    }
    const sa = statSync(a);
    const sb = existsSync(b) ? statSync(b) : null;
    if (sb && sb.size === sa.size && Math.abs(sb.mtimeMs - sa.mtimeMs) < 1000) continue;
    copyFileSync(a, b);
    utimesSync(b, sa.atime, sa.mtime); // the mtime match is what makes the next run a no-op
    copied += 1;
  }
};

sync(src, dest);
console.log(copied ? `copy-xr: copied ${copied} file(s) to public/external/xr` : 'copy-xr: up to date');
