// Self-test for the dictionaries (run by `npm run check`):
// - every key in a namespace's en.js exists in zh/ms/ta of that namespace, and vice versa
// - no empty or non-string values
// - {placeholders} match per key across languages
// - no key appears in two namespaces, and no key is written twice in one file
// - t() falls back to English, then to the key, and fills placeholders (under node)
// - a first visit picks the browser language (zh/ms/ta), else English
// - the code uses only keys that exist: t('literal') calls, t(`templates.${x}`) patterns and
//   key-like strings kept in constants (NAV in Common.jsx); and every key is used somewhere
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGS, NAMESPACES, t, setLang, getLang, TEXT_SIZES, setTextSize, getTextSize } from './core.js';

const here = dirname(fileURLToPath(import.meta.url));
const errors = [];
const fail = (msg) => errors.push(msg);
const ids = LANGS.map((l) => l.id);
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

// The quoted property names of the dictionary's object literal, in source order, read with a
// small tokenizer (strings, comments, nesting) so two keys on one line are both seen. A string
// is a key when it sits directly in the top-level object, after `{` or `,`, and before `:`.
function sourceKeys(src) {
  const keys = [];
  let depth = 0;
  let last = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') {
      i = src.indexOf('\n', i);
      if (i < 0) break;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      i = src.indexOf('*/', i + 2) + 1;
      if (i <= 0) break;
      continue;
    }
    if (/\s/.test(c)) continue;
    if (c === "'" || c === '"' || c === '`') {
      const before = last;
      let j = i + 1;
      let text = '';
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\') {
          text += src[j + 1];
          j += 2;
        } else text += src[j++];
      }
      i = j;
      last = c;
      if (depth === 1 && (before === '{' || before === ',') && /^\s*:/.test(src.slice(j + 1, j + 40))) keys.push(text);
      continue;
    }
    if ('{[('.includes(c)) depth++;
    else if ('}])'.includes(c)) depth--;
    last = c;
  }
  return keys;
}

const owner = new Map(); // key -> namespace, to catch keys used in two namespaces
const counts = {};

for (const [ns, byLang] of Object.entries(NAMESPACES)) {
  const en = byLang.en;
  counts[ns] = Object.keys(en).length;

  for (const id of ids) {
    const dict = byLang[id];
    const file = `${ns}/${id}.js`;
    if (!dict || typeof dict !== 'object') {
      fail(`${file}: missing or not an object`);
      continue;
    }
    for (const [key, value] of Object.entries(dict)) {
      if (typeof value !== 'string' || !value.trim()) fail(`${file}: '${key}' is empty or not a string`);
      if (!(key in en)) fail(`${file}: '${key}' is not in ${ns}/en.js`);
      else if (typeof value === 'string' && placeholders(value) !== placeholders(en[key])) {
        fail(`${file}: '${key}' placeholders {${placeholders(value)}} differ from en {${placeholders(en[key])}}`);
      }
    }
    if (id !== 'en') for (const key of Object.keys(en)) if (!(key in dict)) fail(`${file}: missing '${key}'`);

    // A key written twice in one object literal silently keeps the last value; read the source.
    const written = sourceKeys(readFileSync(join(here, ns, `${id}.js`), 'utf8'));
    const seen = new Set();
    for (const key of written) {
      if (seen.has(key)) fail(`${file}: '${key}' is written twice`);
      seen.add(key);
    }
    if (seen.size !== Object.keys(dict).length) {
      fail(`${file}: read ${seen.size} keys from the source but the module has ${Object.keys(dict).length} (unquoted or computed keys?)`);
    }
  }

  for (const key of Object.keys(en)) {
    if (owner.has(key)) fail(`'${key}' is in both ${owner.get(key)} and ${ns}`);
    else owner.set(key, ns);
  }
}

// The tokenizer itself: two keys on one line, a key-like word inside a value, comments.
const tokenized = sourceKeys(
  "export default {\n  'a.b': 'A', 'c.d': 'Time: {x}', // 'x.y': 'gone'\n  /* 'p.q': 1 */ \"e.f\": 'It\\'s ok: \\'g.h\\': no',\n};",
).join(' ');
if (tokenized !== 'a.b c.d e.f') fail(`the duplicate-key tokenizer read '${tokenized}', expected 'a.b c.d e.f'`);

// The runtime lookup works without a browser (no window, localStorage or navigator).
const probe = '__i18n_check_missing__';
if (t(probe) !== probe) fail('t() should return the key when it is missing everywhere');
if (t('{count} of {total} {missing}', { count: 0, total: 2 }) !== '0 of 2 {missing}') fail('t() did not fill placeholders');
for (const id of ids) {
  setLang(id);
  if (getLang() !== id) fail(`setLang('${id}') did not switch the language`);
}
setLang('xx');
if (getLang() !== ids[ids.length - 1]) fail('setLang() should ignore unknown ids');
for (const size of TEXT_SIZES) {
  setTextSize(size);
  if (getTextSize() !== size) fail(`setTextSize('${size}') did not apply`);
}

