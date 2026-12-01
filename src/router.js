import { useEffect, useState } from 'react';

// Hash routing keeps the app a plain static site (no server rewrites needed).
const parse = () => (window.location.hash.replace(/^#/, '').split('?')[0] || '/');

export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const onChange = () => {
      setRoute(parse());
      window.scrollTo(0, 0);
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
