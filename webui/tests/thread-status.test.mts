import assert from 'node:assert/strict';
import { test } from 'node:test';
import { threadStatus } from '../lib/thread-status.ts';

test('a thread still on its board is live, whatever the board said earlier', () => {
  assert.equal(threadStatus({ archived: 0, upstream_archived: 0 }), 'live');
  assert.equal(threadStatus({ archived: 0, upstream_archived: 1 }), 'live');
  assert.equal(threadStatus({ archived: 0 }), 'live');
});

test('a thread the board archived before it left stays archived', () => {
  assert.equal(threadStatus({ archived: 1, upstream_archived: 1 }), 'archived');
});

test('a thread that left its board without being archived is deleted', () => {
  assert.equal(threadStatus({ archived: 1, upstream_archived: 0 }), 'deleted');
});

test('an engine that omits upstream_archived keeps the archived label', () => {
  assert.equal(threadStatus({ archived: 1 }), 'archived');
});
