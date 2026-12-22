import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWeather } from '../../api/_lib/weather.js';
import { skyColors } from '../../src/ui/sky.js';

const NOW = Date.parse('2026-12-22T20:30:00Z');
const report = (wxString, extra = {}) => ({ icaoId: 'SBEG', obsTime: NOW / 1000 - 1800, temp: 27.4, cover: 'SCT', wxString, ...extra });
const kind = (...reports) => parseWeather(reports, NOW)?.kind;

test('METAR: chuva, trovoada, nublado e sem chuva', () => {
  for (const [wx, expected, label] of [
    [undefined, 'clear', 'Sem chuva'],
    ['BR', 'clear', 'Sem chuva'],
    ['-RA', 'rain', 'Chuva fraca'],
    ['-RA BR', 'rain', 'Chuva fraca'],
    ['RA', 'rain', 'Chuva'],
    ['+SHRA', 'rain', 'Chuva'],
    ['-TSRA', 'storm', 'Chuva com trovoadas'],
    ['VCSH', 'clouds', 'Chuva por perto'],
    ['TS VCSH', 'clouds', 'Chuva por perto'],
    ['RERA', 'clear', 'Sem chuva'],
  ]) {
    const w = parseWeather([report(wx)], NOW);
    assert.deepEqual([w.kind, w.label], [expected, label], String(wx));
  }
  assert.equal(kind(report(undefined, { cover: 'OVC' })), 'clouds');
  assert.equal(parseWeather([report('RA')], NOW).temp, 27);
});

test('METAR: vale o aeroporto com o tempo mais severo; ignora dado velho ou inválido', () => {
  assert.equal(kind(report(undefined), report('RA', { icaoId: 'SBMN' })), 'rain');
  assert.equal(kind(report(undefined), report('RA', { obsTime: NOW / 1000 - 7200 })), 'clear');
  assert.equal(parseWeather([report('RA', { obsTime: NOW / 1000 - 7200 })], NOW), null);
  assert.equal(parseWeather({ error: 'x' }, NOW), null);
  assert.equal(parseWeather([null], NOW), null);
});

test('fundo: texto legível (≥ 4,5:1) o dia todo, em qualquer tempo, e sem saltos de cor', () => {
  const lum = (c) => c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  const over = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const muted = lum([224, 234, 230]);
  for (const k of ['clear', 'clouds', 'rain', 'storm']) {
    let before = skyColors(new Date(2026, 11, 22, 23, 59), k);
    for (let m = 0; m < 24 * 60; m++) {
      const colors = skyColors(new Date(2026, 11, 22, 0, m), k);
      // Pior caso: topo do céu + brilho no máximo + painel translúcido.
      const back = over(over(colors[0], colors[3], 0.08), [255, 255, 255], 0.06);
      const ratio = (muted + 0.05) / (lum(back) + 0.05);
      assert.ok(ratio >= 4.5, `${k} ${m} min: ${ratio.toFixed(2)}`);
      colors.flat().forEach((v, i) => assert.ok(Math.abs(v - before.flat()[i]) <= 4, `salto em ${k} ${m}`));
      before = colors;
    }
  }
});
