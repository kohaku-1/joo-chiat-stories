# Languages and text size

The app speaks English, Chinese (Simplified), Malay and Tamil, as used in Singapore, and has
three text sizes. Readers change both with the two small boxes at the top right of Home,
Stories, Events and Passport (`src/components/SettingsMenu.jsx`).

| id | menu label | header button | `<html lang>` |
| --- | --- | --- | --- |
| `en` | English | EN | `en-SG` |
| `zh` | 中文 | 中文 | `zh-Hans-SG` |
| `ms` | Bahasa Melayu | BM | `ms-SG` |
| `ta` | தமிழ் | தமிழ் | `ta-SG` |

## Files

```
src/i18n/
  core.js          plain JS: LANGS, TEXT_SIZES, t(), getLang/setLang, getTextSize/setTextSize
  index.jsx        re-exports core.js, adds useI18n() and <I18nProvider>
  i18n.check.mjs   dictionary self-test (runs in `npm run check` and CI)
  ui/{en,zh,ms,ta}.js       screens and components
  content/{en,zh,ms,ta}.js  content.js, eras.js, interior.js data
  tour/{en,zh,ms,ta}.js     the first-visit tutorial
```

React files import from `'../i18n'`. Plain modules (content.js, eras.js, interior.js) import
from `'./i18n/core.js'` (or the right relative path) so they never pull in React.

## Add a string

1. Pick the namespace: screen or component text goes in `ui`, data in `content`, tutorial in `tour`.
2. Add the key to **all four** files of that namespace, with a real translation in each:

   ```js
   // src/i18n/ui/en.js
   'events.interested': 'I’m interested',
   // src/i18n/ui/zh.js
   'events.interested': '我有兴趣',
   // src/i18n/ui/ms.js
   'events.interested': 'Saya berminat',
   // src/i18n/ui/ta.js
   'events.interested': 'எனக்கு ஆர்வம் உண்டு',
   ```

3. Use it: `import { t } from '../i18n';` then `{t('events.interested')}`.
4. Run `npm run check`. It fails if a key is missing in any language, a value is empty,
   placeholders differ, or a key exists in two namespaces or twice in one file.

Placeholders use braces and must appear in every language (order can change):

```js
'home.stampsCount': '{count} of {total} stamps collected',   // en
'home.stampsCount': '{total} முத்திரைகளில் {count} சேகரிக்கப்பட்டன', // ta
t('home.stampsCount', { count: 1, total: 2 })
```

If a key is missing, `t()` shows English, then the key itself, so a gap never breaks a screen.

## Key names

`namespace.thing`, lowerCamelCase after the dot, prefixed by the screen or the data id:
`home.openLens`, `nav.events`, `common.back`, `settings.size.largest`, `events.*`, `passport.*`,
`lens.*`, `inside.*`, `spot.koon-seng.title`, `event.kueh-chang.desc`, `era.1960s.caption`,
`fact.tourists.text`, `tour.*`. Group related keys with a shared prefix (`home.step.scan.title`).

## How a language change reaches every screen

`setLang(id)` saves the choice (localStorage `jcs-lang`), sets `<html lang>`, notifies
`useI18n()` and fires a `jcs-lang` event on `window`. `<I18nProvider>` (in `src/main.jsx`)
renders the app inside `<Fragment key={lang}>`, so the whole tree remounts and every `t()` call
runs again. Screens therefore just call `t()` while rendering; no hook is needed.

Two rules follow from that:

- Call `t()` while rendering or inside a function, never once at module load
  (`const LABEL = t('x')` at the top of a file would freeze the first language).
  Keep keys in module constants instead and translate at render, like `NAV` in `Common.jsx`.
- State that must survive a language switch has to live outside React state (localStorage,
  a module variable) because the tree remounts.

## Content getters

Content objects stay the same objects; their text fields become getters that call `t()`, so
`SPOTS['koon-seng'].name` returns the current language every time it is read:

```js
import { t } from './i18n/core.js';

export const SPOTS = {
  'koon-seng': {
    id: 'koon-seng',
    get name() { return t('spot.koon-seng.name'); },
    street: 'Koon Seng Road', // proper nouns can stay plain strings
  },
};
```

The English text moves into `content/en.js` and the other three files get the translations.
Ids, dates, slugs and CSS hooks stay plain, language-free fields (for example, `EventCard`
colours the date block from `event.kindId` when it exists, otherwise from `event.kind`).

## Text size

