// Garante que todo arquivo da aplicação esteja no pré-cache do Service Worker (funcionamento offline).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

test('service-worker.js pré-carrega todos os arquivos de src/, css/ e assets/', () => {
  const sw = readFileSync(join(root, 'service-worker.js'), 'utf8');
  const listed = new Set([...sw.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]));
  const files = ['src', 'css', 'assets'].flatMap((d) => walk(join(root, d))).map((f) => relative(root, f).split('\\').join('/'));
  const missing = files.filter((f) => !listed.has(f));
  assert.deepEqual(missing, [], `Arquivos fora do pré-cache: ${missing.join(', ')}`);
  for (const f of ['index.html', 'manifest.json']) assert.ok(listed.has(f), f);
});

test('arquivos listados no pré-cache existem', () => {
  const sw = readFileSync(join(root, 'service-worker.js'), 'utf8');
  const listed = [...sw.matchAll(/'\.\/([^']+)'/g)].map((m) => m[1]);
  for (const f of listed) assert.ok(statSync(join(root, f)).isFile(), `inexistente: ${f}`);
});
