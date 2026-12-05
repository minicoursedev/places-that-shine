import test from 'node:test';
import assert from 'node:assert/strict';
import { threadsPostPermalink } from '../src/lib/threads-post.mjs';

test('recognizes public Threads post permalinks and drops tracking parameters', () => {
  const expected = 'https://www.threads.com/t/DgZ4yw_ElF3';
  for (const url of [expected, new URL('https://threads.net/@lmanliang/post/DgZ4yw_ElF3/?xmt=abc'),
    'https://www.threads.net/t/DgZ4yw_ElF3#reply']) assert.equal(threadsPostPermalink(url), expected);
});

test('other sources, profile pages and unresolved share links keep their original presentation', () => {
  for (const url of [null, undefined, 'bad', 'https://www.threads.com/@lmanliang',
    'https://www.threads.com/share/something', 'https://threads.com.example/t/abc',
    'https://threads.com:9000/t/abc', 'http://threads.com/t/abc',
    'https://name@threads.com/t/abc', 'https://www.instagram.com/t/abc']) {
    assert.equal(threadsPostPermalink(url), null);
  }
});
