// Runs every src/**/*.check.mjs (3D, tracker and save-merge self-tests) and fails
// if any of them fails. Used by `npm run check` and by CI.
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const found = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === 'vendor' || name === 'node_modules') continue;
    if (statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.check.mjs')) found.push(p);
  }
})('src');

let failed = 0;
for (const file of found.sort()) {
  const r = spawnSync(process.execPath, [file], { encoding: 'utf8' });
  const last = (r.stdout || '').trim().split('\n').pop();
  if (r.status === 0) console.log(`ok    ${file}  ${last}`);
  else {
    failed++;
    console.log(`FAIL  ${file}\n${r.stdout}\n${r.stderr}`);
  }
}
console.log(`\n${found.length - failed}/${found.length} checks passed`);
process.exit(failed ? 1 : 0);
