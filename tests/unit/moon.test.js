import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moonPath, moonPhase } from '../../src/core/moon.js';
import { sunPosition } from '../../src/ui/countdown-ring.js';

test('fase da Lua confere com datas conhecidas', () => {
  for (const [iso, angle, name] of [
    ['2000-01-06T18:14:00Z', 0, 'Lua nova'],
    ['2024-04-08T18:21:00Z', 0, 'Lua nova'], // eclipse solar total
    ['2026-08-12T17:37:00Z', 0, 'Lua nova'], // eclipse solar total
    ['2025-03-14T06:55:00Z', 180, 'Lua cheia'], // eclipse lunar total
    ['2026-03-03T11:38:00Z', 180, 'Lua cheia'], // eclipse lunar total
  ]) {
    const phase = moonPhase(new Date(iso));
    const diff = Math.abs(((phase.angle - angle + 540) % 360) - 180);
    assert.ok(diff < 2, `${iso}: ${phase.angle.toFixed(1)}°`);
    assert.equal(phase.name, name);
  }
});

test('ciclo: crescente → cheia → minguante, na ordem', () => {
  const start = Date.parse('2026-08-12T17:37:00Z');
  const names = Array.from({ length: 30 }, (_, i) => moonPhase(new Date(start + i * 86_400_000)).name);
  assert.deepEqual([...new Set(names)], [
    'Lua nova', 'Lua crescente', 'Quarto crescente', 'Crescente gibosa', 'Lua cheia', 'Minguante gibosa', 'Quarto minguante', 'Lua minguante',
  ]);
});

test('desenho da Lua: lado iluminado e curva do terminador', () => {
  assert.match(moonPath(45, 10), /^M0 -10A10 10 0 0 0 0 10A7\.07 10 0 0 1 0 -10Z$/); // crescente fina, à esquerda
  assert.match(moonPath(135, 10), /0 0 0 0 10A7\.07 10 0 0 0 0 -10Z$/); // gibosa
  assert.match(moonPath(315, 10), /0 0 1 0 10A7\.07 10 0 0 0 0 -10Z$/); // minguante fina, à direita
});

test('sol: nasce à esquerda, fica no alto ao meio-dia e se põe à direita', () => {
  const at = (h) => sunPosition(new Date(2026, 11, 22, h));
  assert.ok(at(6).x < at(9).x && at(9).x < 120);
  assert.deepEqual([Math.round(at(12).x), Math.round(at(12).y)], [120, 53]);
  assert.ok(at(17).x > 170 && at(17).y > at(12).y);
});
