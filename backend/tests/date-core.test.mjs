import test from 'node:test';
import assert from 'node:assert/strict';
import { kzDateKey } from '../date-core.mjs';

test('uses the current Kazakhstan UTC+5 date and rolls over at local midnight', () => {
  assert.equal(kzDateKey(Date.parse('2026-12-07T18:59:00Z')), '2026-12-07');
  assert.equal(kzDateKey(Date.parse('2026-12-07T19:00:00Z')), '2026-12-08');
});

test('calendar rollover never creates an impossible February date', () => {
  assert.equal(kzDateKey(Date.parse('2026-02-28T18:59:00Z')), '2026-02-28');
  assert.equal(kzDateKey(Date.parse('2026-02-28T19:00:00Z')), '2026-03-01');
  assert.equal(kzDateKey(Date.parse('2028-02-28T19:00:00Z')), '2028-02-29');
});
