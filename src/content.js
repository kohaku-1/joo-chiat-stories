// App content. Heritage facts are drafted from public sources (listed in SOURCES)
// and must be checked by the team before the pitch. All events are SAMPLES.

export const SEASONS = {
  peranakan: {
    id: 'peranakan',
    number: 1,
    name: 'Peranakan Season',
    tagline: 'Nyonya stories, kueh and kebaya, told on the streets where they happened.',
    dates: 'Dec 2026 – Feb 2027',
    status: 'now',
  },
  eurasian: {
    id: 'eurasian',
    number: 2,
    name: 'Eurasian Season',
    tagline: 'Kristang words, devil curry and sugee cake, from the families of Ceylon Road.',
    dates: 'Mar – May 2027',
    status: 'next',
  },
};

export const CURRENT_SEASON = 'peranakan';

export const SPOTS = {
  'koon-seng': {
    id: 'koon-seng',
    season: 'peranakan',
    name: 'Peranakan Houses',
    street: 'Koon Seng Road',
    area: 'Off Joo Chiat Road',
    era: 'Pre-war · named 1934',
    status: 'live',
    summary:
      'Two-storey terrace houses whose tiles, carvings and pintu pagar doors tell the story of the Peranakan families who made Katong-Joo Chiat home.',
  },
  'eurasian-quarter': {
    id: 'eurasian-quarter',
    season: 'eurasian',
    name: 'Eurasian Quarter',
    street: 'Ceylon Road',
    area: 'Around the Eurasian Community House',
    status: 'next',
    summary:
      'Home of the Eurasian Heritage Gallery, and the stories of a community with European and Asian roots.',
  },
};

// Pins on the facade. x/y are fractions of the house front (0 = left/top).
export const HOTSPOTS = [
  {
    n: 1, x: 0.5, y: 0.056,
    title: 'Plaster ornaments',
    text: 'Moulded flowers and swags decorate the roofline and pillars. They mix Chinese, Malay and European motifs, a style sometimes called "Chinese Baroque".',
  },
  {
    n: 2, x: 0.28, y: 0.36,
    title: 'Timber shutters',
    text: 'Tall louvred shutters and a sunburst fanlight let in breezes and light while keeping out the afternoon heat, long before air-conditioning.',
  },
  {
    n: 3, x: 0.5, y: 0.82,
    title: 'Pintu pagar',
    text: 'These carved half-doors sit in front of the main door. Families could open the main door for air and still stop passers-by from looking straight in.',
  },
  {
    n: 4, x: 0.235, y: 0.895,
    title: 'Majolica tiles',
    text: 'Glazed, colourful tiles, many imported from Europe and later Japan in the early 1900s, showed off a family’s taste and status.',
  },
  {
    n: 5, x: 0.83, y: 0.62,
    title: 'Five-foot way',
    text: 'The sheltered walkway in front of each house goes back to Singapore’s 1822 town plan, which called for covered paths for pedestrians.',
  },
];

export const STORY = [
  {
    title: 'From plantations to a seaside suburb',
    body: [
      'In the 1800s, much of Katong-Joo Chiat was covered in coconut plantations. In the early 1900s the land was sold off and built up into a seaside suburb.',
      'Joo Chiat is named after Chew Joo Chiat (1857–1926), a landowner who bought much of the area. As town grew crowded, Peranakan families moved here from Neil Road and Tanjong Pagar and built these pre-war terraces. In 1934, Lorong E East Coast was renamed Koon Seng Road.',
    ],
  },
  {
    title: 'Who are the Peranakans?',
    body: [
      'Peranakan Chinese are descendants of Chinese traders who settled in the Malay world and married into local communities. Men are called Baba and women Nyonya.',
      'Their culture blends Chinese, Malay and European influences, from Nyonya food and the sarong kebaya to fine beadwork. Many Peranakan families made Katong-Joo Chiat their home.',
    ],
  },
  {
    title: 'Protected for the next generation',
    body: [
      'Joo Chiat became a conservation area in 1993, so these facades are protected. Behind them, many houses are still family homes today.',
    ],
  },
];

