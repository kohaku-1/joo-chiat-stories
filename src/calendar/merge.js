// Firestore `events/{id}` documents laid over the built-in EVENTS (see src/cloud/README.md).
import { t, getLang } from '../i18n/core.js';

const SCHEDULE = ['date', 'time', 'kindId', 'spot', 'capacity', 'badge', 'cancelled'];
const TEXT = ['title', 'place', 'host', 'blurb', 'offer', 'price'];
const pick = (v) => (v && typeof v === 'object' ? v[getLang()] ?? v.en ?? '' : v ?? '');

const descriptors = (o) =>
  Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(o)).map(([k, d]) => [k, { ...d, configurable: true }]));

function fromDoc(id, doc, base) {
  const e = Object.defineProperties({ id }, base ? descriptors(base) : {});
  for (const k of SCHEDULE) if (doc[k] !== undefined) e[k] = doc[k];
  const text = {};
  for (const k of TEXT) if (doc[k] !== undefined || !base) text[k] = { get: () => pick(doc[k]), enumerable: true, configurable: true };
  if (doc.doList !== undefined || !base) text.doList = { get: () => (doc.doList || []).map(pick), enumerable: true, configurable: true };
  if (!base) text.kind = { get: () => t(`kind.${e.kindId}`), enumerable: true, configurable: true };
  return Object.defineProperties(e, text);
}

const valid = (e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') && typeof e.time === 'string' && e.title;

export function mergeEvents(local, docs = []) {
  const byId = new Map(local.map((e) => [e.id, e]));
  for (const { id, ...doc } of docs) {
    const e = fromDoc(id, doc, byId.get(id));
    if (valid(e)) byId.set(id, e);
  }
  return [...byId.values()].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
