// Coach-mark steps over the real UI. Targets are the data-tour="..." hooks in
// src/screens/Home.jsx (the Lens button) and src/components/Common.jsx (bottom nav).
// Text is stored as tour.* keys and translated at render time.
//
// pad:    space between the target and the spotlight edge (px)
// radius: spotlight corner radius (px)
// fixed:  the target sits in a fixed bar, so the page is never scrolled for it
// place:  'auto' (below if it fits, else above) or 'above'

export const STEPS = [
  {
    id: 'lens',
    target: '[data-tour="lens"]',
    icon: 'scan',
    chip: 'tour.lens.chip',
    title: 'tour.lens.title',
    body: ['tour.lens.text', 'tour.lens.eras'],
    pad: 6,
    radius: 20,
    place: 'auto',
  },
  {
    id: 'explore',
    target: '[data-tour="lens"]',
    icon: 'hand',
    title: 'tour.explore.title',
    list: [
      ['users', 'tour.explore.people'],
      ['home', 'tour.explore.door'],
      ['passport', 'tour.explore.stamp'],
    ],
    pad: 6,
    radius: 20,
    place: 'auto',
  },
  {
    id: 'stories',
    target: '[data-tour="nav-stories"]',
    icon: 'book',
    title: 'tour.stories.title',
    body: ['tour.stories.text'],
    pad: 2,
    radius: 16,
    fixed: true,
    place: 'above',
  },
  {
    id: 'events',
    target: '[data-tour="nav-events"]',
    icon: 'calendar',
    title: 'tour.events.title',
    body: ['tour.events.text'],
    pad: 2,
    radius: 16,
    fixed: true,
    place: 'above',
  },
  {
    id: 'passport',
    target: '[data-tour="nav-passport"]',
    icon: 'passport',
    title: 'tour.passport.title',
    body: ['tour.passport.text'],
    pad: 2,
    radius: 16,
    fixed: true,
    place: 'above',
  },
];

/** Every tour.* key the steps use (the check script compares them with the dictionary). */
export const stepKeys = () =>
  STEPS.flatMap((s) => [s.title, s.chip, ...(s.body || []), ...(s.list || []).map(([, k]) => k)]).filter(Boolean);
