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

test('IP addresses and names that only resolve inside a network are never shown', () => {
  assert.equal(publicApiUrl('https://192.168.1.10:4000'), null);
  assert.equal(publicApiUrl('https://10.0.0.5'), null);
  assert.equal(publicApiUrl('https://0x7f000001'), null);
  assert.equal(publicApiUrl('https://203.0.113.7'), null);
  assert.equal(publicApiUrl('https://[2001:db8::1]:4000'), null);
  assert.equal(publicApiUrl('https://indexer:4000'), null);
  assert.equal(publicApiUrl('https://api.corp.internal'), null);
  assert.equal(publicApiUrl('https://archive.local'), null);
  assert.equal(publicApiUrl('https://router.home.arpa'), null);
  assert.equal(publicApiUrl('https://archive.local.'), null);
  assert.equal(publicApiUrl('https://localhost.:4000'), null);
  assert.equal(publicApiUrl('https://127.0.0.1.'), null);
});

test('credentials, queries and fragments are never published', () => {
  assert.equal(publicApiUrl('https://user:secret@api.example.org'), null);
  assert.equal(publicApiUrl('https://token@api.example.org'), null);
  assert.equal(publicApiUrl('https://api.example.org/?key=secret'), 'https://api.example.org');
  assert.equal(publicApiUrl('https://api.example.org/v1#section'), 'https://api.example.org/v1');
});

test('plain http and unparsable values are not shown', () => {
  assert.equal(publicApiUrl('http://api.example.org'), null);
  assert.equal(publicApiUrl('not a url'), null);
});
