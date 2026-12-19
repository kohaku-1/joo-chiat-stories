// App content. Heritage facts are drafted from public sources (listed in SOURCES)
// and must be checked by the team before the pitch. All events are SAMPLES.
//
// Text fields are getters that read the current language through t(), so every
// read returns English, Chinese, Malay or Tamil (src/i18n/README.md, "Content
// getters"). The English lives in src/i18n/content/en.js. Ids, dates, numbers,
// links and kindId stay plain because code relies on them.
import { t, langInfo } from './i18n/core.js';

export const SEASONS = {
  peranakan: {
    id: 'peranakan',
    number: 1,
    get name() { return t('season.peranakan.name'); },
    get tagline() { return t('season.peranakan.tagline'); },
    get dates() { return t('season.peranakan.dates'); },
    status: 'now',
  },
  eurasian: {
    id: 'eurasian',
    number: 2,
    get name() { return t('season.eurasian.name'); },
    get tagline() { return t('season.eurasian.tagline'); },
    get dates() { return t('season.eurasian.dates'); },
    status: 'next',
  },
};

export const CURRENT_SEASON = 'peranakan';

export const SPOTS = {
  'koon-seng': {
    id: 'koon-seng',
    season: 'peranakan',
    get name() { return t('spot.koon-seng.name'); },
    get street() { return t('spot.koon-seng.street'); },
    get area() { return t('spot.koon-seng.area'); },
    get era() { return t('spot.koon-seng.era'); },
    status: 'live',
    get summary() { return t('spot.koon-seng.summary'); },
  },
  'eurasian-quarter': {
    id: 'eurasian-quarter',
    season: 'eurasian',
    get name() { return t('spot.eurasian-quarter.name'); },
    get street() { return t('spot.eurasian-quarter.street'); },
    get area() { return t('spot.eurasian-quarter.area'); },
    status: 'next',
    get summary() { return t('spot.eurasian-quarter.summary'); },
  },
};

// Pins on the facade. x/y are fractions of the house front (0 = left/top).
export const HOTSPOTS = [
  { n: 1, x: 0.5, y: 0.056 },
  { n: 2, x: 0.28, y: 0.36 },
  { n: 3, x: 0.5, y: 0.82 },
  { n: 4, x: 0.235, y: 0.895 },
  { n: 5, x: 0.83, y: 0.62 },
].map((h) =>
  Object.defineProperties(h, {
    title: { get: () => t(`facade.${h.n}.title`), enumerable: true },
    text: { get: () => t(`facade.${h.n}.text`), enumerable: true },
  }),
);

// Chapters of the Stories screen: story.<n>.title and story.<n>.p<m> paragraphs.
const chapter = (n, paragraphs) => ({
  get title() { return t(`story.${n}.title`); },
  get body() { return Array.from({ length: paragraphs }, (_, i) => t(`story.${n}.p${i + 1}`)); },
});
export const STORY = [chapter(1, 2), chapter(2, 2), chapter(3, 1)];

export const SOURCES = [
  'National Heritage Board. (n.d.). History of Katong-Joo Chiat. Roots.gov.sg.',
  'National Heritage Board. (2020). Communities of Katong-Joo Chiat. Roots.gov.sg.',
  'Urban Redevelopment Authority. (n.d.). Joo Chiat Conservation Area.',
];

// Biweekly Saturday activities co-run with stakeholders. SAMPLE EVENTS.
// kindId picks the colour class (kind-<kindId>) and stays English; `kind` is the shown label.
// Text keys: event.<id>.title / place / host / blurb / do1..do3 / offer / price, kind.<kindId>.
const eventText = (e, { offer = true } = {}) =>
  Object.defineProperties(e, {
    title: { get: () => t(`event.${e.id}.title`), enumerable: true },
    kind: { get: () => t(`kind.${e.kindId}`), enumerable: true },
    place: { get: () => t(`event.${e.id}.place`), enumerable: true },
    host: { get: () => t(`event.${e.id}.host`), enumerable: true },
    blurb: { get: () => t(`event.${e.id}.blurb`), enumerable: true },
    doList: { get: () => [1, 2, 3].map((n) => t(`event.${e.id}.do${n}`)), enumerable: true },
    offer: offer ? { get: () => t(`event.${e.id}.offer`), enumerable: true } : { value: null, enumerable: true },
    price: { get: () => t(`event.${e.id}.price`), enumerable: true },
  });

