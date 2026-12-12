import test from 'node:test';
import assert from 'node:assert/strict';
import { readStores } from '../src/lib/oshen-store-data.ts';
import { storeCity } from '../src/lib/oshen-store-links.mjs';

const base = { id:'example', name:'店', category:'書店', addressCountry:'JP', address:'日本東京都港区南青山４丁目５−８' };
const parse = fields => readStores({ stores: [{ ...base, ...fields }] }, 'https://minicourse.dev');
test('drafts and disabled entries are hidden, closures retain their page', () => {
  assert.equal(parse({draft:true}).length, 0);
  assert.equal(parse({disabled:true}).length, 0);
  assert.equal(parse({businessStatus:'closed'})[0].businessStatusNote, '永久歇業');
  assert.equal(parse({businessStatus:'paused'})[0].businessStatusNote, '暫停營業');
});
test('JP grouping uses verified fields without changing display text or guessing', () => {
  assert.equal(storeCity(base.address, base), '');
  const [s] = parse({addressRegion:'東京都',addressLocality:'港区'});
  assert.equal(storeCity(s.address,s),'東京都');
  assert.equal(s.address,base.address);
});
