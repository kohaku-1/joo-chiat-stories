// Self-test for the first-visit tour (run by `npm run check`):
// - every tour.* key the tour uses exists in src/i18n/tour/en.js, and every key there is used
// - each stop's route is a bottom-nav page and its data-tour target exists in the screens
// - the store opens once per page load, remembers 'done' / 'skipped', and then stays closed
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import tourEn from '../i18n/tour/en.js';
import { STEPS } from './steps.js';

const here = dirname(fileURLToPath(import.meta.url));
const errors = [];
const fail = (msg) => errors.push(msg);
const read = (p) => readFileSync(join(here, p), 'utf8');

const sources = [
  ...readdirSync(here).filter((f) => /\.(jsx?|mjs)$/.test(f) && !f.endsWith('.check.mjs')).map(read),
  read('../screens/Home.jsx'),
];
const used = new Set(STEPS.flatMap((s) => [`tour.${s.id}.title`, `tour.${s.id}.text`]));
for (const src of sources) for (const m of src.matchAll(/['"`](tour\.[\w.-]+)['"`]/g)) used.add(m[1]);
for (const key of used) if (!(key in tourEn)) fail(`'${key}' is used but missing from i18n/tour/en.js`);
for (const key of Object.keys(tourEn)) if (!used.has(key)) fail(`'${key}' in i18n/tour/en.js is never used`);

const common = read('../components/Common.jsx');
const screens = readdirSync(join(here, '../screens')).filter((f) => f.endsWith('.jsx')).map((f) => read(`../screens/${f}`)).join('\n');
for (const s of STEPS) {
  if (s.route !== '/' && !common.includes(`'${s.route}'`)) fail(`stop '${s.id}': route ${s.route} is not a bottom-nav page`);
  const id = s.target.match(/data-tour="([\w-]+)"/)?.[1];
  if (!id) fail(`stop '${s.id}' has no [data-tour] target`);
  else if (!new RegExp(`data-tour=(?:"${id}"|\\{[^}]*'${id}')`).test(screens)) fail(`stop '${s.id}': no data-tour="${id}" in src/screens`);
}
if (!screens.includes('data-tour="replay"')) fail('Home.jsx has no "Take the tour again" link (data-tour="replay")');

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
if (!store.shouldAutoShow()) fail('a first visit should open the tour');
if (!store.autoShow() || store.getTour().phase !== 'welcome') fail('autoShow() should open the welcome sheet');
if (store.autoShow()) fail('autoShow() should open at most once per page load');
store.startTour();
store.goToStep(2);
if (store.getTour().phase !== 'tour' || store.getTour().step !== 2) fail('the tour should move between stops');
store.closeTour('done');
if (mem.get(store.TOUR_KEY) !== 'done' || store.getTour().phase !== null) fail("closeTour('done') should close and save 'done'");
store.replayTour();
if (store.getTour().phase !== 'welcome') fail('replayTour() should reopen the welcome sheet');
store.dismissTour();
if (mem.get(store.TOUR_KEY) !== 'done') fail('dismissTour() should not change the saved answer');

store = await fresh('second-visit');
if (store.shouldAutoShow() || store.autoShow()) fail('a saved answer should stop the tour opening by itself');

mem.clear();
store = await fresh('skip');
store.autoShow();
store.closeTour('skipped');
if (mem.get(store.TOUR_KEY) !== 'skipped') fail("closeTour('skipped') should save 'skipped'");

if (errors.length) {
  console.log(errors.join('\n'));
  console.log(`${errors.length} tour problem(s)`);
  process.exit(1);
}
console.log(`tour ok: ${used.size} keys used and defined, ${STEPS.length} stops on live pages and targets, store remembers the answer`);
