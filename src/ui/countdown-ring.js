/**
 * Timer regressivo em círculo: o arco começa cheio na entrada e encolhe até a saída, os 60 traços
 * marcam os segundos e as cores acompanham a hora do dia (amanhecer → manhã → sol → pôr do sol → noite).
 */
import { formatCountdown } from '../core/calculations.js';
import { icon } from './dom.js';

/** @typedef {[number, number, number]} Rgb */
/** Cores do arco (início e ponta) em cada hora; entre duas horas, a cor é a mistura delas. */
const DAY_COLORS = /** @type {Array<{ hour: number, from: Rgb, to: Rgb }>} */ ([
  { hour: 0, from: [111, 140, 255], to: [167, 139, 250] },
  { hour: 5, from: [111, 140, 255], to: [167, 139, 250] },
  { hour: 6.5, from: [255, 178, 107], to: [255, 224, 138] },
  { hour: 9, from: [95, 227, 161], to: [200, 230, 74] },
  { hour: 12, from: [255, 183, 3], to: [255, 233, 92] },
  { hour: 15, from: [255, 140, 66], to: [255, 200, 87] },
  { hour: 17, from: [255, 94, 125], to: [255, 159, 104] },
  { hour: 19, from: [139, 124, 255], to: [240, 138, 208] },
  { hour: 21, from: [111, 140, 255], to: [167, 139, 250] },
  { hour: 24, from: [111, 140, 255], to: [167, 139, 250] },
]);

/** @param {Rgb} a @param {Rgb} b @param {number} t */
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(', ')})`;

/** Cores do timer para a hora local. @param {Date} date */
export function dayColors(date) {
  const hour = date.getHours() + date.getMinutes() / 60;
  const next = DAY_COLORS.findIndex((c) => c.hour > hour);
  const a = DAY_COLORS[next - 1];
  const b = DAY_COLORS[next];
  const t = (hour - a.hour) / (b.hour - a.hour);
  return { from: mix(a.from, b.from, t), to: mix(a.to, b.to, t) };
}

/** Parte do arco ainda acesa (0 a 1). @param {number} leftMs @param {number} totalMs */
export const remainingFraction = (leftMs, totalMs) => Math.min(1, Math.max(0, leftMs / totalMs));

/** Últimos minutos: o círculo pulsa. */
const FINAL_MS = 5 * 60_000;

const TICKS = Array.from(
  { length: 60 },
  (_, i) => `<line class="ring__tick" x1="120" y1="5" x2="120" y2="${i % 5 ? 10 : 13}" transform="rotate(${i * 6} 120 120)" />`,
).join('');

export const countdownRing = () => `
  <div class="ring" role="timer" aria-live="off" data-testid="countdown">
    <svg class="ring__svg" viewBox="0 0 240 240" aria-hidden="true">
      <defs>
        <linearGradient id="ring-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop class="ring__from" offset="0" /><stop class="ring__to" offset="1" />
        </linearGradient>
      </defs>
      ${TICKS}
      <circle class="ring__track" cx="120" cy="120" r="94" />
      <circle class="ring__arc" cx="120" cy="120" r="94" pathLength="100" stroke="url(#ring-gradient)" transform="rotate(-90 120 120)" />
      <g class="ring__head"><circle class="ring__halo" cx="120" cy="26" r="13" /><circle class="ring__dot" cx="120" cy="26" r="5" /></g>
    </svg>
    <div class="ring__center">
      <i class="ring__icon" aria-hidden="true"></i>
      <span>Faltam para o fim do turno</span>
      <strong></strong>
    </div>
  </div>`;

/**
 * @param {HTMLElement} ring elemento criado por countdownRing()
 * @param {{ now: Date, end: Date, totalMs: number }} time
 */
export function updateCountdownRing(ring, { now, end, totalMs }) {
  const $ = (/** @type {string} */ sel) => /** @type {HTMLElement} */ (ring.querySelector(sel));
  const left = end.getTime() - now.getTime();
  const done = left <= 0;
  // No fim, o círculo volta inteiro para comemorar.
  const fraction = done ? 1 : remainingFraction(left, totalMs);
  const { from, to } = dayColors(now);
  ring.style.setProperty('--ring-from', from);
  ring.style.setProperty('--ring-to', to);
  ring.classList.toggle('is-final', !done && left <= FINAL_MS);
  ring.classList.toggle('is-done', done);

  // Na primeira vez, parte do zero: a transição do CSS "enche" o círculo.
  if (!ring.dataset.ready) {
    setArc(0);
    ring.getBoundingClientRect();
    ring.dataset.ready = 'true';
  }
  setArc(fraction);

  const seconds = done ? 60 : Math.ceil(left / 1000) % 60 || 60;
  ring.querySelectorAll('.ring__tick').forEach((tick, i) => tick.classList.toggle('is-on', i < seconds));

  const symbol = done ? 'circle-check' : now.getHours() >= 6 && now.getHours() < 18 ? 'sun' : 'moon';
  if (ring.dataset.symbol !== symbol) {
    ring.dataset.symbol = symbol;
    $('.ring__icon').innerHTML = icon(symbol, 24);
  }
  $('.ring__center span').hidden = done;
  $('.ring__center strong').textContent = done ? 'Turno finalizado' : formatCountdown(left);

  /** @param {number} value */
  function setArc(value) {
    $('.ring__arc').style.strokeDashoffset = String(100 * (1 - value));
    $('.ring__head').style.transform = `rotate(${360 * value}deg)`;
  }
}
