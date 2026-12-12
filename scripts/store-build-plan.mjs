import { readFileSync, readdirSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { eventMembers, independentFeed } from '../src/lib/store-event-rules.mjs';
import { readStores } from '../src/lib/oshen-store-data.ts';
import { buildStoreVisitFeed } from '../src/lib/store-visit-feed.mjs';
import { STORE_ID, storeCategoryPath, storeCity, storePath } from '../src/lib/oshen-store-links.mjs';

function readEvents() {
  const directory = new URL('../public/data/store-events/', import.meta.url);
  return readdirSync(directory)
    .filter(name => name.endsWith('.json'))
    .map(name => JSON.parse(readFileSync(new URL(name, directory), 'utf8')));
}

function outputInputs(data, events, site, feeds) {
  const stores = readStores(data, site);
  const byCategory = Map.groupBy(stores, store => store.category);
  const categories = [...byCategory.keys()].sort(new Intl.Collator('zh-Hant-TW').compare);
  const routes = new Map();
  const directoryRow = store => [store.id, store.name, storeCity(store.address, store)];
  routes.set('/stores/', { data: [categories, stores.map(directoryRow)] });
  routes.set('/data/store-visits.json', { data: buildStoreVisitFeed(stores) });

  for (const [category, members] of byCategory) {
    // A category is a single dynamic Astro path segment. Leave ambiguous paths to a full build.
    if (/[/\\?#%\u0000-\u001f]/u.test(category) || category === '.' || category === '..') {
      throw new Error(`Cannot incrementally map category: ${category}`);
    }
    routes.set(storeCategoryPath(category), {
      data: [categories, members.map(store => [store.id, store.name, store.address])],
    });
  }

  for (const store of stores) {
    const path = storePath(store.id);
    if (routes.has(path) || store.id === 'report') throw new Error(`Duplicate store route: ${path}`);
    // The profile checks whether each file exists. The share card tries its logo and then its photos.
    const sharePhotos = [store.logo, ...store.photos].filter(Boolean).map(photo => 'public' + photo.url.pathname);
    const visitPhotos = store.visitRecords.filter(record => record.photo).map(record => 'public' + record.photo.url.pathname);
    routes.set(path, { data: store, media: [...sharePhotos, ...visitPhotos] });
    routes.set(path + 'og.webp', {
      data: [store.name, store.category, storeCity(store.address, store), sharePhotos],
      media: sharePhotos,
    });
  }

  for (const event of events) {
    if (!STORE_ID.test(event.id)) throw new Error(`Cannot incrementally map event: ${event.id}`);
    const members = eventMembers(event, stores, feeds.get(event.storeFeed));
    const path = `/stores/events/${event.id}/`;
    routes.set(path, { data: [categories, members.map(store => [...directoryRow(store), Boolean(store.latlng)])] });
    routes.set(path + 'og.png', { data: members.length });
  }
  return routes;
}

export function planStoreBuild(previousData, currentData, {
  changedMediaPaths = [], events = readEvents(), site = 'https://minicourse.dev',
} = {}) {
  // Feed file changes already force a full build. Reuse the same feed for both snapshots.
  const feeds = new Map();
  for (const event of events) {
    const path = independentFeed(event);
    if (!path || feeds.has(path)) continue;
    const raw = JSON.parse(readFileSync(new URL('../public' + path, import.meta.url), 'utf8'));
    feeds.set(path, readStores(raw, site, { independent: true }));
  }
  const before = outputInputs(previousData, events, site, feeds);
  const after = outputInputs(currentData, events, site, feeds);
  const media = new Set(changedMediaPaths);
  // The sitemap also depends on the current time because an event may have started or ended.
  const paths = ['/sitemap.xml'];
  for (const [path, input] of after) {
    if (!isDeepStrictEqual(before.get(path)?.data, input.data) || input.media?.some(file => media.has(file))) {
      paths.push(path);
    }
  }
  return { paths: paths.sort(), remove: [...before.keys()].filter(path => !after.has(path)).sort() };
}
