// One stop per feature. Each opens its page, scrolls the target into view and highlights it.
// Copy lives in src/i18n/tour as tour.<id>.title and tour.<id>.text.
export const STEPS = [
  { id: 'lens', route: '/', target: '[data-tour="lens"]', icon: 'scan', label: 'nav.lens' },
  { id: 'stories', route: '/spot/koon-seng', target: '[data-tour="then-now"]', icon: 'book', label: 'nav.stories' },
  { id: 'events', route: '/events', target: '[data-tour="event"]', icon: 'calendar', label: 'nav.events' },
  { id: 'passport', route: '/passport', target: '[data-tour="pass"]', icon: 'passport', label: 'nav.passport' },
  { id: 'hunt', route: '/passport', target: '[data-tour="hunt"]', icon: 'pin', label: 'tour.hunt.label', soon: true },
];
