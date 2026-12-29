// O número de versão exibido no site e no nome do arquivo baixado é o do APK gerado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('versão do APK igual em android/build.sh, no site e no nome do download', () => {
  const version = read('android/build.sh').match(/^VERSION_NAME=(\S+)/m)?.[1];
  assert.match(version ?? '', /^\d+\.\d+\.\d+$/);
  assert.equal(read('src/services/widget.js').match(/APK_VERSION = '([^']+)'/)?.[1], version);
  assert.ok(read('vercel.json').includes(`filename=zire-timer-${version}.apk`));
});
