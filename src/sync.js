// Optional cloud save. Progress lives in this browser by default; a visitor can
// choose to save it under a username and load it on another device.
// The backend is whatever src/cloud/index.js exports (Firebase, once configured).
import { cloud } from './cloud/index.js';

const KEYS = { stamps: 'jcs-stamps', badges: 'jcs-badges', interested: 'jcs-interested', vouchers: 'jcs-vouchers' };
const USER_KEY = 'jcs-username';

const read = (k, d) => {
  try {
    const v = localStorage.getItem(k);
    return v ? JSON.parse(v) : d;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage blocked */
  }
};

export const cloudEnabled = () => Boolean(cloud);
export const normaliseUsername = (s) => s.trim().toLowerCase().replace(/^@/, '');
export const validUsername = (s) => /^[a-z0-9_]{3,20}$/.test(s);

export const getUsername = () => read(USER_KEY, null);
export const forgetUsername = () => {
  try {
    localStorage.removeItem(USER_KEY);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event('jcs-sync'));
};

export function localSnapshot() {
  return {
    stamps: read(KEYS.stamps, {}),
    badges: read(KEYS.badges, {}),
    interested: read(KEYS.interested, {}),
    vouchers: read(KEYS.vouchers, {}),
  };
}

// Combine two saves: keep everything, and the earliest time for each stamp/badge.
// A voucher keeps its first claim (time and code) and stays used if either side used it.
export function merge(a, b) {
  a = a || {};
  b = b || {};
  const earliest = (x = {}, y = {}) => {
    const out = { ...x };
    for (const [k, v] of Object.entries(y)) out[k] = out[k] ? Math.min(out[k], v) : v;
    return out;
  };
  const vouchers = (x = {}, y = {}) => {
    const out = { ...x };
    for (const [k, v] of Object.entries(y)) {
      const o = out[k];
      if (!o) {
        out[k] = v;
        continue;
      }
      const first = v.claimedAt < o.claimedAt ? v : o;
      const usedAt = o.usedAt && v.usedAt ? Math.min(o.usedAt, v.usedAt) : o.usedAt || v.usedAt;
      out[k] = { claimedAt: first.claimedAt, code: first.code, ...(usedAt ? { usedAt } : {}) };
    }
    return out;
  };
  return {
    stamps: earliest(a.stamps, b.stamps),
    badges: earliest(a.badges, b.badges),
    interested: { ...(a.interested || {}), ...(b.interested || {}) },
    vouchers: vouchers(a.vouchers, b.vouchers),
  };
}

function applyLocal(data) {
  write(KEYS.stamps, data.stamps || {});
  write(KEYS.badges, data.badges || {});
  write(KEYS.interested, data.interested || {});
  write(KEYS.vouchers, data.vouchers || {});
  window.dispatchEvent(new Event('jcs-sync'));
}

const pushRemote = (username, data) => cloud.save(username, { ...data, savedAt: Date.now() });

export const loadRemote = (username) => (cloud ? cloud.load(username) : Promise.resolve(null));

// Save this device's progress under a (new or own) username.
export async function saveAs(username) {
  const data = merge(await loadRemote(username), localSnapshot());
  await pushRemote(username, data);
  write(USER_KEY, username);
  applyLocal(data);
  return data;
}

// Bring a username's saved progress onto this device (merged with what's here).
export async function loadInto(username) {
  const remote = await loadRemote(username);
  if (!remote) return null;
  const data = merge(remote, localSnapshot());
  write(USER_KEY, username);
  applyLocal(data);
  await pushRemote(username, data);
  return data;
}

// After any local change, push it up if the visitor chose a username.
let timer = 0;
export function syncSoon() {
  const user = getUsername();
  if (!user || !cloudEnabled()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    pushRemote(user, localSnapshot()).catch(() => {});
  }, 600);
}