export const SOURCES = [
  'National Heritage Board. (n.d.). History of Katong-Joo Chiat. Roots.gov.sg.',
  'National Heritage Board. (2020). Communities of Katong-Joo Chiat. Roots.gov.sg.',
  'Urban Redevelopment Authority. (n.d.). Joo Chiat Conservation Area.',
];

// Biweekly Saturday activities co-run with stakeholders. SAMPLE EVENTS.
export const EVENTS = [
  {
    id: 'kueh-chang',
    date: '2026-12-12',
    time: '10:00 – 12:00',
    title: 'Kueh Chang Wrapping Workshop',
    kind: 'Workshop',
    spot: 'koon-seng',
    place: 'A heritage kueh shop near Koon Seng Road',
    host: 'a heritage kueh chang maker',
    blurb:
      'Fold and tie your own Nyonya kueh chang, the pyramid rice dumpling wrapped in bamboo leaves, the way Joo Chiat’s dumpling makers have since the 1940s.',
    doList: [
      'Hear how a 1945 stall under a banyan tree grew into a Joo Chiat institution',
      'Learn to fold bamboo leaves into a cone, fill and tie 4 dumplings to take home',
      'Taste the blue-tinted rice (butterfly pea flower) and sweet-savoury filling',
    ],
    offer: '10% off kueh and dumplings at participating shops on the day',
    price: 'S$15 (materials)',
    capacity: 16,
    badge: 'kueh-chang',
  },
  {
    id: 'food-trail',
    date: '2026-12-26',
    time: '15:00 – 18:00',
    title: 'Peranakan Food Trail',
    kind: 'Food trail',
    spot: 'koon-seng',
    place: 'Starts at Koon Seng Road',
    host: 'heritage eateries along Joo Chiat Road',
    blurb:
      'A self-paced walk through heritage eateries, with a tasting at each stop and the story of the dish from the people who make it.',
    doList: [
      'Pick up your trail card in the app',
      'Taste a signature dish at each stop',
      'Collect a trail stamp at every eatery',
    ],
    offer: 'Show the app for 10% off at trail eateries',
    price: 'Free to join; pay for tastings',
  },
  {
    id: 'beads-kebaya',
    date: '2027-01-09',
    time: '14:00 – 17:00',
    title: 'Beads & Kebaya Afternoon',
    kind: 'Craft',
    spot: 'koon-seng',
    place: 'Five-foot way pop-up, Joo Chiat Road',
    host: 'Peranakan craftspeople',
    blurb:
      'Watch the beadwork behind kasut manek slippers and kebaya embroidery up close, then try a simple beading kit yourself.',
    doList: [
      'See how a pair of beaded slippers is made, bead by bead',
      'Try a beaded keychain starter kit',
      'Learn how kebaya embroidery changed over the decades',
    ],
    offer: 'Starter kit included for app users',
    price: 'Free (limited kits)',
    capacity: 30,
  },
  {
    id: 'pintu-pagar-walk',
    date: '2027-01-23',
    time: '10:00 – 11:30',
    title: 'Stories at the Pintu Pagar',
    kind: 'Walk',
    spot: 'koon-seng',
    place: 'Meet at Koon Seng Road',
    host: 'residents and Joo Chiat CC volunteers',
    blurb:
      'A small-group walk where residents share what it is like to live behind these famous facades, and how visitors can enjoy the street respectfully.',
    doList: [
      'Small groups of 15 so the street stays quiet',
      'Hear residents’ own memories of the street',
      'Learn the street’s photo etiquette',
    ],
    offer: null,
    price: 'Free',
    capacity: 15,
  },
  {
    id: 'tok-panjang',
    date: '2027-02-06',
    time: '12:00 – 14:00',
    title: 'Tok Panjang Long-Table Lunch',
    kind: 'Feast',
    spot: 'koon-seng',
    place: 'A Peranakan restaurant on Joo Chiat Road',
    host: 'a local Peranakan restaurant',
    blurb:
      'Share a tok panjang, the Peranakan long-table feast laid out for weddings and celebrations, and learn the story behind each dish.',
    doList: [
      'Share dishes like ayam buah keluak and chap chye',
      'Hear how the long table brought families together',
      'Meet others who love the neighbourhood',
    ],
    offer: 'Special set price for app users',
    price: 'S$38 per person',
    capacity: 24,
  },
  {
    id: 'nyonya-market',
    date: '2027-02-20',
    time: '17:00 – 22:00',
    title: 'Season Finale: Nyonya Night Market',
    kind: 'Market',
    spot: 'koon-seng',
    place: 'Joo Chiat Road',
    host: 'Katong-Joo Chiat merchants',
    blurb:
      'Close the Peranakan Season with stalls of kueh, crafts and music, and get a first look at what the Eurasian Season brings next.',
    doList: [
      'Browse kueh, craft and heritage stalls',
      'Get a sneak peek of Season 2',
      'Collect the limited-edition finale stamp',
    ],
    offer: 'Finale stamp for app users',
    price: 'Free entry',
  },
];

