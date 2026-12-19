// node src/calendar/calendar.check.mjs : calendar exports and Firestore event merging.
import assert from 'node:assert/strict';
import { EVENTS } from '../content.js';
import { setLang } from '../i18n/core.js';
import { buildIcs, eventTimes, googleSubscribeUrl, googleUrl } from './ics.js';
import { mergeEvents } from './merge.js';
import handler from '../../api/calendar.js';

const trail = EVENTS.find((e) => e.id === 'food-trail');

const { start, end } = eventTimes(trail);
assert.equal(start.toISOString(), '2026-12-26T07:00:00.000Z');
assert.equal(end.toISOString(), '2026-12-26T10:00:00.000Z');

const g = new URL(googleUrl(trail, 'https://x.test/#/event/food-trail'));
assert.equal(g.searchParams.get('dates'), '20261226T070000Z/20261226T100000Z');
assert.equal(g.searchParams.get('text'), trail.title);
assert.ok(g.searchParams.get('details').endsWith('https://x.test/#/event/food-trail'));
assert.ok(googleSubscribeUrl('https://x.test/api/calendar').endsWith(encodeURIComponent('webcal://x.test/api/calendar')));

const ics = buildIcs([{ ...trail, title: 'Kueh, kopi; and “more”', blurb: 'x'.repeat(200) }], { now: new Date(0) });
const lines = ics.split('\r\n');
assert.equal(lines[0], 'BEGIN:VCALENDAR');
assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
assert.ok(lines.every((l) => new TextEncoder().encode(l).length <= 75), 'lines fold at 75 bytes');
assert.ok(ics.includes('SUMMARY:Kueh\\, kopi\\; and “more”'));
assert.ok(ics.includes('DTSTART:20261226T070000Z'));

const merged = mergeEvents(EVENTS, [
  { id: 'food-trail', date: '2027-01-02', title: { en: 'Food Trail (moved)', zh: '美食路线（改期）' } },
  { id: 'new-walk', date: '2027-02-27', time: '09:00 – 10:00', kindId: 'walk', title: 'Dawn Walk', place: 'Joo Chiat Road' },
  { id: 'broken', title: 'No date' },
  { id: 'tok-panjang', cancelled: true },
]);
const moved = merged.find((e) => e.id === 'food-trail');
assert.equal(moved.date, '2027-01-02');
assert.equal(moved.time, trail.time, 'fields the document leaves out stay as built in');
assert.equal(moved.title, 'Food Trail (moved)');
assert.equal(moved.place, trail.place);
setLang('zh');
assert.equal(moved.title, '美食路线（改期）');
setLang('en');
const added = merged.find((e) => e.id === 'new-walk');
assert.equal(added.kind, 'Walk');
assert.deepEqual(added.doList, []);
assert.equal(merged.find((e) => e.id === 'broken'), undefined);
assert.equal(merged.find((e) => e.id === 'tok-panjang').cancelled, true);
assert.equal(trail.date, '2026-12-26', 'the built-in event is not changed');
assert.deepEqual(merged.map((e) => e.date), [...merged.map((e) => e.date)].sort());

const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = body; } };
delete process.env.VITE_FIREBASE_API_KEY;
await handler({ headers: { host: 'x.test', 'x-forwarded-proto': 'https' } }, res);
assert.equal(res.statusCode, 200);
assert.match(res.headers['Content-Type'], /^text\/calendar/);
assert.equal(res.body.match(/BEGIN:VEVENT/g).length, EVENTS.length);
assert.ok(res.body.includes('URL:https://x.test/#/event/kueh-chang'));

console.log(`calendar ok: ${EVENTS.length} events in the feed, ics folds and escapes, Firestore merge`);
