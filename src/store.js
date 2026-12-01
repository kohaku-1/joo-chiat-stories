import { useEffect, useState } from 'react';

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

export function useLocalState(key, initial) {
  const [value, setValue] = useState(() => read(key, initial));
  useEffect(() => write(key, value), [key, value]);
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