// English fallback: a fresh core.js, built while one Chinese string is missing, shows the
// English one for it (and still Chinese for the rest). The dictionary is restored after.
{
  const zh = NAMESPACES.ui.zh;
  const en = NAMESPACES.ui.en;
  const [gapKey, other] = Object.keys(en).filter((k) => zh[k] && zh[k] !== en[k]);
  const kept = zh[gapKey];
  delete zh[gapKey];
  try {
    const gap = await import('./core.js?english-fallback');
    gap.setLang('zh');
    if (gap.t(gapKey) !== en[gapKey]) fail(`t('${gapKey}') with no Chinese text gave '${gap.t(gapKey)}', expected the English '${en[gapKey]}'`);
    if (gap.t(other) !== zh[other]) fail(`t('${other}') in Chinese gave '${gap.t(other)}', expected '${zh[other]}'`);
  } finally {
    zh[gapKey] = kept;
  }
}

// First visit: the first supported browser language wins (fresh module instance per case).
const firstVisit = [
  [['ta-SG', 'en'], 'ta'],
  [['fr-FR', 'zh-CN'], 'zh'],
  [['en-SG', 'ms'], 'en'],
  [['de-DE'], 'en'],
];
for (const [languages, want] of firstVisit) {
  Object.defineProperty(globalThis, 'navigator', { value: { languages, language: languages[0] }, configurable: true, writable: true });
  const fresh = await import(`./core.js?first-visit=${languages.join(',')}`);
  if (fresh.getLang() !== want) fail(`first visit with ${languages} picked '${fresh.getLang()}', expected '${want}'`);
}

// Keys in code. Every .js/.jsx/.mjs file under src (not the dictionaries, vendor or checks):
// - t('literal') must exist in en (a typo would show the raw key on screen)
// - t(`prefix.${x}.suffix`) must match at least one en key
// - a string that looks like a key (starts with a known prefix such as 'nav.') must exist,
//   which covers keys kept in constants and translated later, like NAV in Common.jsx
// - every en key is reached by one of those
const merged = Object.assign({}, ...Object.values(NAMESPACES).map((ns) => ns.en));
const allKeys = Object.keys(merged);
const esc = (s) => s.replace(/[.*+?^$()|[\]\\{}-]/g, '\\$&');
const prefixes = [...new Set(allKeys.map((k) => k.split('.')[0]))];
const keyLike = new RegExp(`(['"\`])((?:${prefixes.map(esc).join('|')})\\.[\\w.-]*[\\w-])\\1`, 'g');
const srcRoot = join(here, '..');
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === 'vendor' || name === 'node_modules') continue;
    if (statSync(p).isDirectory()) {
      if (dir === here && Object.hasOwn(NAMESPACES, name)) continue; // src/i18n/{ui,content,tour}
      walk(p);
    } else if (/\.(jsx?|mjs)$/.test(name) && !name.endsWith('.check.mjs')) files.push(p);
  }
})(srcRoot);

const used = new Set();
const patterns = [];
let literalCalls = 0;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const where = relative(srcRoot, file).replace(/\\/g, '/');
  const reported = new Set();
  const check = (key, what) => {
    used.add(key);
    if (key in merged || reported.has(key)) return;
    reported.add(key);
    fail(`${where}: ${what} '${key}' is not in any en.js`);
  };
  for (const m of src.matchAll(/\bt\(\s*(['"])([^'"\n]+)\1/g)) {
    literalCalls++;
    check(m[2], 't()');
  }
  for (const m of src.matchAll(/\bt\(\s*`([^`]*)`/g)) {
    if (!m[1].includes('${')) {
      literalCalls++;
      check(m[1], 't()');
      continue;
    }
    const re = new RegExp(`^${m[1].split(/\$\{[^}]*\}/).map(esc).join('.+')}$`);
    patterns.push(re);
    if (!allKeys.some((k) => re.test(k))) fail(`${where}: t(\`${m[1]}\`) matches no key in any en.js`);
  }
  for (const m of src.matchAll(keyLike)) check(m[2], 'the key-like string');
}
for (const key of allKeys) {
  if (!used.has(key) && !patterns.some((re) => re.test(key))) fail(`'${key}' (${owner.get(key)}/en.js) is never used in the code`);
}

if (errors.length) {
  console.log(errors.join('\n'));
  console.log(`${errors.length} i18n problem(s)`);
  process.exit(1);
}
const total = Object.values(counts).reduce((a, b) => a + b, 0);
console.log(
  `i18n ok: ${ids.length} languages, ${total} keys (${Object.entries(counts).map(([ns, n]) => `${ns} ${n}`).join(', ')}), coverage and placeholders match; code uses ${literalCalls} literal and ${patterns.length} template keys, all defined, none unused`,
);
