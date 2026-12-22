/**
 * Timer regressivo em círculo: o arco começa cheio na entrada e encolhe até a saída, os 60 traços
 * marcam os segundos e as cores acompanham a hora do dia (amanhecer → manhã → sol → pôr do sol → noite).
 * Dentro dele, de dia o sol percorre o céu (com nuvem ou chuva, conforme o tempo); à noite, a Lua na fase real.
 */
import { formatCountdown } from '../core/calculations.js';
import { colorsAt, css } from '../core/day-colors.js';
import { moonPath, moonPhase } from '../core/moon.js';
import { icon } from './dom.js';

/** Cores do arco (início e ponta) em cada hora; entre duas horas, a cor é a mistura delas. */
const DAY_COLORS = /** @type {import('../core/day-colors.js').ColorStop[]} */ ([
  { hour: 0, colors: [[111, 140, 255], [167, 139, 250]] },
  { hour: 5, colors: [[111, 140, 255], [167, 139, 250]] },
  { hour: 6.5, colors: [[255, 178, 107], [255, 224, 138]] },
  { hour: 9, colors: [[95, 227, 161], [200, 230, 74]] },
  { hour: 12, colors: [[255, 183, 3], [255, 233, 92]] },
  { hour: 15, colors: [[255, 140, 66], [255, 200, 87]] },
  { hour: 17, colors: [[255, 94, 125], [255, 159, 104]] },
  { hour: 19, colors: [[139, 124, 255], [240, 138, 208]] },
  { hour: 21, colors: [[111, 140, 255], [167, 139, 250]] },
  { hour: 24, colors: [[111, 140, 255], [167, 139, 250]] },
]);

/** Cores do timer para a hora local. @param {Date} date */
export function dayColors(date) {
  const [from, to] = colorsAt(DAY_COLORS, date);
  return { from: css(from), to: css(to) };
}

/** Parte do arco ainda acesa (0 a 1). @param {number} leftMs @param {number} totalMs */
export const remainingFraction = (leftMs, totalMs) => Math.min(1, Math.max(0, leftMs / totalMs));

const SUNRISE = 6;
const SUNSET = 18;
const ORBIT = 67;
const MOON_RADIUS = 17;

/** Lugar do sol no arco dentro do círculo: esquerda às 6h, alto ao meio-dia, direita às 18h. @param {Date} date */
export function sunPosition(date) {
  const day = (date.getHours() + date.getMinutes() / 60 - SUNRISE) / (SUNSET - SUNRISE);
  const angle = Math.PI * Math.min(1, Math.max(0, day));
  return { x: 120 - ORBIT * Math.cos(angle), y: 120 - ORBIT * Math.sin(angle) };
}

const SUN_RAYS = Array.from({ length: 8 }, (_, i) => `<line x1="0" y1="-14" x2="0" y2="-18" transform="rotate(${i * 45})" />`).join('');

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
      <path class="ring__orbit" d="M53 120A67 67 0 0 1 187 120" />
      <g class="ring__stars"><circle cx="66" cy="92" r="1.3" /><circle cx="84" cy="64" r="1" /><circle cx="158" cy="60" r="1.4" /><circle cx="176" cy="88" r="1" /><circle cx="70" cy="166" r="1" /><circle cx="168" cy="170" r="1.3" /><circle cx="120" cy="196" r="1" /></g>
      <g class="ring__sun"><circle class="ring__sun-glow" r="20" /><circle class="ring__sun-core" r="10" />${SUN_RAYS}</g>
      <g class="ring__moon" transform="translate(120 60)">
        <circle class="ring__moon-dark" r="${MOON_RADIUS}" /><path class="ring__moon-lit" />
        <g class="ring__craters"><circle cx="-6" cy="-5" r="3.2" /><circle cx="5" cy="3" r="4" /><circle cx="-4" cy="8" r="2" /><circle cx="6" cy="-8" r="1.8" /></g>
      </g>
      <g class="ring__weather">
        <path class="ring__drops" d="M-7 13l-2 6M1 13l-2 6M9 13l-2 6" />
        <path class="ring__cloud" d="M-9 11a6 6 0 0 1-.5-12A8 8 0 0 1 5.5-3.5A7.3 7.3 0 0 1 9 11Z" />
      </g>
      ${TICKS}
      <circle class="ring__track" cx="120" cy="120" r="94" />
      <circle class="ring__arc" cx="120" cy="120" r="94" pathLength="100" stroke="url(#ring-gradient)" transform="rotate(-90 120 120)" />
      <g class="ring__head"><circle class="ring__halo" cx="120" cy="26" r="13" /><circle class="ring__dot" cx="120" cy="26" r="5" /></g>
    </svg>
    <div class="ring__center">
      <i class="ring__icon" aria-hidden="true"></i>
      <span>Faltam para o fim do turno</span>
      <strong></strong>
      <small class="ring__phase"></small>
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

  const minute = `${now.toDateString()} ${now.getHours()}:${now.getMinutes()} ${done}`;
  if (ring.dataset.minute !== minute) {
    ring.dataset.minute = minute;
    updateSky();
  }
  $('.ring__center span').hidden = done;
  $('.ring__center strong').textContent = done ? 'Turno finalizado' : formatCountdown(left);

  /** Sol ou Lua (muda devagar: basta uma vez por minuto). */
  function updateSky() {
    const night = now.getHours() < SUNRISE || now.getHours() >= SUNSET;
    ring.classList.toggle('is-night', night);
    // De noite a Lua ocupa o lugar do ícone; de dia ele só aparece no fim do turno.
    $('.ring__icon').innerHTML = done && !night ? icon('circle-check', 24) : '';
    const phase = moonPhase(now);
    $('.ring__phase').textContent = night ? phase.name : '';
    $('.ring__moon-lit').setAttribute('d', moonPath(phase.angle, MOON_RADIUS));
    const { x, y } = sunPosition(now);
    $('.ring__sun').style.transform = `translate(${x}px, ${y}px)`;
    $('.ring__weather').style.transform = night ? 'translate(132px, 70px)' : `translate(${x + 5}px, ${y + 5}px)`;
  }

  /** @param {number} value */
  function setArc(value) {
    $('.ring__arc').style.strokeDashoffset = String(100 * (1 - value));
    $('.ring__head').style.transform = `rotate(${360 * value}deg)`;
  }
}
