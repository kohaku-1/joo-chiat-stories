// The season as a calendar feed: built-in events with Firestore `events` changes on top.
import { EVENTS, SEASONS, CURRENT_SEASON } from '../src/content.js';
import { mergeEvents } from '../src/calendar/merge.js';
import { buildIcs } from '../src/calendar/ics.js';

function value(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('mapValue' in v) return fields(v.mapValue.fields);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(value);
  return null;
}
const fields = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, value(v)]));

async function remoteEvents() {
  const { VITE_FIREBASE_PROJECT_ID: project, VITE_FIREBASE_API_KEY: key } = process.env;
  if (!project || !key) return [];
  const url = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/events?pageSize=300&key=${key}`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const { documents = [] } = await res.json();
  return documents.map((d) => ({ id: d.name.split('/').pop(), ...fields(d.fields) }));
}

export default async function handler(req, res) {
  const docs = await remoteEvents().catch(() => []);
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || (req.socket?.encrypted ? 'https' : 'http');
  const ics = buildIcs(mergeEvents(EVENTS, docs), {
    link: (id) => `${proto}://${host}/#/event/${id}`,
    name: `Joo Chiat Stories · ${SEASONS[CURRENT_SEASON].name}`,
  });
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'inline; filename="joo-chiat-stories.ics"');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=900');
  res.end(ics);
}
