import { useEffect, useRef, useState } from 'react';
import { syncSoon } from './sync';

// localStorage can be missing or blocked (private mode), so every access is guarded.
const read = (key, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};

const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
};

// Progress that follows a saved username to other devices.
const SYNCED = new Set(['jcs-stamps', 'jcs-badges', 'jcs-interested']);

export function useLocalState(key, initial) {
  const [value, setValue] = useState(() => read(key, initial));
  const first = useRef(true);
  useEffect(() => {
    write(key, value);
    if (first.current) {
      first.current = false;
      return;
    }
    if (SYNCED.has(key)) syncSoon();
  }, [key, value]);
  // Reload when a username's progress is pulled in from the cloud.
  useEffect(() => {
    const onSync = () => setValue(read(key, initial));
    window.addEventListener('jcs-sync', onSync);
    return () => window.removeEventListener('jcs-sync', onSync);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return [value, setValue];
}

export function usePassport() {
  const [stamps, setStamps] = useLocalState('jcs-stamps', {});
  return {
    stamps,
    has: (id) => Boolean(stamps[id]),
    collect: (id) => setStamps((s) => (s[id] ? s : { ...s, [id]: Date.now() })),
    reset: () => setStamps({}),
  };
}

export function useBadges() {
  const [badges, setBadges] = useLocalState('jcs-badges', {});
  return {
    badges,
    has: (id) => Boolean(badges[id]),
    award: (id) => setBadges((b) => (b[id] ? b : { ...b, [id]: Date.now() })),
    reset: () => setBadges({}),
  };
}
