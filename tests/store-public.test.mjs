import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../data/stores.json' with {type:'json'};
import { readStores } from '../src/lib/oshen-store-data.ts';
import { indexEntry, detailEntry } from '../src/lib/store-public.mjs';

test('map index omits private and detail fields, HTML restores rendered data', () => {
  const site = 'https://minicourse.dev';
  const stores = readStores(data, site);
  for (const s of stores) {
    const index = indexEntry(s);
    for (const key of ['verificationNote','sources','visitNote','visitRecords','contact','social']) {
      assert(!(key in index));
    }
    const raw = JSON.parse(JSON.stringify({ ...index, ...detailEntry(s) }));
    const [restored] = readStores({ stores: [raw] }, site);
    for (const key of ['id','name','latlng','logo','photos','visitNote','openingHours','socialLinks','contactLinks','visitRecords','hasVisits','businessStatusNote']) {
      assert.deepEqual(restored[key], s[key], s.id + ' ' + key);
    }
  }
});
