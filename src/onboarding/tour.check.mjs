// Self-test for the first-visit tutorial (run by `npm run check`):
// - every tour.* key the tutorial uses exists in src/i18n/tour/en.js, and every key there is used
// - the coach-mark steps point at data-tour hooks that exist in Home.jsx / Common.jsx
// - the store opens the prompt once per page load, remembers 'done' / 'skipped', and a saved
//   answer stops it from opening by itself on the next visit
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import tourEn from '../i18n/tour/en.js';
import { STEPS, stepKeys } from './steps.js';

const here = dirname(fileURLToPath(import.meta.url));
const errors = [];
const fail = (msg) => errors.push(msg);
const read = (p) => readFileSync(join(here, p), 'utf8');

// Keys: literal t('tour.…') calls in the tutorial and Home, plus the keys held in steps.js.
const sources = [
  ...readdirSync(here).filter((f) => /\.(jsx?|mjs)$/.test(f) && !f.endsWith('.check.mjs')).map((f) => read(f)),
  read('../screens/Home.jsx'),
];
const used = new Set(stepKeys());
for (const src of sources) for (const m of src.matchAll(/['"`](tour\.[\w.-]+)['"`]/g)) used.add(m[1]);
for (const key of used) if (!(key in tourEn)) fail(`'${key}' is used but missing from i18n/tour/en.js`);
for (const key of Object.keys(tourEn)) if (!used.has(key)) fail(`'${key}' in i18n/tour/en.js is never used`);

// Targets: data-tour="lens" on Home, data-tour={label.replace('.', '-')} on the nav tabs.
const home = read('../screens/Home.jsx');
const common = read('../components/Common.jsx');
for (const s of STEPS) {
  const id = s.target.match(/data-tour="([\w-]+)"/)?.[1];
  if (!id) fail(`step '${s.id}' has no [data-tour] target`);
  else if (id.startsWith('nav-')) {
    if (!common.includes(`'nav.${id.slice(4)}'`) || !common.includes("data-tour={label.replace('.', '-')}")) {
      fail(`step '${s.id}': no nav tab with data-tour="${id}" in Common.jsx`);
    }
  } else if (!home.includes(`data-tour="${id}"`)) fail(`step '${s.id}': no data-tour="${id}" in Home.jsx`);
}
if (!home.includes('data-tour="replay"')) fail('Home.jsx has no "Take the tour again" link (data-tour="replay")');

// Store behaviour, with a stand-in localStorage.
const mem = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  },
};
const fresh = (tag) => import(`./store.js?${tag}`);

let store = await fresh('first');
if (!store.shouldAutoShow()) fail('a first visit should auto-show the prompt');
if (!store.autoShow() || store.getTour().phase !== 'prompt') fail('autoShow() should open the prompt');
if (store.autoShow()) fail('autoShow() should open at most once per page load');
store.acceptTour();
store.startSteps();
store.goToStep(2);
if (store.getTour().phase !== 'tour' || store.getTour().step !== 2) fail('the tour should move between steps');
store.closeTour('done');
if (mem.get(store.TOUR_KEY) !== 'done' || store.getTour().phase !== null) fail("closeTour('done') should close and save 'done'");
store.replayTour();
if (store.getTour().phase !== 'prompt') fail('replayTour() should reopen the prompt');
store.dismissTour();
if (mem.get(store.TOUR_KEY) !== 'done') fail('dismissTour() should not change the saved answer');

store = await fresh('second-visit');
if (store.shouldAutoShow() || store.autoShow()) fail('a saved answer should stop the automatic prompt');

mem.clear();
store = await fresh('skip');
store.autoShow();
store.closeTour('skipped');
if (mem.get(store.TOUR_KEY) !== 'skipped') fail("closeTour('skipped') should save 'skipped'");

if (errors.length) {
  console.log(errors.join('\n'));
  console.log(`${errors.length} tutorial problem(s)`);
  process.exit(1);
}
console.log(`tour ok: ${used.size} keys used and defined, ${STEPS.length} coach marks on live targets, store remembers the answer`);
