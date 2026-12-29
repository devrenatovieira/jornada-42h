/**
 * Fundo vivo do Início, do modo PC e do painel: as cores acompanham a hora do dia e o tempo em Manaus
 * (nublado, chuva, trovoada). Os tons são sempre escuros, para o texto claro continuar legível.
 */
import { colorsAt, css, mix } from '../core/day-colors.js';
import { daylight, isNight } from '../core/sun.js';
import { fetchWeather } from '../services/weather.js';
import { androidApp } from '../services/widget.js';

/** @typedef {import('../core/day-colors.js').Rgb} Rgb */
/** @typedef {import('../services/weather.js').Weather} Weather */

const WEATHER_REFRESH_MS = 3 * 60_000;
/** No app Android, menos uso da rede: poupa bateria. */
const WEATHER_REFRESH_APP_MS = 15 * 60_000;
/** Sem resposta por mais tempo que isto, o tema volta a ser só o da hora. */
const WEATHER_STALE_MS = 30 * 60_000;

/** Topo, meio, base e brilho do céu. */
const NIGHT = /** @type {Rgb[]} */ ([[22, 36, 88], [12, 21, 56], [5, 10, 28], [124, 140, 255]]);
const SKY = /** @type {import('../core/day-colors.js').ColorStop[]} */ ([
  { hour: 0, colors: NIGHT },
  { hour: 4.75, colors: NIGHT },
  { hour: 6, colors: [[104, 50, 80], [61, 36, 87], [21, 18, 51], [255, 178, 122]] },
  { hour: 8, colors: [[4, 98, 66], [4, 64, 44], [2, 29, 22], [255, 224, 138]] },
  { hour: 12, colors: [[14, 92, 124], [9, 62, 88], [4, 30, 46], [255, 228, 92]] },
  { hour: 15.25, colors: [[116, 68, 20], [78, 44, 20], [34, 18, 14], [255, 196, 87]] },
  { hour: 17.25, colors: [[134, 52, 42], [86, 32, 64], [31, 16, 48], [255, 154, 92]] },
  { hour: 18.5, colors: [[84, 42, 114], [46, 31, 90], [17, 13, 43], [240, 138, 208]] },
  { hour: 20.25, colors: NIGHT },
  { hour: 24, colors: NIGHT },
]);
const RAIN = /** @type {Rgb[]} */ ([[56, 76, 94], [32, 47, 62], [12, 20, 29], [159, 195, 221]]);
const STORM = /** @type {Rgb[]} */ ([[44, 54, 74], [24, 31, 46], [8, 11, 18], [170, 180, 230]]);
/** Quanto do céu da hora é coberto pelo tempo. */
const COVER = { clear: 0, clouds: 0.35, rain: 0.75, storm: 0.85 };

/** @param {Date} date @param {Weather['kind']} [kind] @returns {Rgb[]} */
export function skyColors(date, kind = 'clear') {
  const over = kind === 'storm' ? STORM : RAIN;
  return colorsAt(SKY, date).map((color, i) => mix(color, over[i], COVER[kind]));
}

/** @type {Weather | null} */
let weather = null;

/** Texto do tempo ao lado da data (vazio sem dados). */
export const weatherLabel = () => (weather ? [weather.temp === null ? '' : `${weather.temp}°`, weather.label].filter(Boolean).join(' · ') : '');

/** Liga o fundo; roda enquanto o app estiver aberto. */
export function startSky() {
  const refreshMs = androidApp() ? WEATHER_REFRESH_APP_MS : WEATHER_REFRESH_MS;
  let updatedAt = 0;
  let requestedAt = 0;

  function paint() {
    const now = new Date();
    const [top, middle, base, glow] = skyColors(now, weather?.kind);
    const style = document.documentElement.style;
    style.setProperty('--sky-top', css(top));
    style.setProperty('--sky-middle', css(middle));
    style.setProperty('--sky-base', css(base));
    style.setProperty('--sky-glow', css(glow));
    // A luz do fundo segue o sol, da esquerda para a direita; à noite, vem do alto (Lua).
    const progress = daylight(now);
    const night = isNight(progress);
    style.setProperty('--glow-x', `${night ? 70 : 5 + 90 * progress}%`);
    style.setProperty('--glow-y', `${night ? 0 : 60 - 60 * Math.sin(Math.PI * progress)}%`);
    document.body.classList.toggle('is-night', night);
    document.body.dataset.weather = weather?.kind ?? 'clear';
  }

  async function refresh() {
    requestedAt = Date.now();
    const latest = await fetchWeather();
    if (latest) {
      weather = latest;
      updatedAt = Date.now();
    } else if (Date.now() - updatedAt > WEATHER_STALE_MS) {
      weather = null;
    }
    paint();
  }

  function update() {
    if (document.visibilityState !== 'visible') return;
    paint();
    if (Date.now() - requestedAt >= refreshMs) void refresh();
  }
  update();
  setInterval(update, 30_000);
  document.addEventListener('visibilitychange', update);
}
