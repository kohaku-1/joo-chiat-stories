// React side of the i18n contract. Everything plain (t, LANGS, setLang, ...) lives in
// ./core.js and is re-exported here, so screens import from '../i18n' only.
// This module is the contract's single entry point, so it mixes a hook, a component and
// plain exports on purpose (editing it does a full reload instead of a fast refresh).
/* oxlint-disable react/only-export-components */
import { Fragment, useSyncExternalStore } from 'react';
import { getLang, getTextSize, setLang, setTextSize, subscribe } from './core.js';

export * from './core.js';

// For the controls that change language or text size.
export function useI18n() {
  const lang = useSyncExternalStore(subscribe, getLang, getLang);
  const textSize = useSyncExternalStore(subscribe, getTextSize, getTextSize);
  return { lang, setLang, textSize, setTextSize };
}

// A language change remounts the whole tree (Fragment key), so every t() call and
// localized content getter reads the new language without hooks in each screen.
export function I18nProvider({ children }) {
  const lang = useSyncExternalStore(subscribe, getLang, getLang);
  return <Fragment key={lang}>{children}</Fragment>;
}
