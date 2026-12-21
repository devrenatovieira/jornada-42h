// Regras de cálculo e validação. Executar: npm run test:unit
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { RULES, STAY_MINUTES, LATEST_POSSIBLE_ENTRY, calculateExit, generateScheduleTable, quickTimes, displayState, recentEntries, formatDuration, formatTime, parseTime, formatDateBR, toISODate } from '../../src/core/calculations.js';
import { validateEntry, validateEntryWindow, normalizeTimeInput } from '../../src/core/validation.js';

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

describe('Janela de entrada configurável', () => {
  const custom = { minimumEntry: '06:00', maximumEntry: '09:00' };

  test('validação respeita a janela informada', () => {
    assert.deepEqual(validateEntry('06:15', custom), { valid: true, value: '06:15' });
    assert.equal(/** @type {any} */ (validateEntry('05:59', custom)).error, 'Entrada não permitida antes de 06:00.');
    assert.equal(/** @type {any} */ (validateEntry('09:01', custom)).code, 'too-late');
    assert.equal(/** @type {any} */ (validateEntry('06:15')).code, 'too-early'); // sem janela: padrão 07:00–08:30
  });

  test('tabela e atalhos seguem a janela', () => {
    const rows = generateScheduleTable(custom);
    assert.equal(rows.length, 181);
    assert.deepEqual(rows[0], { entry: '06:00', exit: '15:24' });
    assert.deepEqual(rows.at(-1), { entry: '09:00', exit: '18:24' });
    assert.deepEqual(quickTimes(), ['07:00', '07:30', '08:00', '08:30']);
    assert.deepEqual(quickTimes(custom), ['06:00', '07:00', '08:00', '09:00']);
    assert.deepEqual(quickTimes({ minimumEntry: '07:10', maximumEntry: '07:10' }), ['07:10']);
    assert.equal(generateScheduleTable({ minimumEntry: '07:10', maximumEntry: '07:10' }).length, 1);
  });

  test('validateEntryWindow', () => {
    assert.deepEqual(validateEntryWindow('630', '0900'), { valid: true, value: { minimumEntry: '06:30', maximumEntry: '09:00' } });
    assert.equal(validateEntryWindow('09:00', '08:00').valid, false);
    assert.equal(validateEntryWindow('', '08:00').valid, false);
    assert.equal(LATEST_POSSIBLE_ENTRY, '14:35');
    assert.equal(validateEntryWindow('07:00', '14:35').valid, true);
    assert.equal(validateEntryWindow('07:00', '14:36').valid, false); // saída passaria da meia-noite
  });
});

describe('Painel: botão "Agora" e saída fixa', () => {
  const at = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(2026, 11, 17, h, m, 30);
  };
  test('antes de 06:55: botão oculto', () => {
    assert.deepEqual(displayState(at('06:54')), { phase: 'before', opensAt: '06:55', lastExit: '17:54' });
  });
  test('06:55 a 06:59 conta como 07:00', () => {
    assert.deepEqual(displayState(at('06:55')), { phase: 'open', entry: '07:00', lastExit: '17:54' });
    assert.equal(displayState(at('06:59')).entry, '07:00');
  });
  test('dentro da janela usa a hora atual', () => {
    assert.equal(displayState(at('07:42')).entry, '07:42');
    assert.equal(displayState(at('08:30')).entry, '08:30');
  });
  test('depois de 08:30: encerrado com saída fixa 17:54', () => {
    assert.deepEqual(displayState(at('08:31')), { phase: 'closed', lastExit: '17:54' });
  });
  test('acompanha a janela configurada', () => {
    const w = { minimumEntry: '06:00', maximumEntry: '09:00' };
    assert.equal(displayState(at('05:55'), w).phase, 'open');
    assert.deepEqual(displayState(at('09:01'), w), { phase: 'closed', lastExit: '18:24' });
  });
});

describe('Painel: últimos 5 minutos de entrada', () => {
  const at = (hhmm) => {
    const [h, m] = hhmm.split(':').map(Number);
    return new Date(2026, 11, 17, h, m, 0);
  };
  const entries = (hhmm) => recentEntries(at(hhmm)).map((r) => r.entry);
  test('dentro da janela: minuto atual e os 4 anteriores, com a saída', () => {
    assert.deepEqual(recentEntries(at('07:42')), [
      { entry: '07:38', exit: '17:02' },
      { entry: '07:39', exit: '17:03' },
      { entry: '07:40', exit: '17:04' },
      { entry: '07:41', exit: '17:05' },
      { entry: '07:42', exit: '17:06' },
    ]);
  });
  test('início da janela e antes dela: 07:00 a 07:04', () => {
    assert.deepEqual(entries('06:30'), ['07:00', '07:01', '07:02', '07:03', '07:04']);
    assert.deepEqual(entries('07:02'), ['07:00', '07:01', '07:02', '07:03', '07:04']);
  });
  test('depois do limite: 08:26 a 08:30', () => {
    assert.deepEqual(entries('09:15'), ['08:26', '08:27', '08:28', '08:29', '08:30']);
  });
});

test('timer regressivo: instante da saída e formato', async () => {
  const { exitDate, formatCountdown } = await import('../../src/core/calculations.js');
  assert.equal(exitDate('07:42', new Date(2026, 11, 21, 8, 0)).getTime(), new Date(2026, 11, 21, 17, 6).getTime());
  assert.equal(formatCountdown(9 * 3_600_000 + 6 * 60_000), '09:06:00');
  assert.equal(formatCountdown(1), '00:00:01');
  assert.equal(formatCountdown(0), '00:00:00');
  assert.equal(formatCountdown(-5000), '00:00:00');
});
