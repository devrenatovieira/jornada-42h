// Regras de cálculo e validação. Executar: npm run test:unit
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { RULES, STAY_MINUTES, calculateExit, generateScheduleTable, formatDuration, formatTime, parseTime, formatDateBR, toISODate } from '../../src/core/calculations.js';
import { validateEntry, normalizeTimeInput } from '../../src/core/validation.js';

describe('Saída = entrada + 9h24', () => {
  const cases = [
    ['07:00', '16:24'],
    ['07:05', '16:29'],
    ['07:10', '16:34'],
    ['07:30', '16:54'],
    ['07:42', '17:06'],
    ['07:45', '17:09'],
    ['08:00', '17:24'],
    ['08:15', '17:39'],
    ['08:30', '17:54'],
  ];
  for (const [entry, exit] of cases) {
    test(`${entry} → ${exit}`, () => assert.equal(calculateExit(entry), exit));
  }

  test('jornada 8h24 + intervalo 1h = permanência 9h24; semanal 42h', () => {
    assert.equal(RULES.dailyWorkMinutes, 504);
    assert.equal(RULES.breakMinutes, 60);
    assert.equal(STAY_MINUTES, 564);
    assert.equal(RULES.weeklyHours, 42);
    assert.equal(RULES.minimumEntry, '07:00');
    assert.equal(RULES.maximumEntry, '08:30');
  });

  test('horário mal formatado lança erro', () => assert.throws(() => calculateExit('7h'), TypeError));
});

describe('Validação da entrada', () => {
  test('06:59 é inválida', () => assert.equal(/** @type {any} */ (validateEntry('06:59')).code, 'too-early'));
  test('08:31 é inválida', () => assert.equal(/** @type {any} */ (validateEntry('08:31')).code, 'too-late'));
  test('limites 07:00 e 08:30 são válidos', () => {
    assert.equal(validateEntry('07:00').valid, true);
    assert.equal(validateEntry('08:30').valid, true);
  });
  test('vazio e formatos inválidos', () => {
    assert.equal(/** @type {any} */ (validateEntry('')).code, 'empty');
    for (const v of ['25:00', '07:60', 'abc']) assert.equal(/** @type {any} */ (validateEntry(v)).code, 'format');
  });
  test('normaliza digitação livre', () => {
    for (const v of ['742', '0742', '7:42', '7h42']) assert.equal(normalizeTimeInput(v), '07:42');
    assert.deepEqual(validateEntry('742'), { valid: true, value: '07:42' });
  });
});

describe('Tabela de horários', () => {
  test('exatamente 91 entradas, de 07:00 a 08:30, minuto a minuto', () => {
    const rows = generateScheduleTable();
    assert.equal(rows.length, 91);
    assert.deepEqual(rows[0], { entry: '07:00', exit: '16:24' });
    assert.deepEqual(rows[90], { entry: '08:30', exit: '17:54' });
    for (let i = 1; i < rows.length; i += 1) {
      assert.equal(parseTime(rows[i].entry) - parseTime(rows[i - 1].entry), 1);
      assert.equal(parseTime(rows[i].exit) - parseTime(rows[i].entry), 564);
    }
  });
});

describe('Formatação', () => {
  test('durações e horários', () => {
    assert.equal(formatDuration(504), '8h24');
    assert.equal(formatDuration(60), '1h');
    assert.equal(formatDuration(564), '9h24');
    assert.equal(formatTime(1445), '00:05');
  });
  test('datas', () => {
    assert.equal(formatDateBR('2026-12-15'), '15/12/2026');
    assert.equal(toISODate(new Date(2026, 0, 5)), '2026-01-05');
  });
});
