/** Partes visuais compartilhadas pelo Início e pelo painel: vídeo da marca, relógio, aviso de entrada e logos. */
import { icon } from './dom.js';
import { androidApp } from '../services/widget.js';
import { weatherLabel } from './sky.js';

/** Os primeiros quadros do vídeo do Zire são um flash branco: o loop recomeça depois dele. */
const VIDEO_START = 0.4;

const dateFormat = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const pad = (/** @type {number} */ n) => String(n).padStart(2, '0');

/** Date → "HH:MM" no fuso local. @param {Date} date */
export const clockLabel = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

export const brandVideo = () => `
  <video class="display__logo" src="./assets/brand/zire.mp4#t=${VIDEO_START}" autoplay muted playsinline preload="auto"
    aria-hidden="true" disablepictureinpicture disableremoteplayback></video>`;

/** Mantém o vídeo em loop, sem o flash inicial; no app Android toca uma vez só, para poupar bateria. @param {HTMLElement} root */
export function startBrandVideo(root) {
  const video = /** @type {HTMLVideoElement} */ (root.querySelector('.display__logo'));
  video.addEventListener('ended', () => {
    if (androidApp()) return;
    video.currentTime = VIDEO_START;
    void video.play().catch(() => {});
  });
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) video.autoplay = false;
}

/** @param {string} testId */
export const clock = (testId) => `
  <div class="display__clock" aria-label="Hora atual">
    <time class="display__time" data-testid="${testId}"></time>
    <span class="display__date"></span>
    <span class="display__weather" data-testid="weather" title="Observação dos aeroportos de Manaus (METAR)"></span>
  </div>`;

/** @param {HTMLElement} root @param {Date} now hora do ponto @param {number} [offset] minutos à frente do aparelho */
export function updateClock(root, now, offset = 0) {
  const time = /** @type {HTMLElement} */ (root.querySelector('.display__time'));
  time.textContent = clockLabel(now);
  time.dataset.seconds = pad(now.getSeconds());
  const date = dateFormat.format(now);
  /** @type {HTMLElement} */ (root.querySelector('.display__date')).textContent = date.charAt(0).toUpperCase() + date.slice(1);
  /** @type {HTMLElement} */ (root.querySelector('.display__weather')).textContent = [offset ? `Hora do ponto (+${offset} min)` : '', weatherLabel()]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Aviso da janela de entrada: ainda não abriu, aberta ou encerrada (saída fixa).
 * @param {ReturnType<typeof import('../core/calculations.js').displayState>} state
 * @param {import('../core/calculations.js').EntryWindow} entryWindow
 */
export function entryNotice(state, entryWindow) {
  if (state.phase === 'closed') {
    return `
      <span class="display__notice-label">${icon('triangle-alert', 22)} Entrada encerrada às ${entryWindow.maximumEntry}</span>
      <p>Após ${entryWindow.maximumEntry}, vale o horário fixo de saída:</p>
      <strong data-testid="fixed-exit">${state.lastExit}</strong>`;
  }
  const label =
    state.phase === 'before'
      ? `${icon('info', 22)} Botão “Agora” a partir de ${state.opensAt}`
      : `${icon('clock', 22)} Entrada aberta até ${entryWindow.maximumEntry}`;
  return `
    <span class="display__notice-label">${label}</span>
    <p>Último horário de saída do dia:</p>
    <strong>${state.lastExit}</strong>`;
}

export const brandLogos = () => `
  <div class="display__logos">
    <img src="./assets/brand/transire.png" alt="Transire" height="40" />
    <img src="./assets/brand/amazonas-inovare.png" alt="Amazonas Inovare" height="36" />
  </div>`;
