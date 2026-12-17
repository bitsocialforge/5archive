import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publicApiUrl } from '../lib/api.ts';

test('a public https API is shown without a trailing slash', () => {
  assert.equal(publicApiUrl('https://api.5archive.org'), 'https://api.5archive.org');
  assert.equal(publicApiUrl('https://api.example.org/'), 'https://api.example.org');
});

test('the loopback address a mirror fetches from is never shown', () => {
  assert.equal(publicApiUrl('http://127.0.0.1:4000'), null);
  assert.equal(publicApiUrl('http://localhost:4000'), null);
  assert.equal(publicApiUrl('https://localhost:4000'), null);
  assert.equal(publicApiUrl('https://127.0.0.1'), null);
  assert.equal(publicApiUrl('https://[::1]:4000'), null);
  assert.equal(publicApiUrl('https://api.5chan.localhost'), null);
});

test('plain http and unparsable values are not shown', () => {
  assert.equal(publicApiUrl('http://api.example.org'), null);
  assert.equal(publicApiUrl('not a url'), null);
});
