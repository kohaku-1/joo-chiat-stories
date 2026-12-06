import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import { subscribe, getTour, shouldAutoShow, autoShow, dismissTour } from './store';
import './host.css';

// Always mounted in App (tiny). It opens the tutorial by itself only on Home, once, for a
// first-time visitor: someone who arrives on #/lens, #/checkin/... or #/voucher/... from a
// QR code is not interrupted and gets it the first time they reach Home. The tutorial code
// (film, coach marks, styles) loads only when it is about to open.

const loadTutorial = () => import('./Tutorial');
const Tutorial = lazy(loadTutorial);

// Let Home's entrance settle before the prompt appears.
const AUTO_DELAY = 700;
// How often to look again while the language or text-size menu is open.
const MENU_POLL = 250;
const menuOpen = () => Boolean(document.querySelector('.set-pop'));

export default function TutorialHost({ route }) {
  const { phase } = useSyncExternalStore(subscribe, getTour, getTour);
  const onHome = route === '/';

  useEffect(() => {
    if (!onHome || !shouldAutoShow()) return undefined;
    let cancelled = false;
    let timer = 0;
    let waited = false;
    // A first-time visitor who went straight for the language (or text-size) menu finishes
    // with it first: the prompt waits until the menu has been closed for AUTO_DELAY. Picking a
    // language remounts the app, which starts this over, so the prompt opens in that language.
    const open = () => {
      if (cancelled) return;
      if (menuOpen()) {
        waited = true;
        timer = window.setTimeout(open, MENU_POLL);
        return;
      }
      if (waited) {
        waited = false;
        timer = window.setTimeout(open, AUTO_DELAY);
        return;
      }
      loadTutorial()
        .then(() => {
          if (cancelled) return;
          if (menuOpen()) open();
          else autoShow();
        })
        .catch(() => {}); // offline and not cached: no tutorial this time, the app still works
    };
    timer = window.setTimeout(open, AUTO_DELAY);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [onHome]);

  // Leaving Home another way (the back button, a link to the Lens) closes it without saving an
  // answer. App renders this host on every route, so this runs for every screen.
  useEffect(() => {
    if (!onHome && getTour().phase) dismissTour();
  }, [onHome]);

  if (!phase || !onHome) return null;
  return (
    <Suspense fallback={null}>
      <Tutorial />
    </Suspense>
  );
}
