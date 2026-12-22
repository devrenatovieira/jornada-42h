/**
 * Painel (display compartilhado em tela cheia): relógio ao vivo, teclado numérico na tela,
 * botão "Agora" (06:55–08:30 no padrão), aviso de saída fixa após o limite, QR code e assinatura.
 * Nada é salvo no histórico: o aparelho é de uso coletivo.
 */
import { RULES, calculateExit, displayState, formatDuration, recentEntries } from '../core/calculations.js';
import { validateEntry } from '../core/validation.js';
import { getEntryWindow } from '../database/settingsRepository.js';
import { icon } from '../ui/dom.js';
import { brandLogos, brandVideo, clock, clockLabel, entryNotice, startBrandVideo, updateClock } from '../ui/display-parts.js';

/** Horário digitado à mão volta para a hora atual 1 minuto depois da última edição. */
const IDLE_RESET_MS = 60_000;
const APP_URL = 'jornada-42h.vercel.app';

/** @type {import('../router.js').Route['render']} */
export async function renderDisplay(container) {
  const entryWindow = await getEntryWindow();

  container.innerHTML = `
    <div class="display" data-testid="display">
      <header class="display__header">
        <div class="display__brand">
          ${brandVideo()}
          <div>
            <strong>Zire Timer</strong>
            <span>Consulte seu horário de saída</span>
          </div>
        </div>
        ${clock('display-clock')}
        <button type="button" class="display__fs" data-fullscreen aria-label="Tela cheia">${icon('maximize', 26)}</button>
      </header>

      <main class="display__main">
        <section class="display__entry" aria-label="Horário de chegada">
          <h1>Que horas você chegou?</h1>
          <output class="display__value" data-testid="display-value" aria-live="polite"></output>
          <p class="display__msg" data-testid="display-msg" aria-live="polite"></p>
          <button type="button" class="display__now" data-now data-testid="now-button" hidden>
            ${icon('clock', 34)}<span>Cheguei agora</span>
          </button>
          <div class="keypad" role="group" aria-label="Teclado numérico">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => `<button type="button" class="keypad__key" data-digit="${d}">${d}</button>`).join('')}
            <button type="button" class="keypad__key keypad__key--muted" data-clear>Limpar</button>
            <button type="button" class="keypad__key" data-digit="0">0</button>
            <button type="button" class="keypad__key keypad__key--muted" data-back aria-label="Apagar">${icon('delete', 34)}</button>
          </div>
        </section>

        <div class="display__center">
          <section class="display__result" data-testid="display-result" aria-live="polite"></section>
          <section class="display__recent" aria-label="Últimos 5 minutos de entrada">
            <h2>${icon('history', 20)} Últimos 5 minutos</h2>
            <ol class="display__recent-list" data-testid="recent-entries"></ol>
          </section>
        </div>

        <aside class="display__side">
          <div class="display__notice" data-testid="display-notice"></div>
          <div class="display__qr">
            <img src="./assets/qrcode.svg" alt="QR code para abrir ${APP_URL}" width="220" height="220" />
            <div>
              <strong>${icon('smartphone', 22)} Consulte no celular</strong>
              <span>Aponte a câmera para o QR code</span>
            </div>
          </div>
        </aside>
      </main>

      <footer class="display__footer">
        <p class="display__signature" data-testid="signature">Desenvolvido pelo <strong>Time de Desenvolvimento de Novos Projetos</strong></p>
        ${brandLogos()}
      </footer>
    </div>`;

  const root = /** @type {HTMLElement} */ (container.querySelector('.display'));
  const $ = (/** @type {string} */ sel) => /** @type {HTMLElement} */ (root.querySelector(sel));
  const clockEl = $('.display__time');
  const valueEl = $('.display__value');
  const msgEl = $('.display__msg');
  const resultEl = $('.display__result');
  const noticeEl = $('.display__notice');
  const recentEl = $('.display__recent-list');
  const nowBtn = $('[data-now]');
  const fsBtn = $('[data-fullscreen]');
  startBrandVideo(root);

  let digits = '';
  /** @type {string} minuto exibido no modo "hora atual" (re-renderiza só quando muda) */
  let liveMinute = '';
  /** @type {string | null} hora usada pelo botão "Agora" quando ajustada (ex.: 06:57 → 07:00) */
  let nowNote = null;
  let idleTimer = 0;
  /** @type {string} */
  let lastPhaseKey = '';

  /**
   * Sem nada digitado, o campo mostra a hora atual ("modo ao vivo"): dentro da janela já calcula a saída
   * (06:55–06:59 conta como 07:00); depois do limite a chegada para no limite (08:30) com a saída fixa; antes de 06:55 só a hora.
   * Com dígitos: "742" → "07:42" quando já é um horário válido; senão máscara parcial.
   * @returns {{ shown: string, live?: boolean, fixedExit?: string, note?: string | null,
   *   result: ReturnType<typeof validateEntry> | null }}
   */
  function evaluate() {
    if (!digits) {
      const now = new Date();
      const shown = clockLabel(now);
      const state = displayState(now, entryWindow);
      if (state.phase === 'open') {
        const note = shown !== state.entry ? `Chegada às ${shown} conta como ${state.entry}` : null;
        return { shown, live: true, note, result: { valid: true, value: state.entry } };
      }
      if (state.phase === 'closed') return { shown: entryWindow.maximumEntry, fixedExit: state.lastExit, result: null };
      return { shown, live: true, result: null };
    }
    const masked = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
    if (digits.length < 3) return { shown: masked, result: null };
    const result = validateEntry(digits, entryWindow);
    if (result.valid) return { shown: result.value, result };
    // Com 3 dígitos ainda pode estar no meio da digitação (ex.: "074" → "0742"): só acusa erro com 4.
    return { shown: masked, result: digits.length === 4 ? result : null };
  }

  function render() {
    const { shown, live = false, fixedExit, note = nowNote, result } = evaluate();
    renderRecent(result?.valid ? result.value : null);
    liveMinute = clockEl.textContent ?? '';
    valueEl.textContent = shown;
    valueEl.classList.toggle('is-live', live);
    const error = result && !result.valid ? result.error : '';
    valueEl.classList.toggle('is-invalid', Boolean(error));
    msgEl.classList.toggle('is-error', Boolean(error));
    const hint = live
      ? 'Hora atual · chegou antes? Digite abaixo'
      : fixedExit
        ? 'Chegou antes? Digite abaixo'
        : `Entradas de ${entryWindow.minimumEntry} a ${entryWindow.maximumEntry}`;
    msgEl.textContent = error || hint;

    if (fixedExit) {
      resultEl.classList.remove('is-empty');
      resultEl.innerHTML = `
        <span class="display__result-label">Sua saída</span>
        <strong class="display__result-time is-fixed" data-testid="display-exit">${fixedExit}</strong>
        <span class="display__result-detail">Após ${entryWindow.maximumEntry}, vale o horário fixo de saída</span>`;
    } else if (result?.valid) {
      resultEl.classList.remove('is-empty');
      resultEl.innerHTML = `
        <span class="display__result-label">Sua saída</span>
        <strong class="display__result-time" data-testid="display-exit">${calculateExit(result.value)}</strong>
        <span class="display__result-detail">Entrada ${result.value} + ${formatDuration(RULES.dailyWorkMinutes)} de jornada + ${formatDuration(RULES.breakMinutes)} de intervalo</span>
        ${note ? `<span class="display__result-note">${note}</span>` : ''}`;
    } else {
      resultEl.classList.add('is-empty');
      resultEl.innerHTML = `${icon('clock', 64)}<p>Informe a hora de chegada<br />para ver o horário de saída.</p>`;
    }
  }

  /** Faixa com as entradas dos últimos 5 minutos e a saída de cada uma. @param {string | null} selected */
  function renderRecent(selected) {
    recentEl.innerHTML = recentEntries(new Date(), entryWindow)
      .map(
        (r) => `<li class="${r.entry === selected ? 'is-current' : ''}">
          <span>${r.entry}</span>${icon('arrow-right', 18)}<strong>${r.exit}</strong></li>`,
      )
      .join('');
  }

  function scheduleIdleReset() {
    clearTimeout(idleTimer);
    if (digits) idleTimer = window.setTimeout(() => setDigits(''), IDLE_RESET_MS);
  }

  /** @param {string} value */
  function setDigits(value, note = /** @type {string | null} */ (null)) {
    digits = value.replace(/\D/g, '').slice(0, 4);
    nowNote = note;
    render();
    scheduleIdleReset();
  }

  function tick() {
    const now = new Date();
    updateClock(root, now);
    if (liveMinute !== clockEl.textContent) render();

    const state = displayState(now, entryWindow);
    const key = state.phase === 'open' ? `open-${state.entry}` : state.phase;
    if (key === lastPhaseKey) return;
    lastPhaseKey = key;

    nowBtn.hidden = state.phase !== 'open';
    root.dataset.phase = state.phase;
    noticeEl.innerHTML = entryNotice(state, entryWindow);
  }

  function onNow() {
    const state = displayState(new Date(), entryWindow);
    if (state.phase !== 'open') return;
    const real = clockEl.textContent ?? '';
    setDigits(state.entry, real !== state.entry ? `Chegada às ${real} conta como ${state.entry}` : null);
  }

  // ---- Interação ----
  root.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    const digit = target.closest('[data-digit]');
    if (digit) setDigits(digits.length >= 4 ? /** @type {string} */ (digit.getAttribute('data-digit')) : digits + digit.getAttribute('data-digit'));
    else if (target.closest('[data-back]')) setDigits(digits.slice(0, -1));
    else if (target.closest('[data-clear]')) setDigits('');
    else if (target.closest('[data-now]')) onNow();
    else if (target.closest('[data-fullscreen]')) void toggleFullscreen();
  });

  /** Teclado físico também funciona (números, Backspace, Esc). @param {KeyboardEvent} e */
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^\d$/.test(e.key)) setDigits(digits.length >= 4 ? e.key : digits + e.key);
    else if (e.key === 'Backspace') setDigits(digits.slice(0, -1));
    else if (e.key === 'Escape' || e.key === 'Delete') setDigits('');
    else return;
    e.preventDefault();
  }

  // ---- Tela cheia e tela sempre ligada ----
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      /* navegador recusou (ex.: sem gesto do usuário) */
    }
  }
  function syncFullscreenButton() {
    const full = Boolean(document.fullscreenElement);
    fsBtn.innerHTML = icon(full ? 'minimize' : 'maximize', 26);
    fsBtn.setAttribute('aria-label', full ? 'Sair da tela cheia' : 'Tela cheia');
  }
  /** Primeiro toque no painel já entra em tela cheia (navegadores exigem um gesto). */
  function enterFullscreenOnce(/** @type {Event} */ e) {
    if (document.fullscreenElement || /** @type {HTMLElement} */ (e.target).closest('[data-fullscreen]')) return;
    void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  }

  /** @type {WakeLockSentinel | null} */
  let wakeLock = null;
  async function keepAwake() {
    if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
    } catch {
      wakeLock = null;
    }
  }

  document.addEventListener('keydown', onKey);
  document.addEventListener('fullscreenchange', syncFullscreenButton);
  document.addEventListener('visibilitychange', keepAwake);
  root.addEventListener('pointerdown', enterFullscreenOnce, { once: true });
  void keepAwake();

  tick();
  render();
  // Alinha o relógio à virada de cada segundo.
  let ticker = 0;
  const startClock = window.setTimeout(() => {
    tick();
    ticker = window.setInterval(tick, 1000);
  }, 1000 - (Date.now() % 1000));

  return () => {
    clearTimeout(startClock);
    clearInterval(ticker);
    clearTimeout(idleTimer);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('fullscreenchange', syncFullscreenButton);
    document.removeEventListener('visibilitychange', keepAwake);
    void wakeLock?.release().catch(() => {});
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  };
}
