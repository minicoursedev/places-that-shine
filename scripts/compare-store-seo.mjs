import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const [before, after] = process.argv.slice(2);
assert(before && after && before !== after, 'Usage: node scripts/compare-store-seo.mjs BEFORE AFTER');

function snapshot(root) {
  const read = path => readFileSync(join(root, path), 'utf8');
  const files = readdirSync(join(root, 'stores'), { recursive: true })
    .filter(path => path.endsWith('.html')).sort();
  assert(files.includes('index.html'), 'Missing stores/index.html');
  const sitemap = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)]
    .map(match => match[1]).filter(url => new URL(url).pathname.startsWith('/stores/')).sort();
  assert(sitemap.length, 'Empty store sitemap');
  return { files, sitemap, read };
}

// Compare Astro's generated HTML, ignoring bundled asset names and scoped CSS IDs.
function metadata(html) {
  const head = html.split('</head>')[0];
  const tags = head.match(/<title>.*?<\/title>|<meta [^>]*>|<link rel="canonical"[^>]*>/gs) ?? [];
  for (const key of ['<title>', 'name="description"', 'rel="canonical"']) {
    assert.equal(tags.filter(tag => tag.includes(key)).length, 1, key);
  }
  const json = [...html.matchAll(/<script [^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
    .map(match => JSON.parse(match[1]));
  const headings = [...html.matchAll(/<h1\b[^>]*>(.*?)<\/h1>/gs)].map(match => match[1].replace(/<[^>]*>/g, ''));
  assert.equal(headings.length, 1);
  const links = [...html.matchAll(/<a\s[^>]*?\bhref="([^"]*)"/g)].map(match => match[1]).sort();
  return { tags: tags.sort(), headings, json, links };
}

const baseline = snapshot(before);
const candidate = snapshot(after);
assert.deepEqual(candidate.files, baseline.files, 'Store URLs changed');
assert.deepEqual(candidate.sitemap, baseline.sitemap, 'Store sitemap changed');
for (const file of baseline.files) {
  const path = join('stores', file);
  try {
    assert.deepEqual(metadata(candidate.read(path)), metadata(baseline.read(path)));
  } catch (error) {
    console.error(path);
    throw error;
  }
}
console.log('Matched %d HTML pages and %d sitemap entries', baseline.files.length, baseline.sitemap.length);
