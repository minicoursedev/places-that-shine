import assert from 'node:assert/strict';
import test from 'node:test';
import { planStoreBuild } from '../scripts/store-build-plan.mjs';
import { storeCategoryPath } from '../src/lib/oshen-store-links.mjs';

const first = { id: 'one', name: '一', category: '書店', address: '臺南市東區1號' };
const second = { id: 'two', name: '二', category: '咖啡廳', address: '臺北市中山區2號' };
const third = { ...first, id: 'three', name: '三' };
const books = storeCategoryPath('書店');
const coffee = storeCategoryPath('咖啡廳');
const dayTrip = '/stores/events/day-trip/';
const events = [
  { id: 'day-trip', groups: [{ storeIds: ['one', 'three'] }] },
  { id: 'other', groups: [{ storeIds: ['two'] }] },
];

function plan(previous, current, changedMediaPaths = []) {
  return planStoreBuild({ stores: previous }, { stores: current }, { events, changedMediaPaths });
}

function check(result, paths, remove = []) {
  assert.deepEqual(result, { paths: ['/sitemap.xml', ...paths].sort(), remove: remove.sort() });
}

test('an hours edit rebuilds only the profile and the time-dependent sitemap', () => {
  const updated = { ...first, openingHours: { status: 'verified', text: '09:00–17:00' } };
  check(plan([first, second], [updated, second]), ['/stores/one/']);
});

test('a country change invalidates region-dependent pages and existing stores default to TW', () => {
  check(plan([first, second], [{ ...first, addressCountry: 'JP' }, second]), ['/stores/one/', '/stores/', dayTrip, '/stores/one/og.webp']);
  check(plan([first, second], [{ ...first, addressCountry: 'TW' }, second]), []);
});

test('a rename reaches directories, only the affected event, and its store share image', () => {
  check(plan([first, second], [{ ...first, name: '新書店名' }, second]), [
    '/stores/', '/stores/one/', '/stores/one/og.webp', books, dayTrip,
  ]);
});

test('moving between two existing categories refreshes both category lists', () => {
  check(plan([first, second, third], [{ ...first, category: second.category }, second, third]), [
    '/stores/one/', '/stores/one/og.webp', books, coffee,
  ]);
});

test('a disabled store removes its profile, card and last category, and updates event counts and navigation', () => {
  const after = [second, { ...first, disabled: true }];
  const updates = ['/stores/', coffee, dayTrip, dayTrip + 'og.png', '/stores/events/other/'];
  const missing = ['/stores/one/', '/stores/one/og.webp', books];
  check(plan([first, second], after), updates, missing);
  check(plan(after, [first, second]), [...updates, ...missing]);
});

test('deletion and changing an id remove obsolete routes', () => {
  const moved = { ...first, id: 'new-id' };
  check(plan([first, third], [moved, third]), [
    '/stores/', books, '/stores/new-id/', '/stores/new-id/og.webp', dayTrip, dayTrip + 'og.png',
  ], ['/stores/one/', '/stores/one/og.webp']);
  check(plan([first, third], [third]), ['/stores/', books, dayTrip, dayTrip + 'og.png'], [
    '/stores/one/', '/stores/one/og.webp',
  ]);
});

test('each referenced media file reaches all profiles and share cards that consume it', () => {
  const file = 'public/media/library/shared/logo.webp';
  const photo = { status: 'verified', url: './media/library/shared/logo.webp?v=1' };
  const records = [
    { ...first, shopPhoto: photo }, { ...second, productImages: [photo] },
    { ...third, visitRecords: [{ excerpt: '探店', photo }] },
  ];
  check(plan(records, records, [file]), [
    '/stores/one/', '/stores/one/og.webp', '/stores/two/', '/stores/two/og.webp', '/stores/three/',
  ]);
  check(plan(records, records, ['public/media/library/unrelated/logo.webp']), []);
});

test('a version query on the same logo updates the profile without redrawing the same underlying file', () => {
  const photo = { status: 'verified', url: './media/library/one/logo.webp' };
  check(plan([{ ...first, shopPhoto: photo }], [{ ...first, shopPhoto: { ...photo, url: photo.url + '?v=2' } }]), [
    '/stores/one/',
  ]);
});

test('reordering the source updates directory order, including same-name ties', () => {
  check(plan([first, third], [third, first]), ['/stores/', books, dayTrip]);
});

test('records that the public parser ignores add no pages, and ambiguous dynamic paths must fall back', () => {
  check(plan([first], [first, { ...second, address: '' }]), []);
  assert.throws(() => plan([first], [first, first]), /Duplicate store route/);
  assert.throws(() => plan([first], [{ ...first, category: '..' }]), /Cannot incrementally map category/);
});

test('independent and event edits invalidate HTML, the game, menus and generated feeds', async () => {
  const { planSiteUpdate } = await import('../scripts/store-build-plan.mjs');
  const data = { stores: [first] };
  const plan = planSiteUpdate(data, data, [
    { path: 'data/xian-zai-tainan-stores.json' },
    { path: 'public/data/store-events/day-trip.json' },
    { path: 'public/data/store-events/past.json', deleted: true },
  ], Date.now(), events);
  assert.deepEqual(plan.remove, ['/stores/events/past/', '/stores/events/past/og.png']);
  for (const path of [dayTrip, dayTrip + 'og.png', '/stores/', books, '/data/xian-zai-tainan-stores.json', '/stores/events/xian-zai-tainan/game/']) {
    assert.ok(plan.paths.includes(path), path);
  }
  assert.ok(!plan.paths.includes('/stores/one/'));
});
