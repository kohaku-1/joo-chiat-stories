// Runs on `npm install` (the "prepare" script): points git at the shared hooks
// in .githooks, so everyone gets the same guard rails. Never fails the install
// (CI and Vercel builds may run outside a git checkout).
import { execSync } from 'node:child_process';

try {
  execSync('git rev-parse --is-inside-work-tree', { stdio: 'ignore' });
  execSync('git config core.hooksPath .githooks', { stdio: 'ignore' });
} catch {
  // Not a git checkout: nothing to set up.
}
