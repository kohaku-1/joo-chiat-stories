// node src/sync.check.mjs : checks how two saves combine (vouchers especially).
import assert from 'node:assert/strict';
import { merge } from './sync.js';

const phone = {
  stamps: { 'koon-seng': 200 },
  vouchers: { 'sago-gula-melaka': { claimedAt: 500, code: 'DEMO-LATE' } },
};
const laptop = {
  stamps: { 'koon-seng': 100 },
  badges: { 'kueh-chang': 300 },
  vouchers: { 'sago-gula-melaka': { claimedAt: 400, code: 'DEMO-FRST', usedAt: 900 } },
};

const m = merge(phone, laptop);
assert.equal(m.stamps['koon-seng'], 100);
assert.equal(m.badges['kueh-chang'], 300);
assert.deepEqual(m.vouchers['sago-gula-melaka'], { claimedAt: 400, code: 'DEMO-FRST', usedAt: 900 });
// Order doesn't matter.
assert.deepEqual(merge(laptop, phone).vouchers, m.vouchers);
// Used on one side only stays used; unused stays without usedAt.
assert.equal(merge({ vouchers: { r: { claimedAt: 1, code: 'A', usedAt: 5 } } }, { vouchers: { r: { claimedAt: 2, code: 'B' } } }).vouchers.r.usedAt, 5);
assert.equal('usedAt' in merge({ vouchers: { r: { claimedAt: 1, code: 'A' } } }, { vouchers: { r: { claimedAt: 2, code: 'B' } } }).vouchers.r, false);
// Calendar adds keep the earliest time from either device.
assert.deepEqual(merge({ calendar: { a: 5 } }, { calendar: { a: 3, b: 9 } }).calendar, { a: 3, b: 9 });
// Old saves without vouchers still merge.
assert.deepEqual(merge({ stamps: {} }, null).vouchers, {});

console.log('sync merge ok');
