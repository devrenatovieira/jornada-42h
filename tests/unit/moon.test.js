import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moonPath, moonPhase } from '../../src/core/moon.js';
import { daylight, isNight, sunTimes } from '../../src/core/sun.js';
import { sunPosition } from '../../src/ui/sky-window.js';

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

test('nascer e pôr do sol em Manaus', () => {
  const local = (d) => new Date(d.getTime() - 4 * 3_600_000).toISOString().slice(11, 16);
  const near = (d, hhmm) => assert.ok(Math.abs(Date.parse(`2000-01-01T${local(d)}Z`) - Date.parse(`2000-01-01T${hhmm}Z`)) <= 3 * 60_000, `${local(d)} ≠ ${hhmm}`);
  const december = sunTimes(new Date('2026-12-22T12:00:00-04:00'));
  near(december.sunrise, '05:51');
  near(december.sunset, '18:07');
  const june = sunTimes(new Date('2026-06-21T23:30:00-04:00')); // já é dia 22 em UTC: vale o dia de Manaus
  near(june.sunrise, '06:03');
  near(june.sunset, '18:01');
  assert.equal(june.sunset.toISOString().slice(0, 10), '2026-06-21');
});

test('sol na janela: nasce à esquerda, fica no alto ao meio-dia e se põe à direita', () => {
  const at = (hhmm) => sunPosition(daylight(new Date(`2026-12-22T${hhmm}:00-04:00`)));
  assert.ok(at('06:30').x < at('09:00').x && at('09:00').x < 100);
  assert.ok(Math.abs(at('12:00').x - 100) < 2 && at('12:00').y < 38);
  assert.ok(at('17:30').x > 175 && at('17:30').y > 120);
  assert.equal(isNight(daylight(new Date('2026-12-22T05:30:00-04:00'))), true);
  assert.equal(isNight(daylight(new Date('2026-12-22T17:54:00-04:00'))), false);
  assert.equal(isNight(daylight(new Date('2026-12-22T18:30:00-04:00'))), true);
});
