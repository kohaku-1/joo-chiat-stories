import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

// Hash routing keeps the app a plain static site (no server rewrites needed).
const parse = () => (window.location.hash.replace(/^#/, '').split('?')[0] || '/');

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const onChange = () => {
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

export const appUrl = (path = '') =>
  `${window.location.origin}${window.location.pathname}${path ? `#${path}` : ''}`;