`setTextSize('normal' | 'larger' | 'largest')` saves `jcs-text-size` and sets
`<html data-text-size>`. `src/index.css` scales the root font size to 100 / 115 / 130%
(Tamil 94 / 108 / 122%, because its glyphs run larger at the same nominal size). All type is
in rem, so new styles scale for free; size boxes in px and let text wrap. Check new screens at
"largest" on a 375 px wide phone in Tamil, the longest language (and on 320 px if you can).

Layout rules in `index.css` that keep long translations tidy:

- `.btn` puts its icon and label on one line of text (not a flex row), so a label that wraps
  stays centred with the icon leading the first line. Write `<Icon /> {label}` with the space;
  the icon has a small end margin of its own.
- Tamil buttons are a step smaller with less side padding; Tamil headings (base `h1`/`h2`,
  the Home hero, event hero, Passport card) are capped to the screen width so one long word
  wraps whole instead of breaking in the middle. Screen rules that set their own heading size
  win over the base caps (they use `:where()`).
- Below 360 px in Tamil, header titles move to a row under the buttons, and at the bigger
  sizes event cards put the date in a pill on top.
- The bottom nav keeps equal fifths unless a one-word label needs more room.

## Fonts

Young Serif and Plus Jakarta Sans have no Chinese or Tamil glyphs. The font stacks fall back to
system fonts that do (`--cjk`, `--tamil` in `index.css`); no extra web fonts are loaded.
`:lang(zh)` and `:lang(ta)` turn off faux italics and letter-spacing, and give Tamil more line
height. Put `lang` on an element whose text is in another language than the page
(the language menu does this for each language name).

## Wording conventions

- Singapore usage in every language. Short, warm sentences; no em dashes in UI copy.
- Proper nouns stay as on the street signs in Malay and Tamil (Joo Chiat, Koon Seng Road,
  Katong). Chinese uses the established names: 如切, 坤成路, 加东.
- Peranakan 土生华人 (or 峇峇娘惹 where it fits), Nyonya 娘惹, Baba 峇峇, kueh chang 娘惹粽,
  kebaya 可峇雅, sago gula melaka (zh 椰糖西米). Source citations stay untranslated.
- Heritage: zh 遗产 (Heritage Lens 遗产镜头, Heritage Passport 遗产护照),
  ms warisan (Lensa Warisan, Pasport Warisan), ta மரபுடைமை (மரபுடைமை லென்ஸ், மரபுடைமைக் கடப்பிதழ்).
- Stamps: zh 印章, ms cop, ta முத்திரை. Events: zh 活动, ms acara, ta நிகழ்வுகள்.
- Digits stay digits; dates follow each language's natural order.
- Sample content stays labelled as samples; translate what exists, never add claims.
- The language menu carries the required note that translations were drafted with AI help
  and are being checked by native speakers (`settings.aiNote`).

## Known gaps

- Words painted on the 3D street stay in English in every language: the workshop sign
  ("Kueh chang workshop / Sat 10am", `src/lens/street.js`), the URA award plaque, "TO LET"
  and the taxi roof sign (`src/world/vehicles.js`). They are canvas textures drawn when the
  street is built, and Singapore street signs are in English, so they read as signage. The
  fact cards they open are translated. To translate the workshop sign later, let `sign()` in
  `street.js` take a function for its text and pass `() => t('fact.workshop.sign')`, so the
  text is read when the Lens builds the street, not once at module load.

## API

```js
import { LANGS, TEXT_SIZES, t, getLang, setLang, getTextSize, setTextSize, langInfo, hasKey } from './core.js';
import { useI18n, I18nProvider } from './index.jsx'; // plus everything above

LANGS            // [{ id, label, short, htmlLang }, ...]
TEXT_SIZES       // ['normal', 'larger', 'largest']
t(key, vars?)    // current language -> English -> key; fills {placeholders}
langInfo(id?)    // the LANGS entry (current language by default)
hasKey(key, id?) // true if the key exists in that language
useI18n()        // { lang, setLang, textSize, setTextSize } for controls
window.addEventListener('jcs-lang', (e) => e.detail.lang)
```

First visit: the first browser language that is zh, ms, ta or en wins, else English.

The language button shows a globe over the current language's short name, and the menu title
is also given in English ("மொழி · Language"), so a visitor who landed in a script they can't
read still finds the switch.

Dev only: editing a dictionary or `core.js` reloads the page. A hot update can still load a
second copy of `core.js` (`core.js?t=…`); both copies keep their state on
`window.__jcsI18n`, so they always agree on the language. Builds and node keep a private copy.
