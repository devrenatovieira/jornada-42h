import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SYSTEM_BACKGROUNDS, backgroundName, fitWithin } from '../../src/core/backgrounds.js';

const root = new URL('../../', import.meta.url);

test('6 temas do sistema, cada um com ilustração para PC e celular', () => {
  const css = readFileSync(new URL('css/app.css', root), 'utf8');
  assert.equal(SYSTEM_BACKGROUNDS.length, 6);
  for (const { id } of SYSTEM_BACKGROUNDS) {
    for (const file of [`${id}.svg`, `${id}-celular.svg`]) {
      assert.ok(existsSync(new URL(`assets/fundos/${file}`, root)), file);
      assert.ok(css.includes(`assets/fundos/${file}`), file);
    }
    assert.ok(css.includes(`[data-backdrop='${id}']`), id);
  }
});

test('imagem é reduzida pelo maior lado e nunca ampliada', () => {
  assert.deepEqual(fitWithin(5120, 2880, 2560), { width: 2560, height: 1440 });
  assert.deepEqual(fitWithin(3000, 6000, 2560), { width: 1280, height: 2560 });
  assert.deepEqual(fitWithin(800, 600, 2560), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(10000, 1, 2560), { width: 2560, height: 1 });
});

test('nome da imagem vem do arquivo', () => {
  assert.equal(backgroundName('praia.do.sol.jpg'), 'praia.do.sol');
  assert.equal(backgroundName('.png'), 'Minha imagem');
  assert.equal(backgroundName(`${'a'.repeat(60)}.png`).length, 40);
});
