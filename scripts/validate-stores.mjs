import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readStores } from '../src/lib/oshen-store-data.ts';
import { STORE_ID } from '../src/lib/oshen-store-links.mjs';
import { eventMembers, independentFeed } from '../src/lib/store-event-rules.mjs';

const directory = 'public/data';
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const feeds = new Map();
for (const file of readdirSync(directory).filter(f => /(^|-)stores\.json$/.test(f))) {
  const raw = json(directory + '/' + file);
  const independent = file !== 'stores.json';
  const rows = readStores(raw, 'https://minicourse.dev', { independent });
  const ids = new Set();
  const active = new Map(rows.map(s => [s.id, s]));
  for (const item of raw.stores) {
    const id = item.id;
    const check = (value, field) => assert(value, file + ' / ' + id + ' / ' + field);
    check(typeof id === 'string' && STORE_ID.test(id) && !['report','events','categories'].includes(id) && !ids.has(id), 'id');
    ids.add(id);
    for (const key of ['disabled', 'draft']) check(item[key] === undefined || typeof item[key] === 'boolean', key);
    if (item.disabled || item.draft) continue;
    const row = active.get(id);
    check(row, 'name / category / address');
    check(!/[\\/?#%]/.test(row.category) && !['.', '..'].includes(row.category), 'category');
    check(!item.latlng || row.latlng, 'latlng');
    check(item.addressCountry === undefined || item.addressCountry === row.addressCountry, 'addressCountry');
    for (const key of ['addressRegion','addressLocality']) check(item[key] === undefined || row[key], key);
    check(!item.businessStatus || ['open','paused','closed','unverified'].includes(item.businessStatus), 'businessStatus');
    check(!item.openingHours || row.openingHours || ['unknown','unverified'].includes(item.openingHours.status), 'openingHours');
    check(!item.sourceEpisodes || row.sourceEpisodes.length === item.sourceEpisodes.length, 'sourceEpisodes');
    check(!item.visitRecords || row.visitRecords.length === item.visitRecords.length, 'visitRecords');
    check(!item.productImages || row.photos.length === item.productImages.length, 'productImages');
    check(item.shopPhoto?.status !== 'verified' || row.logo, 'shopPhoto');
    const photos = [row.logo, ...row.photos];
    row.visitRecords.forEach((record, i) => {
      const rawRecord = item.visitRecords[i];
      check(record.recordedAt, 'recordedAt');
      check(!rawRecord.url || (record.url && !record.url.pathname.includes('/share/')), 'visit URL');
      check(!rawRecord.photo || record.photo, 'photo');
      check(!rawRecord.photos || record.photos.length === rawRecord.photos.length, 'photos');
      photos.push(record.photo, ...record.photos);
    });
    for (const photo of photos.filter(Boolean)) check(existsSync('public' + photo.url.pathname), photo.url.pathname);
  }
  feeds.set('/data/' + file, rows);
  console.log(file, rows.length, 'published /', ids.size, 'total');
}
const main = feeds.get('/data/stores.json');
for (const file of readdirSync('public/data/store-events').filter(f => f.endsWith('.json'))) {
  const e = json('public/data/store-events/' + file);
  assert(STORE_ID.test(e.id) && file === e.id + '.json' && e.name && e.groups.length, file);
  assert(['route','map','collection'].includes(e.type) && ['standard','video','itinerary'].includes(e.detailMode), file);
  const members = new Set(eventMembers(e, main, feeds.get(independentFeed(e))).map(s => s.id));
  const refs = [...e.groups.flatMap(g => g.storeIds), ...(e.sharedStoreIds ?? []), ...(e.plainTitleStoreIds ?? [])];
  for (const key of ['itinerary','standaloneMarkers','portraitMarkers','introduction']) {
    if (Array.isArray(e[key])) refs.push(...e[key].map(x => x.storeId).filter(Boolean));
  }
  for (const id of refs) assert(members.has(id), file + ' missing ' + id);
  for (const key of ['startsAt','endsAt']) if (e[key]) assert(Number.isFinite(Date.parse(e[key])), file);
  if (e.startsAt && e.endsAt) assert(Date.parse(e.startsAt) < Date.parse(e.endsAt), file);
}
if (process.argv[2] === '--compare') {
  // Check the original data in both directions, allowing only the reviewed additions.
  for (const key of feeds.keys()) {
    const old = JSON.parse(execFileSync('git', ['show', process.argv[3] + ':public' + key], { maxBuffer: 1e7 }));
    const current = json(directory + '/' + key.split('/').pop());
    current.stores.forEach((s, i) => {
      for (const field of ['draft','addressRegion','addressLocality']) {
        if (!(field in old.stores[i])) delete s[field];
      }
    });
    assert.deepEqual(current, old);
  }
  console.log('Original catalogue fields preserved');
}
