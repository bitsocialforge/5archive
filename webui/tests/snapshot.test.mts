import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { formatBytes, parseSnapshotManifest, shellWord, snapshotBase } from '../lib/snapshot.ts';

const BASE = 'https://api.example.org/snapshots/latest';
const manifest = {
  format: 'bitsocial-indexer-snapshot',
  version: 1,
  created_at: 1_797_481_883,
  site_name: 'archive',
  files: {
    'communities.jsonl.gz': { records: 68, bytes: 2_238, sha256: 'a'.repeat(64) },
    'comments.jsonl.gz': { records: 10_826, bytes: 4_860_478, sha256: 'b'.repeat(64) },
  },
};

test('reads the engine manifest and resolves each file inside the snapshot directory', () => {
  assert.deepEqual(parseSnapshotManifest(manifest, BASE), {
    createdAt: 1_797_481_883,
    files: [
      { name: 'communities.jsonl.gz', url: `${BASE}/communities.jsonl.gz`, records: 68, bytes: 2_238 },
      { name: 'comments.jsonl.gz', url: `${BASE}/comments.jsonl.gz`, records: 10_826, bytes: 4_860_478 },
    ],
  });
  assert.equal(snapshotBase(`${BASE}/`), `${BASE}/`);
  assert.equal(snapshotBase(BASE), `${BASE}/`);
});

test('refuses other formats, versions and malformed files', () => {
  for (const value of [
    null,
    [],
    { ...manifest, format: 'other' },
    { ...manifest, version: 2 },
    { ...manifest, created_at: '2026-12-17' },
    { ...manifest, created_at: 8_640_000_000_001 },
    { ...manifest, created_at: Number.MAX_SAFE_INTEGER },
    { ...manifest, files: [] },
    { ...manifest, files: { 'comments.jsonl.gz': { records: -1, bytes: 1 } } },
    { ...manifest, files: { '../escape': { records: 1, bytes: 1 } } },
  ]) {
    assert.equal(parseSnapshotManifest(value, BASE), null);
  }
});

test('formats sizes in decimal units', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2_238), '2.2 kB');
  assert.equal(formatBytes(4_860_478), '4.9 MB');
  assert.equal(formatBytes(71_561_848), '72 MB');
});

test('a snapshot URL reaches the shell as one unchanged word', () => {
  const plain = 'https://api.example.org/snapshots/latest/';
  assert.equal(shellWord(plain), plain);
  for (const url of [
    plain,
    'https://api.example.org/snapshots/a&b/',
    "https://api.example.org/it's here/",
    'https://api.example.org/$HOME/`id`/?x=*;',
  ]) {
    const echoed = execFileSync('sh', ['-c', `printf %s ${shellWord(url)}`], { encoding: 'utf8' });
    assert.equal(echoed, url);
  }
});
