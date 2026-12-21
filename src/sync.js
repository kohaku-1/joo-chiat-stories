// Optional cloud save. Progress lives in this browser by default; a visitor can
// choose to save it under a username and load it on another device.
// The backend is whatever src/cloud/index.js exports (Firebase, once configured).
import { cloud } from './cloud/index.js';

const KEYS = { stamps: 'jcs-stamps', badges: 'jcs-badges', interested: 'jcs-interested', vouchers: 'jcs-vouchers', calendar: 'jcs-calendar' };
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
    calendar: read(KEYS.calendar, {}),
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
    calendar: earliest(a.calendar, b.calendar),
  };
}

function applyLocal(data) {
  write(KEYS.stamps, data.stamps || {});
  write(KEYS.badges, data.badges || {});
  write(KEYS.interested, data.interested || {});
  write(KEYS.vouchers, data.vouchers || {});
  write(KEYS.calendar, data.calendar || {});
  window.dispatchEvent(new Event('jcs-sync'));
}

const pushRemote = (username, data) => cloud.save(username, { ...data, savedAt: Date.now() });

export const loadRemote = (username) => (cloud ? cloud.load(username) : Promise.resolve(null));

// Each device adds its progress to the shared total once.
// COUNTED_KEY prevents duplicates and retries failed updates.
// Totals can decrease when someone removes their interest.
const COUNTED_KEY = 'jcs-counted';
let counted = read(COUNTED_KEY, {});

function contributions({ stamps, badges, interested, vouchers, calendar = {} }) {
  const names = ['visitors'];
  for (const id in stamps) names.push(`stamp.${id}`);
  for (const id in badges) names.push(`checkin.${id}`);
  for (const id in interested) if (interested[id]) names.push(`interest.${id}`);
  for (const id in calendar) names.push(`added.${id}`);
  for (const [id, v] of Object.entries(vouchers)) {
    names.push(`voucher-claimed.${id}`);
    if (v.usedAt) names.push(`voucher-used.${id}`);
  }
  return names;
}

function setCounted(name, on) {
  counted = { ...counted };
  if (on) counted[name] = true;
  else delete counted[name];
  write(COUNTED_KEY, counted);
}

// Loaded username progress was already counted on its original device.
const adopt = (remote) => remote && contributions(merge(remote, {})).forEach((n) => setCounted(n, true));

let counting = false;
let again = false;
export async function countUp() {
  if (!cloud) return;
  if (counting) {
    again = true;
    return;
  }
  counting = true;
  do {
    again = false;
    counted = read(COUNTED_KEY, counted);
    const want = new Set(contributions(localSnapshot()));
    const changes = [
      ...[...want].filter((n) => !counted[n]).map((n) => [n, 1]),
      ...Object.keys(counted).filter((n) => n.startsWith('interest.') && !want.has(n)).map((n) => [n, -1]),
    ];
    for (const [name, by] of changes) {
      try {
        await cloud.bump(name, by);
        setCounted(name, by > 0);
      } catch {
        /* offline or refused: retried on the next change */
      }
    }
  } while (again);
  counting = false;
}

// Sync shared totals and save changes to Firebase when a username is set.
export async function loadCounters() {
  if (!cloud) return null;
  const totals = await cloud.counters();
  return { totals, mine: read(COUNTED_KEY, counted) };
}

// Save this device's progress under a (new or own) username.
export async function saveAs(username) {
  const remote = await loadRemote(username);
  adopt(remote);
  const data = merge(remote, localSnapshot());
  await pushRemote(username, data);
  write(USER_KEY, username);
  applyLocal(data);
  return data;
}

// Bring a username's saved progress onto this device (merged with what's here).
export async function loadInto(username) {
  const remote = await loadRemote(username);
  if (!remote) return null;
  adopt(remote);
  const data = merge(remote, localSnapshot());
  write(USER_KEY, username);
  applyLocal(data);
  await pushRemote(username, data);
  return data;
}

// After any local change, update the shared totals and push the save up if the
// visitor chose a username.
let timer = 0;
export function syncSoon() {
  countUp();
  const user = getUsername();
  if (!user || !cloudEnabled()) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    pushRemote(user, localSnapshot()).catch(() => {});
  }, 600);
}