// Badges for attending hands-on events (collected by scanning the host's QR).
export const BADGES = {
  'kueh-chang': {
    name: 'Kueh Chang Maker',
    event: 'kueh-chang',
    how: 'Check in at the workshop',
    text: 'You folded and tied Nyonya rice dumplings at the Kueh Chang Wrapping Workshop.',
  },
};

// Rewards for doing both halves of the season: the Lens stamp at the houses and a
// hands-on event. CONCEPT ONLY. Old Bibik's Peranakan Kitchen is a real restaurant
// used as an example partner; it has not agreed to any offer, so the voucher
// screen says so, shows a SAMPLE watermark and uses an obvious DEMO- code.
export const REWARDS = {
  'sago-gula-melaka': {
    business: 'Old Bibik’s Peranakan Kitchen',
    address: '328 Joo Chiat Road #01-02, Singapore 427585',
    near: 'Two minutes’ walk from Koon Seng Road',
    discount: '50%',
    offer: '50% off sago gula melaka',
    dish: 'Chilled sago pearls in coconut milk with gula melaka (palm sugar) syrup.',
    photo: '/rewards/sago-gula-melaka.jpg',
    requires: [
      { kind: 'stamp', id: 'koon-seng', label: 'Heritage Lens stamp at Koon Seng Road', how: 'Point the Heritage Lens at the houses', link: '/lens' },
      { kind: 'badge', id: 'kueh-chang', label: 'Kueh Chang Maker badge', how: 'Check in at the kueh chang workshop', link: '/event/kueh-chang' },
    ],
  },
};

export const NEXT_SEASON_EVENTS = [
  { title: 'Devil Curry Cook-Along', kind: 'Workshop', when: 'Mar 2027' },
  { title: 'Kristang Words Walk', kind: 'Walk', when: 'Apr 2027' },
  { title: 'Sugee Cake Bake-Off', kind: 'Workshop', when: 'May 2027' },
];

const pad = (n) => String(n).padStart(2, '0');
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function upcoming(spotId) {
  const all = EVENTS.filter((e) => !spotId || e.spot === spotId);
  const t = todayISO();
  const next = all.filter((e) => e.date >= t);
  return next.length ? next : all.slice(-1);
}

export const nextEventAt = (spotId) => upcoming(spotId)[0];

export function fmtDate(iso) {
  const d = new Date(`${iso}T00:00:00`);
  return {
    dow: d.toLocaleDateString('en-SG', { weekday: 'short' }),
    day: d.getDate(),
    mon: d.toLocaleDateString('en-SG', { month: 'short' }),
    monthYear: d.toLocaleDateString('en-SG', { month: 'long', year: 'numeric' }),
    full: d.toLocaleDateString('en-SG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
  };
}

export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
