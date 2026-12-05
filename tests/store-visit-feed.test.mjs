import assert from 'node:assert/strict';
import test from 'node:test';
import { buildStoreVisitFeed, latestVisitPerStore } from '../src/lib/store-visit-feed.mjs';

const record = day => ({ recordedAt: `2026-12-${day}T00:00:00.000Z`, excerpt: day });
const shop = (id, ...records) => ({ id, name: '同名店家', visitRecords: records });

test('the map takes five distinct stores by ID and keeps the exact newest record link', () => {
  const { visits } = buildStoreVisitFeed([
    shop('a', record('02'), record('11'), record('09')),
    shop('b', record('10')), shop('c', record('08')), shop('d', record('07')),
    shop('e', record('06')), shop('f', record('05')),
  ]);
  const unique = latestVisitPerStore(visits);
  assert.deepEqual(unique.slice(0, 5).map(v => [v.storeId, v.recordIndex]),
    [['a', 2], ['b', 1], ['c', 1], ['d', 1], ['e', 1]]);
  assert.equal(unique.length, 6); // Distance sorting can still select any of the six stores.
  assert.equal(visits.length, 8); // The complete feed still has the older visits.
});

test('a shorter list does not repeat stores or include undated records', () => {
  const { visits } = buildStoreVisitFeed([
    shop('a', {}, record('01'), record('03')), shop('b', {}), shop('c', record('02')),
  ]);
  assert.deepEqual(latestVisitPerStore(visits).map(v => [v.storeId, v.recordIndex]), [['a', 3], ['c', 1]]);
});
