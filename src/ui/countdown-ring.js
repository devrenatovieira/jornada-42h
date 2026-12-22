/**
 * Timer regressivo em círculo: o arco começa cheio na entrada e encolhe até a saída, os 60 traços
 * marcam os segundos e as cores acompanham a hora do dia (amanhecer → manhã → sol → pôr do sol → noite).
 * Dentro dele, uma janela para o céu de agora (sky-window.js).
 */
import { formatCountdown } from '../core/calculations.js';
import { colorsAt, css } from '../core/day-colors.js';
import { moonPhase } from '../core/moon.js';
import { daylight, isNight } from '../core/sun.js';
import { icon } from './dom.js';
import { skyWindow, updateSkyWindow } from './sky-window.js';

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

/** Últimos minutos: o círculo pulsa. */
const FINAL_MS = 5 * 60_000;
/** Na última hora o círculo recomeça cheio e vale 60 minutos. */
const HOUR_MS = 3_600_000;

const TICKS = Array.from(
  { length: 60 },
  (_, i) => `<line class="ring__tick" x1="120" y1="5" x2="120" y2="${i % 5 ? 10 : 13}" transform="rotate(${i * 6} 120 120)" />`,
).join('');

export const countdownRing = () => `
  <div class="ring" role="timer" aria-live="off" data-testid="countdown">
    ${skyWindow()}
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
      <small class="ring__note"></small>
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
  // Compara segundos arredondados, como o texto: "01:00:00" ainda é hora; "59:59" já é minuto.
  const lastHour = !done && Math.ceil(left / 1000) < HOUR_MS / 1000;
  const fraction = done ? 1 : remainingFraction(left, lastHour ? HOUR_MS : totalMs);
  ring.classList.toggle('is-minutes', lastHour);
  if (done && ring.dataset.running) celebrate(ring);
  ring.dataset.running = done ? '' : 'true';
  const { from, to } = dayColors(now);
  ring.style.setProperty('--ring-from', from);
  ring.style.setProperty('--ring-to', to);
  ring.classList.toggle('is-final', !done && left <= FINAL_MS);
  ring.classList.toggle('is-done', done);

  // Na primeira vez, parte do zero: a transição do CSS "enche" o círculo.
  const shown = Number(ring.dataset.fraction ?? 0);
  if (ring.dataset.fraction === undefined) {
    setArc(0);
    ring.getBoundingClientRect();
  }
  ring.classList.toggle('is-sweeping', Math.abs(fraction - shown) > 0.005);
  ring.dataset.fraction = String(fraction);
  setArc(fraction);

  const seconds = done ? 60 : Math.ceil(left / 1000) % 60 || 60;
  ring.querySelectorAll('.ring__tick').forEach((tick, i) => tick.classList.toggle('is-on', i < seconds));

  updateSkyWindow(ring, now);
  const night = isNight(daylight(now));
  ring.classList.toggle('is-night', night);
  // De noite a Lua ocupa o lugar do ícone; de dia ele só aparece no fim do turno.
  const symbol = done && !night ? icon('circle-check', 24) : '';
  if (ring.dataset.symbol !== symbol) {
    ring.dataset.symbol = symbol;
    $('.ring__icon').innerHTML = symbol;
  }
  const elapsed = Math.floor((1 - remainingFraction(left, totalMs)) * 100);
  $('.ring__note').textContent = night ? moonPhase(now).name : done ? 'Bom descanso!' : `${elapsed}% do turno`;
  $('.ring__center span').hidden = done;
  $('.ring__center strong').textContent = done ? 'Turno finalizado' : formatCountdown(left).slice(lastHour ? 3 : 0);

  /** @param {number} value */
  function setArc(value) {
    $('.ring__arc').style.strokeDashoffset = String(100 * (1 - value));
    $('.ring__head').style.transform = `rotate(${360 * value}deg)`;
  }
}

/** Fim do turno com a tela aberta: confetes saem do círculo uma vez. @param {HTMLElement} ring */
function celebrate(ring) {
  const burst = document.createElement('div');
  burst.className = 'confetti';
  burst.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 48; i++) {
    const piece = document.createElement('i');
    const angle = (i / 48) * 2 * Math.PI;
    const distance = 45 + Math.random() * 45;
    piece.style.setProperty('--x', `${Math.cos(angle) * distance}cqw`);
    piece.style.setProperty('--y', `${Math.sin(angle) * distance}cqw`);
    piece.style.setProperty('--turn', `${Math.round(Math.random() * 900 - 450)}deg`);
    piece.style.setProperty('--color', ['#c8e64a', '#ffd166', '#ff8a7a', '#7fd8ff', '#c9a7ff'][i % 5]);
    piece.style.animationDelay = `${Math.random() * 0.25}s`;
    burst.append(piece);
  }
  ring.append(burst);
  setTimeout(() => burst.remove(), 4000);
}
