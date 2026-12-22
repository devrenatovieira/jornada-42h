import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayColors, remainingFraction } from '../../src/ui/countdown-ring.js';

const at = (h, m = 0) => dayColors(new Date(2026, 11, 22, h, m));

test('cores do timer mudam ao longo do dia, sem saltos', () => {
  assert.deepEqual(at(9), { from: 'rgb(95, 227, 161)', to: 'rgb(200, 230, 74)' });
  assert.deepEqual(at(12), { from: 'rgb(255, 183, 3)', to: 'rgb(255, 233, 92)' });
  assert.deepEqual(at(10, 30), { from: 'rgb(175, 205, 82)', to: 'rgb(228, 232, 83)' });
  const channels = (c) => `${c.from} ${c.to}`.match(/\d+/g).map(Number);
  for (let m = 1; m < 24 * 60; m++) {
    const before = channels(at(0, m - 1));
    channels(at(0, m)).forEach((v, i) => assert.ok(Math.abs(v - before[i]) <= 3, `salto de cor no minuto ${m}`));
  }
  assert.deepEqual(at(23, 59), at(0)); // meia-noite sem salto
});

test('arco: cheio na entrada, vazio na saída e nunca fora de 0–1', () => {
  assert.equal(remainingFraction(100, 100), 1);
  assert.equal(remainingFraction(25, 100), 0.25);
  assert.equal(remainingFraction(150, 100), 1);
  assert.equal(remainingFraction(-5, 100), 0);
});
