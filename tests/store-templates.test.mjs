import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readStores } from '../src/lib/oshen-store-data.ts';
import { eventOptions, independentFeed } from '../src/lib/store-event-rules.mjs';
import { normalize, searchStores } from '../src/features/store-search.js';

const template = key => JSON.parse(readFileSync(new URL('../docs/templates/' + key + '.json', import.meta.url)));
const site = 'https://minicourse.dev';
test('copyable templates parse as a draft, a published profile and a video catalogue', () => {
  const store = template('store');
  assert.equal(readStores({ stores:[store] }, site).length, 0);
  const [shop] = readStores({ stores:[{ ...store, draft:false, visitRecords:[template('visit')] }] }, site);
  assert.ok(shop.visitRecords[0].recordedAt);
  const [video] = readStores(template('video-stores'), site, { independent:true });
  assert.equal(video.sourceEpisodes.length, 1);
  const map = template('map');
  assert.ok(independentFeed(map));
  assert.ok(map.groups[0].storeIds.includes(video.id));
  assert.ok(eventOptions(map).video);
  assert.ok(eventOptions(template('route')).connect);
  assert.equal(eventOptions(template('collection')).connect, false);
});

test('search keeps raw text and combines normalized tokens with group, city and category', () => {
  const address = '臺北市中正區１號';
  const shop = { id:'example', city:'臺北市', category:'書店', searchText:normalize(address) };
  const search = (city, allowed) => searchStores([shop], '台北 1號', city, '書店', { includes: () => allowed });
  assert.deepEqual(search('臺北市', true), [shop]);
  assert.deepEqual(search('臺中市', true), []);
  assert.deepEqual(search('', false), []);
});
