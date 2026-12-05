import assert from 'node:assert/strict';
import test from 'node:test';
import { storeLocateId, storeLocatePath, storeMapId, storeMapPath } from '../src/lib/oshen-store-links.mjs';

test('locating a store and opening its details are distinct map links', () => {
  const id = 'south-island-dream';
  const hash = path => new URL(path, 'https://minicourse.dev').hash;
  const locate = hash(storeLocatePath(id));
  const details = hash(storeMapPath(id));
  assert.equal(storeLocateId(locate), id);
  assert.equal(storeMapId(locate), null);
  assert.equal(storeMapId(details), id);
  assert.equal(storeLocateId(details), null);
  for (const value of ['', '#locate/', '#locate/a/b']) assert.equal(storeLocateId(value), null);
});
