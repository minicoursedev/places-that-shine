import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { eventMembers, eventOptions, independentFeed, mergeCatalogue } from '../src/lib/store-event-rules.mjs';
import { readStores } from '../src/lib/oshen-store-data.ts';
import { planStoreBuild } from '../scripts/store-build-plan.mjs';

const site = 'https://minicourse.dev';
const read = path => JSON.parse(readFileSync(new URL((path.startsWith('store-events/') ? '../public/data/' : '../data/') + path, import.meta.url), 'utf8'));
const main = read('stores.json');
const video = read('store-events/xian-zai-tainan.json');

test('event capabilities follow presentation settings independently of ID or series', () => {
  assert.deepEqual(eventOptions(), { searchOnly: false, autoLocate: true, video: false, walk: false, connect: false });
  assert.deepEqual(eventOptions({ type: 'route', detailMode: 'video' }),
    { searchOnly: false, autoLocate: false, video: true, walk: false, connect: true });
  assert.deepEqual(eventOptions({ type: 'map', detailMode: 'standard' }),
    { searchOnly: true, autoLocate: true, video: false, walk: false, connect: false });
  assert.equal(eventOptions({ type: 'collection', detailMode: 'itinerary' }).walk, true);
});

test('event files use supported modes and resolvable feeds', () => {
  const dir = new URL('../public/data/store-events/', import.meta.url);
  for (const file of readdirSync(dir).filter(name => name.endsWith('.json'))) {
    const event = read('store-events/' + file);
    assert.equal(file, event.id + '.json');
    assert.ok(['route', 'map', 'collection'].includes(event.type), file);
    assert.ok(['standard', 'video', 'itinerary'].includes(event.detailMode), file);
    const feed = independentFeed(event);
    if (feed) assert.ok(read(feed.slice('/data/'.length)).stores.length);
    if (event.detailMode === 'itinerary') assert.ok(event.itinerary.length);
  }
});

test('independent records take priority and only requested shared stores join the feed', () => {
  const event = { ...video, sharedStoreIds: ['a', 'b'], groups: [{ storeIds: ['a', 'b', 'c'] }] };
  const stores = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const local = [{ id: 'a', independent: true }, { id: 'd' }];
  assert.deepEqual(mergeCatalogue(event, stores, local), [...local, stores[1]]);
  assert.deepEqual(eventMembers(event, stores, local), [local[0], stores[1]]);
  assert.throws(() => eventMembers(event, stores), /找不到/);
  assert.throws(() => independentFeed({ storeFeed: '/data/../other-stores.json' }), /路徑/);
});

test('Tainan event includes video stores and shared profiles in the same count', () => {
  const local = readStores(read('xian-zai-tainan-stores.json'), site, { independent: true });
  const members = eventMembers(video, readStores(main, site), local);
  assert.deepEqual(new Set(members.map(shop => shop.id)), new Set(video.groups.flatMap(group => group.storeIds)));
  assert.ok(members.some(shop => shop.independent && shop.sourceEpisodes.length));
  assert.ok(members.some(shop => !shop.independent));
});

test('incremental planning updates the mapped count when a shared location changes', () => {
  const id = video.sharedStoreIds[0];
  const shop = { id, name: '測試', address: '臺南市東區', category: '書店' };
  const plan = planStoreBuild({ stores: [shop] }, { stores: [{ ...shop, latlng: { lat: 23, lng: 120 } }] }, { events: [video] });
  assert.ok(plan.paths.includes('/stores/events/' + video.id + '/'));
});
