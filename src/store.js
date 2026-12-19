import { useEffect, useRef, useState } from 'react';
import { loadCounters, syncSoon } from './sync';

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
const SYNCED = new Set(['jcs-stamps', 'jcs-badges', 'jcs-interested', 'jcs-vouchers', 'jcs-calendar']);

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

// The code is plainly a demo: it comes from the claim time, so nobody mistakes it for a real one.
export const demoCode = (at) => `DEMO-${at.toString(36).slice(-4).toUpperCase()}`;

// Claimed reward vouchers: { [rewardId]: { claimedAt, code, usedAt? } }.
export function useVouchers() {
  const [vouchers, setVouchers] = useLocalState('jcs-vouchers', {});
  return {
    vouchers,
    claim: (id) => {
      const at = Date.now();
      setVouchers((v) => (v[id] ? v : { ...v, [id]: { claimedAt: at, code: demoCode(at) } }));
    },
    markUsed: (id) => {
      const at = Date.now();
      setVouchers((v) => (v[id] && !v[id].usedAt ? { ...v, [id]: { ...v[id], usedAt: at } } : v));
    },
    reset: () => setVouchers({}),
  };
}

// Shared totals: undefined while loading, null offline
let shared;
export function useCounters(fresh = false) {
  const [stats, setStats] = useState();
  useEffect(() => {
    if (fresh || !shared) {
      shared = loadCounters().catch(() => {
        shared = null;
        return null;
      });
    }
    let live = true;
    shared.then((s) => live && setStats(s));
    return () => {
      live = false;
    };
  }, [fresh]);
  return stats;
}

// Updates this device's total immediately when tapped
export const liveTotal = (stats, name, mine) =>
  Math.max(0, (stats.totals[name] ?? 0) - (stats.mine[name] ? 1 : 0) + (mine ? 1 : 0));

// A reward unlocks once every stamp and badge it asks for is collected.
// Each requirement comes back with `at`, the time it was collected (0 if not yet).
export function rewardProgress(reward, stamps, badges) {
  const reqs = reward.requires.map((q) => ({ ...q, at: (q.kind === 'stamp' ? stamps : badges)[q.id] || 0 }));
  return { reqs, unlocked: reqs.every((q) => q.at) };
}
