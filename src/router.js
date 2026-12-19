import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

// Hash routing keeps the app a plain static site (no server rewrites needed).
const parse = () => (window.location.hash.replace(/^#/, '').split('?')[0] || '/');

const stamp = (i) => window.history.replaceState({ ...window.history.state, jcsIndex: i }, '');
let index = window.history.state?.jcsIndex ?? 0;
stamp(index);

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const onChange = () => {
      const known = window.history.state?.jcsIndex;
      index = known ?? index + 1;
      if (known == null) stamp(index);
      const next = parse();
      const swap = () => {
        flushSync(() => setRoute(next));
        window.scrollTo(0, 0);
      };
      // Cross-fade between screens where the browser supports View Transitions.
      if (document.startViewTransition && !reducedMotion()) {
        const vt = document.startViewTransition(swap);
        // A newer navigation can cancel this one; that's expected, not an error.
        vt.ready.catch(() => {});
        vt.finished.catch(() => {});
      } else swap();
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export const navigate = (path) => {
  window.location.hash = path;
};

export const goBack = (fallback = '/') => {
  if (index > 0) window.history.back();
  else navigate(fallback);
};

export const appUrl = (path = '') =>
  `${window.location.origin}${window.location.pathname}${path ? `#${path}` : ''}`;
