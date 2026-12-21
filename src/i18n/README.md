# Languages and Text Size

The app supports English, Simplified Chinese, Malay and Tamil, with three adjustable text sizes. Users can change both from the top-right menu.

| ID   | Language      | Button | HTML lang    |
| ---- | ------------- | ------ | ------------ |
| `en` | English       | EN     | `en-SG`      |
| `zh` | 中文            | 中文     | `zh-Hans-SG` |
| `ms` | Bahasa Melayu | BM     | `ms-SG`      |
| `ta` | தமிழ்         | தமிழ்  | `ta-SG`      |

The browser's language is used on first visit if supported; otherwise, English is selected.

## File Structure

```
src/i18n/
  core.js          Translation and text size logic
  index.jsx        React provider and useI18n()
  i18n.check.mjs   Dictionary self-test
  ui/              Interface translations
  content/         App content translations
  tour/            First-visit tour
```

React components import from `../i18n`. Plain JS modules use `i18n/core.js` to avoid loading React.

## Adding Translations

1. Add the new key to all four language dictionaries in the relevant folder.
2. Use `t('events.title')` or `t('home.stampsCount', { count, total })` to display translated text.
3. Run `npm run check` to validate the dictionaries.

Keys use `screen.thing` naming in lowerCamelCase. Missing translations fall back to English, then the key itself.

## Guidelines

- Call `t()` during renderin so language changes take effect.
- Use getters for translated content in `content.js`.
- Keep persistent state outside React state.
- Use short, natural Singaporean wording across all languages.
- Preserve local place names and use consistent translations for heritage terms.
- Keep numbers as digits and follow each language's date format.
- Clearly label sample content.

## Text and Fonts

- Text sizes: 100%, 115% and 130%. Tamil uses 94%, 108% and 122%.
- All text uses `rem` units.

## Known Limitations

Text embedded in the 3D street, such as signs and plaques, remains in English. Associated fact cards are translated.

## API

```
import { LANGS, TEXT_SIZES, t, getLang, setLang, getTextSize, setTextSize, langInfo } from './core.js';
import { useI18n, I18nProvider } from './index.jsx';

t(key, vars?)       // Current language, with English fallback
langInfo(id?)       // Language details
useI18n()           // { lang, setLang, textSize, setTextSize }

window.addEventListener('jcs-lang', (e) => e.detail.lang);
```
