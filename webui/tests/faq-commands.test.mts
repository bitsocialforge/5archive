import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

// The FAQ's setup steps are copied by people building a mirror, so they must
// match this repo's own files. Port 4000 copied into an FAQ whose compose file
// binds 4002 was a real mistake.
const root = new URL('../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const faq = read('webui/app/faq/page.tsx');

test("the FAQ's setup commands use the API port docker-compose.yml binds", () => {
  const port = read('docker-compose.yml').match(/^\s+PORT:\s*"?(\d+)"?\s*$/m)?.[1];
  assert.ok(port, 'docker-compose.yml sets PORT');
  const ports = new Set([...faq.matchAll(/127\.0\.0\.1:(\d+)/g)].map((m) => m[1]));
  assert.deepEqual([...ports], [port]);
});

test('the env file the FAQ tells readers to copy exists', () => {
  assert.match(faq, /cp \.env\.example \.env/);
  assert.ok(existsSync(new URL('.env.example', root)));
});
