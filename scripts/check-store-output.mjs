// Check the actual deployable files, including an incremental build after merging.
import assert from 'node:assert/strict';
import { readFileSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readStores } from '../src/lib/oshen-store-data.ts';
import { storePath, storeCategoryPath } from '../src/lib/oshen-store-links.mjs';
import { indexEntry, detailEntry } from '../src/lib/store-public.mjs';
import { readEvents } from './store-build-plan.mjs';

const site = 'https://minicourse.dev';
const root = process.argv[2] ?? 'build';
const read = path => readFileSync(join(root, path), 'utf8');
const sitemap = new Set([...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]));
const json = data => JSON.parse(JSON.stringify(data));
const main = JSON.parse(readFileSync('data/stores.json', 'utf8'));
const stores = readStores(main, site);
assert.deepEqual(JSON.parse(read('data/stores.json')), json({ copyright: main.copyright, stores: stores.map(indexEntry) }));
for (const file of readdirSync('data').filter(f => f.endsWith('-stores.json'))) {
  const independent = readStores(JSON.parse(readFileSync(join('data',file))), site, { independent: true });
  assert.deepEqual(JSON.parse(read('data/' + file)), json({ stores: independent.map(s => ({ ...indexEntry(s), ...detailEntry(s) })) }));
}

function check(path, published = true) {
  const html = read(decodeURIComponent(path) + 'index.html');
  const url = new URL(path, site).href;
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1, path);
  assert.equal((html.match(/rel="canonical"/g) ?? []).length, 1, path);
  assert(html.includes('rel="canonical" href="' + url + '"'), path);
  if (published) assert(sitemap.has(url), path);
  for (const key of ['name="description"', 'property="og:title"', 'name="twitter:card"']) assert(html.includes(key), path);
  const image = new URL(html.match(/property="og:image" content="([^"]+)"/)[1]);
  assert.equal(image.origin, site);
  assert(statSync(join(root,decodeURIComponent(image.pathname))).size > 0, path);
  return html;
}

check('/stores/');
for (const category of new Set(stores.map(s => s.category))) check(storeCategoryPath(category));
for (const s of stores) {
  const html = check(storePath(s.id));
  const card = JSON.parse(html.match(/<script [^>]*data-store-details[^>]*>(.*?)<\/script>/s)[1]);
  assert.deepEqual(card, json(detailEntry(s)), s.id);
  const graph = JSON.parse(html.match(/<script [^>]*application\/ld\+json[^>]*>(.*?)<\/script>/s)[1])['@graph'];
  const business = graph.find(node => node.address);
  assert.equal(business.name, s.name);
  assert.equal(business.address.addressCountry, s.addressCountry);
  for (const field of ['addressRegion','addressLocality']) {
    if (s[field]) assert.equal(business.address[field], s[field]);
  }
}
for (const event of readEvents()) check('/stores/events/' + event.id + '/', !event.startsAt || Date.parse(event.startsAt) <= Date.now());

// Reject a byte-for-byte source copy even if it was accidentally renamed.
const sources = readdirSync('data').filter(f => f.endsWith('stores.json'))
  .map(f => readFileSync(join('data', f)));
for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const path = join(file.parentPath, file.name);
  const size = statSync(path).size;
  for (const source of sources) {
    if (size === source.length) assert(!source.equals(readFileSync(path)), 'Raw catalogue copied to ' + path);
  }
}
console.log('Validated public feeds, SEO, OG image files and %d profiles', stores.length);