export const EVENTS = [
  eventText({
    id: 'kueh-chang',
    date: '2026-12-12',
    time: '10:00 – 12:00',
    kindId: 'workshop',
    spot: 'koon-seng',
    capacity: 16,
    badge: 'kueh-chang',
  }),
  eventText({
    id: 'food-trail',
    date: '2026-12-26',
    time: '15:00 – 18:00',
    kindId: 'food-trail',
    spot: 'koon-seng',
  }),
  eventText({
    id: 'beads-kebaya',
    date: '2027-01-09',
    time: '14:00 – 17:00',
    kindId: 'craft',
    spot: 'koon-seng',
    capacity: 30,
  }),
  eventText(
    {
      id: 'pintu-pagar-walk',
      date: '2027-01-23',
      time: '10:00 – 11:30',
      kindId: 'walk',
      spot: 'koon-seng',
      capacity: 15,
    },
    { offer: false },
  ),
  eventText({
    id: 'tok-panjang',
    date: '2027-02-06',
    time: '12:00 – 14:00',
    kindId: 'feast',
    spot: 'koon-seng',
    capacity: 24,
  }),
  eventText({
    id: 'nyonya-market',
    date: '2027-02-20',
    time: '17:00 – 22:00',
    kindId: 'market',
    spot: 'koon-seng',
  }),
];

// Calendar colour groups, by kindId.
export const KIND_GROUP = {
  workshop: 'handson',
  craft: 'handson',
  'food-trail': 'food',
  feast: 'food',
  market: 'food',
  walk: 'walk',
};

// Badges for attending hands-on events (collected by scanning the host's QR).
export const BADGES = {
  'kueh-chang': {
    get name() { return t('badge.kueh-chang.name'); },
    event: 'kueh-chang',
    get how() { return t('badge.kueh-chang.how'); },
    get text() { return t('badge.kueh-chang.text'); },
  },
};

// Rewards for doing both halves of the season: the Lens stamp at the houses and a
// hands-on event. CONCEPT ONLY. Old Bibik's Peranakan Kitchen is a real restaurant
// used as an example partner; it has not agreed to any offer, so the voucher
// screen says so, shows a SAMPLE watermark and uses an obvious DEMO- code.
// The business name and address stay as written on the shopfront.
export const REWARDS = {
  'sago-gula-melaka': {
    business: 'Old Bibik’s Peranakan Kitchen',
    address: '328 Joo Chiat Road #01-02, Singapore 427585',
    get near() { return t('reward.sago-gula-melaka.near'); },
    discount: '50%',
    get offer() { return t('reward.sago-gula-melaka.offer'); },
    get dish() { return t('reward.sago-gula-melaka.dish'); },
    photo: '/rewards/sago-gula-melaka.jpg',
    requires: [
      {
        kind: 'stamp',
        id: 'koon-seng',
        get label() { return t('reward.sago-gula-melaka.stamp.label'); },
        get how() { return t('reward.sago-gula-melaka.stamp.how'); },
        link: '/lens',
      },
      {
        kind: 'badge',
        id: 'kueh-chang',
        get label() { return t('reward.sago-gula-melaka.badge.label'); },
        get how() { return t('reward.sago-gula-melaka.badge.how'); },
        link: '/event/kueh-chang',
      },
    ],
  },
};

// Season 2 preview: nextEvent.<id>.title / .when, kind.<kindId>.
const nextEvent = (id, kindId) => ({
  id,
  kindId,
  get title() { return t(`nextEvent.${id}.title`); },
  get kind() { return t(`kind.${kindId}`); },
  get when() { return t(`nextEvent.${id}.when`); },
});
export const NEXT_SEASON_EVENTS = [
  nextEvent('devil-curry', 'workshop'),
  nextEvent('kristang-walk', 'walk'),
  nextEvent('sugee-cake', 'workshop'),
];

const pad = (n) => String(n).padStart(2, '0');
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function upcoming(spotId) {
  const all = EVENTS.filter((e) => !spotId || e.spot === spotId);
  const today = todayISO();
  const next = all.filter((e) => e.date >= today);
  return next.length ? next : all.slice(-1);
}

export const nextEventAt = (spotId) => upcoming(spotId)[0];

// Dates in the current language's own order and month names (en-SG, zh-Hans-SG, ms-SG, ta-SG).
export function fmtDate(iso) {
  const d = new Date(`${iso}T00:00:00`);
  const fmt = (opts) => d.toLocaleDateString(langInfo().htmlLang, opts);
  return {
    dow: fmt({ weekday: 'short' }),
    day: d.getDate(),
    mon: fmt({ month: 'short' }),
    monthYear: fmt({ month: 'long', year: 'numeric' }),
    full: fmt({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
  };
}

export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
