import { lazy, Suspense, useEffect, useSyncExternalStore } from 'react';
import { subscribe, getTour, shouldAutoShow, autoShow, dismissTour } from './store';
import { STEPS } from './steps';
import './host.css';

// Always mounted, and tiny. The tour itself loads only when it is about to open. It opens by
// itself once, on Home, so visitors arriving from a QR code aren't interrupted.

const loadTutorial = () => import('./Tutorial');
const Tutorial = lazy(loadTutorial);

const AUTO_DELAY = 700;
const MENU_POLL = 250;
const menuOpen = () => Boolean(document.querySelector('.set-pop'));
const tourRoute = ({ phase, step }) => (phase === 'tour' ? STEPS[step].route : '/');

export default function TutorialHost({ route }) {
  const { phase } = useSyncExternalStore(subscribe, getTour, getTour);
  const onHome = route === '/';

  useEffect(() => {
    if (!onHome || !shouldAutoShow()) return undefined;
    let cancelled = false;
    let timer = 0;
    let waited = false;
    // If the language or text-size menu is open, wait until it has been closed for a moment,
    // so the tour opens in the language the visitor picked.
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
        .catch(() => {}); // offline and not cached: no tour this time
    };
    timer = window.setTimeout(open, AUTO_DELAY);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [onHome]);

  // The tour moves between pages itself. Landing anywhere else (the back button) closes it.
  useEffect(() => {
    const tour = getTour();
    if (tour.phase && route !== tourRoute(tour)) dismissTour();
  }, [route]);

  if (!phase) return null;
  return (
    <Suspense fallback={null}>
      <Tutorial route={route} />
    </Suspense>
  );
}
