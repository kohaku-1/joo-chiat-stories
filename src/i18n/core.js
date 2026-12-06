// Language, text size and the t() lookup, as plain JS (no React, no JSX).
// Content modules (content.js, eras.js, interior.js) and node check scripts import
// this file directly; React screens import from ./index.jsx, which re-exports it.
// Every browser global is guarded so the module also loads under node.
import uiEn from './ui/en.js';
import uiZh from './ui/zh.js';
import uiMs from './ui/ms.js';
import uiTa from './ui/ta.js';
import contentEn from './content/en.js';
import contentZh from './content/zh.js';
import contentMs from './content/ms.js';
import contentTa from './content/ta.js';
import tourEn from './tour/en.js';
import tourZh from './tour/zh.js';
import tourMs from './tour/ms.js';
import tourTa from './tour/ta.js';

// Ids and labels are fixed. `label` is written in the language itself; `short` sits
// on the header button; `htmlLang` goes on <html lang>.
export const LANGS = [
  { id: 'en', label: 'English', short: 'EN', htmlLang: 'en-SG' },
  { id: 'zh', label: '中文', short: '中文', htmlLang: 'zh-Hans-SG' },
  { id: 'ms', label: 'Bahasa Melayu', short: 'BM', htmlLang: 'ms-SG' },
  { id: 'ta', label: 'தமிழ்', short: 'தமிழ்', htmlLang: 'ta-SG' },
];
export const TEXT_SIZES = ['normal', 'larger', 'largest'];
export const DEFAULT_LANG = 'en';
export const LANG_KEY = 'jcs-lang';
export const TEXT_SIZE_KEY = 'jcs-text-size';

// One file per namespace per language. The check script compares them namespace by namespace.
export const NAMESPACES = {
  ui: { en: uiEn, zh: uiZh, ms: uiMs, ta: uiTa },
  content: { en: contentEn, zh: contentZh, ms: contentMs, ta: contentTa },
  tour: { en: tourEn, zh: tourZh, ms: tourMs, ta: tourTa },
};

const DICTS = Object.fromEntries(
  LANGS.map(({ id }) => [id, Object.assign({}, ...Object.values(NAMESPACES).map((ns) => ns[id] || {}))]),
);

const isLang = (id) => LANGS.some((l) => l.id === id);
const isSize = (id) => TEXT_SIZES.includes(id);

// localStorage can be missing (node), blocked (private mode) or throw on access.
// Checking window first also keeps newer node versions from warning about it.
const storage = () => (typeof window !== 'undefined' && window.localStorage) || null;
const load = (key) => {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
};
const save = (key, value) => {
  try {
    storage()?.setItem(key, value);
  } catch {
    /* ignore */
  }
};

// First visit: the first browser language we support wins, else English.
function detectLang() {
  if (typeof navigator === 'undefined') return DEFAULT_LANG;
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const pref of prefs) {
    const base = String(pref || '').toLowerCase().split('-')[0];
    if (isLang(base)) return base;
  }
  return DEFAULT_LANG;
}

const fresh = () => ({
  state: {
    lang: isLang(load(LANG_KEY)) ? load(LANG_KEY) : detectLang(),
    textSize: isSize(load(TEXT_SIZE_KEY)) ? load(TEXT_SIZE_KEY) : 'normal',
  },
  listeners: new Set(),
});
// Dev only: a hot update can load a second copy of this file (core.js?t=…) while older
// modules keep the first. Both copies keep the state and listeners on window, so they
// always agree on the language (no screen in one language with content in another).
// Builds and node get their own copy (the check script relies on fresh instances).
const shared =
  import.meta.hot && typeof window !== 'undefined' ? (window.__jcsI18n ||= fresh()) : fresh();
const { state, listeners } = shared;
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const notify = () => listeners.forEach((fn) => fn());

export const langInfo = (id = state.lang) => LANGS.find((l) => l.id === id) || LANGS[0];

function applyToDocument() {
  // The 3D check scripts stub a bare `document` (no documentElement) before importing eras.js.
  const root = typeof document !== 'undefined' && document.documentElement;
  if (!root) return;
  root.lang = langInfo().htmlLang;
  root.dataset.textSize = state.textSize;
}
applyToDocument();

export const getLang = () => state.lang;
export const getTextSize = () => state.textSize;

export function setLang(id) {
  if (!isLang(id) || id === state.lang) return;
  state.lang = id;
  save(LANG_KEY, id);
  applyToDocument();
  notify();
  if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('jcs-lang', { detail: { lang: id } }));
  }
}

export function setTextSize(id) {
  if (!isSize(id) || id === state.textSize) return;
  state.textSize = id;
  save(TEXT_SIZE_KEY, id);
  applyToDocument();
  notify();
}

export const hasKey = (key, lang = state.lang) => Object.hasOwn(DICTS[lang] || {}, key);

// Current language, then English, then the key itself. {name} placeholders come from vars.
export function t(key, vars) {
  const text = DICTS[state.lang]?.[key] ?? DICTS.en[key] ?? key;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name) => (vars[name] === undefined ? match : String(vars[name])));
}

// Dev only (Vite strips this from builds; node has no import.meta.hot): editing a dictionary
// or this file reloads the page, so no screen keeps a second copy of the language state.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
