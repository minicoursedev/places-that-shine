import assert from 'node:assert/strict';
import test from 'node:test';
import { readStores } from '../src/lib/oshen-store-data.ts';

test('independent event catalogues keep unlocated stores without inventing addresses or links', () => {
  const data = { stores: [{
    id: 'example-shop', name: '範例店家', sourceAddress: { text: '舊址' },
    sourceEpisodes: ['https://www.youtube.com/watch?v=xLoxhfS_HZs', 'https://bad.example/watch?v=xLoxhfS_HZs', 'javascript:alert(1)'],
  }] };
  assert.equal(readStores(data, 'https://example.org').length, 0);
  const [store] = readStores(data, 'https://example.org', { independent: true });
  assert.equal(store.name, '範例店家');
  assert.equal(store.address, '');
  assert.equal(store.category, '');
  assert.equal(store.latlng, undefined);
  assert.equal(store.sourceAddress, '舊址');
  assert.deepEqual(store.sourceEpisodes.map(url => url.href), ['https://www.youtube.com/watch?v=xLoxhfS_HZs']);
});
