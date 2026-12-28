/**
 * Início: mesmo visual do painel, para uso pessoal. A chegada fica fixa no horário informado
 * (não acompanha o relógio, como no painel), com timer, lembretes e últimas consultas.
 * No modo PC, fica só o essencial: saída com o timer, limite de entrada e últimos horários.
 * No modo celular, a saída e a chegada cabem na primeira tela, sem o menu; o resto fica logo abaixo.
 */
import { RULES, calculateExit, displayState, exitDate, formatDuration, formatDateBR, pontoTime, toISODate } from '../core/calculations.js';
import { getProfile } from '../database/usersRepository.js';
import { saveQuery, listHistory } from '../database/historyRepository.js';
import { getClockOffset, getEntryWindow } from '../database/settingsRepository.js';
import { validateEntry } from '../core/validation.js';
import { icon, escapeHtml, copyText, isTouch } from '../ui/dom.js';
import { createEntryPicker } from '../ui/entry-picker.js';
import { brandLogos, brandVideo, clock, entryNotice, startBrandVideo, updateClock } from '../ui/display-parts.js';
import { countdownRing, updateCountdownRing } from '../ui/countdown-ring.js';
import { skyWindow, updateSkyWindow } from '../ui/sky-window.js';
import { bindFullscreen, fullscreenButton } from '../ui/fullscreen.js';
import { toast, errorMessage } from '../ui/toast.js';
import { canInstall, onInstallChange, promptInstall } from '../services/install.js';
import { reminderStatus, enableReminders, disableReminders, scheduleExitReminders } from '../services/reminders.js';

/** Tempo sem alterações até a consulta ir para o histórico. */
const SAVE_DELAY_MS = 1200;
/** Da entrada à saída (jornada + intervalo): o círculo do timer cheio. */
const SHIFT_MS = (RULES.dailyWorkMinutes + RULES.breakMinutes) * 60_000;

/** @typedef {'home' | 'pc' | 'phone'} DashboardMode */

/** @param {HTMLElement} container @param {DashboardMode} [mode] */
export async function renderDashboard(container, mode = 'home') {
  const pc = mode === 'pc';
  const phone = mode === 'phone';
  const [profile, recent, entryWindow, clockOffset] = await Promise.all([getProfile(), listHistory(5), getEntryWindow(), getClockOffset()]);
  /** Os horários da tela são os do relógio do ponto; as datas do histórico, as do aparelho. */
  const pontoNow = () => pontoTime(clockOffset);
  const firstName = profile?.name?.split(' ')[0];

  const nowButton = '<button type="button" class="display__now" data-now data-testid="now-button" hidden></button>';
  const recentPanel = `
          <section class="home__panel home__recent">
            <div class="card__header">
              <h2>Últimas consultas</h2>
              <a href="#/historico" class="link">Ver histórico ${icon('arrow-right', 16)}</a>
            </div>
            <div data-recent></div>
          </section>`;

  const entryPanel = `
        <section class="home__panel home__entry" aria-label="Horário de chegada">
          <div class="home__picker"></div>
          ${nowButton}
        </section>`;
  const resultPanel = '<section class="display__result" data-testid="result" aria-live="polite"></section>';
  const remindersPanel = '<section class="home__panel reminders" data-testid="reminders" aria-live="polite"></section>';
  const installPanel = `
          <section class="home__panel home__install" data-testid="install" hidden>
            <div class="reminders__text">
              <h2>${icon('smartphone', 18)} Instalar no celular</h2>
              <p class="muted">Abra o Zire Timer direto da tela inicial, mesmo sem internet.</p>
            </div>
            <button type="button" class="btn btn--primary" data-install>${icon('download', 16)} Instalar</button>
          </section>`;

  const header = `
      <header class="home__header">
        ${phone ? `<a href="#/dashboard" class="home__back" aria-label="Voltar ao Início">${icon('arrow-left', 22)}</a>` : ''}
        <div class="display__brand">
          ${brandVideo()}
          <div>
            <h1 data-testid="greeting">${firstName ? `Olá, ${escapeHtml(firstName)}!` : 'Olá!<span class="home__welcome"> Bem-vindo ao Zire Timer.</span>'}</h1>
            <p>${pc ? 'Acompanhe seu horário de saída.' : 'Informe sua chegada para ver o horário de saída.'}</p>
          </div>
        </div>
        ${clock('home-clock')}
        ${phone ? '' : fullscreenButton()}
      </header>`;

  // No modo celular o cabeçalho entra no bloco da primeira tela, que tem a altura exata do aparelho.
  container.innerHTML = `
    <div class="home${mode === 'home' ? '' : ` home--${mode}`}">
      ${phone ? '' : header}
      <div class="home__main">
        ${mode === 'home' ? entryPanel : ''}
        <div class="home__center">
          ${phone ? header : ''}
          ${resultPanel}
          ${{ home: recentPanel, pc: nowButton, phone: entryPanel }[mode]}
        </div>

        <aside class="home__side">
          <div class="display__notice" data-testid="home-notice"></div>
          ${
            mode !== 'home'
              ? `${phone ? remindersPanel + installPanel : ''}${recentPanel}`
              : `<ul class="summary" aria-label="Resumo da jornada">
            <li>${icon('briefcase')}<span>Jornada diária</span><strong>${formatDuration(RULES.dailyWorkMinutes)}</strong></li>
            <li>${icon('coffee')}<span>Intervalo</span><strong>${formatDuration(RULES.breakMinutes)}</strong></li>
            <li>${icon('calendar-days')}<span>Jornada semanal</span><strong>${RULES.weeklyHours}h</strong></li>
          </ul>
          ${remindersPanel}`
          }
        </aside>
      </div>

      <footer class="display__footer">
        <p class="display__signature">Desenvolvido pelo <strong>Time de Desenvolvimento de Novos Projetos</strong></p>
        ${brandLogos()}
      </footer>
    </div>`;

  const root = /** @type {HTMLElement} */ (container.querySelector('.home'));
  const nowBtn = /** @type {HTMLButtonElement} */ (root.querySelector('[data-now]'));
  const noticeBox = /** @type {HTMLElement} */ (root.querySelector('.display__notice'));
  startBrandVideo(root);
  const unbindFullscreen = bindFullscreen(root);
  const resultBox = /** @type {HTMLElement} */ (container.querySelector('.display__result'));
  const recentBox = /** @type {HTMLElement} */ (container.querySelector('[data-recent]'));
  const remindersBox = /** @type {HTMLElement | null} */ (container.querySelector('.reminders'));
  /** @type {string | null} saída com lembretes agendados nesta visita */
  let remindedExit = null;
  /** @type {string | null} */
  let current = null;
  /** @type {string | null} última entrada enviada hoje ao histórico (não salva de novo sem alteração) */
  let lastSaved = recent[0]?.date === toISODate(new Date()) ? recent[0].entry : null;
  let timer = 0;
  /** @type {Date | null} instante da saída contado pelo timer regressivo */
  let countdownEnd = null;
  let countdownRunning = false;
  /** Gravações em fila: consultas confirmadas em sequência rápida não se perdem nem se embaralham. */
  let queue = Promise.resolve();

  /** "Cheguei agora": some fora da janela; com a chegada informada, vira a confirmação dela. */
  function renderNow() {
    nowBtn.hidden = displayState(pontoNow(), entryWindow).phase !== 'open' || (mode !== 'home' && Boolean(current));
    nowBtn.disabled = Boolean(current);
    const html = current ? `${icon('circle-check', 34)}<span>Chegada às ${current}</span>` : `${icon('clock', 34)}<span>Cheguei agora</span>`;
    if (nowBtn.dataset.entry !== (current ?? '')) {
      nowBtn.dataset.entry = current ?? '';
      nowBtn.innerHTML = html;
    }
  }

  let today = toISODate(new Date());
  /** Tela aberta de um dia para o outro: a chegada de ontem não vale mais. */
  async function startNewDay() {
    today = toISODate(new Date());
    await persist();
    lastSaved = null;
    remindedExit = null;
    picker.setValue('');
    renderReminders();
    renderRecent(await listHistory(5));
  }

  /** Relógio do cabeçalho e aviso da janela de entrada (não mexe na chegada informada). */
  function tickClock() {
    const now = pontoNow();
    updateClock(root, now, clockOffset);
    updateSkyWindow(root, now);
    if (toISODate(new Date()) !== today) void startNewDay();
    const state = displayState(now, entryWindow);
    if (root.dataset.phase === state.phase) return;
    root.dataset.phase = state.phase;
    noticeBox.innerHTML = entryNotice(state, entryWindow);
    renderNow();
  }

  /** Atualiza o timer; calcula pelo relógio, então não atrasa com a aba em segundo plano. */
  function tick() {
    const ring = /** @type {HTMLElement | null} */ (resultBox.querySelector('.ring'));
    if (!ring || !countdownEnd) return;
    const now = pontoNow();
    const left = countdownEnd.getTime() - now.getTime();
    updateCountdownRing(ring, { now, end: countdownEnd, totalMs: SHIFT_MS });
    if (left <= 0 && countdownRunning) toast('Fim do turno! Bata o ponto de saída.', 'info');
    countdownRunning = left > 0;
  }

  function renderResult() {
    countdownRunning = false;
    countdownEnd = current ? exitDate(current, pontoNow()) : null;
    resultBox.classList.toggle('is-empty', !current);
    renderNow();
    if (!current) {
      resultBox.innerHTML = `<div class="home__window">${skyWindow()}</div><p>Informe a hora de chegada<br />para ver o horário de saída.</p>${pc ? '<a href="#/dashboard" class="btn btn--on-dark">Informar chegada</a>' : ''}`;
      updateSkyWindow(resultBox, new Date());
      return;
    }
    resultBox.innerHTML = `
      <div class="home__exit">
        <span class="display__result-label">Sua saída</span>
        <strong class="display__result-time" data-testid="result-exit">${calculateExit(current)}</strong>
      </div>
      ${countdownRing()}
      <span class="display__result-detail">Entrada ${current} + ${formatDuration(RULES.dailyWorkMinutes)} de jornada + ${formatDuration(RULES.breakMinutes)} de intervalo</span>
      <button type="button" class="btn btn--on-dark" data-copy>${icon('copy', 18)} Copiar</button>`;
    tick();
  }

  /** @param {import('../database/historyRepository.js').HistoryEntry[]} items */
  function renderRecent(items) {
    const today = toISODate(new Date());
    recentBox.innerHTML = items.length
      ? `<ul class="recent">${items
          .map(
            (q) => `<li><button type="button" class="recent__item" data-entry="${q.entry}">
              <span class="recent__date">${q.date === today ? 'Hoje' : formatDateBR(q.date).slice(0, 5)}</span>
              <span class="recent__times">${q.entry} ${icon('arrow-right', 14)} <strong>${q.exit}</strong></span>
            </button></li>`,
          )
          .join('')}</ul>`
      : `<p class="muted">Nenhuma consulta ainda. As consultas são salvas automaticamente.</p>`;
  }

  function renderReminders() {
    if (!remindersBox) return;
    const status = reminderStatus();
    const text = {
      on: remindedExit
        ? `Você será avisado 10, 5, 2 e 1 minuto antes e na hora da saída das <strong>${remindedExit}</strong>, mesmo com o site fechado.`
        : 'Ativos: ao consultar seu horário, você recebe avisos 10, 5, 2 e 1 minuto antes e na hora da saída, mesmo com o site fechado.',
      off: 'Receba uma notificação 10, 5, 2 e 1 minuto antes e na hora de bater o ponto de saída, mesmo com o site fechado.',
      denied: 'As notificações estão bloqueadas neste navegador. Libere nas configurações do site para receber os avisos.',
      'ios-install': 'No iPhone, toque em Compartilhar → <strong>Adicionar à Tela de Início</strong> e abra o app por lá para receber os avisos.',
      unsupported: 'Este navegador não permite notificações de lembrete.',
    }[status];
    const action =
      status === 'on'
        ? `<button type="button" class="btn btn--ghost" data-reminders="off">${icon('bell-off', 16)} Desativar</button>`
        : status === 'off'
          ? `<button type="button" class="btn btn--primary" data-reminders="on">${icon('bell', 16)} Avisar na saída</button>`
          : '';
    remindersBox.innerHTML = `
      <div class="reminders__text">
        <h2>${icon(status === 'on' ? 'bell-ring' : 'bell', 18)} Lembretes de saída</h2>
        <p class="muted">${text}</p>
      </div>
      ${action}`;
  }

  /** Agenda os avisos da saída de hoje (só se os lembretes estiverem ativos e ainda não agendados). @param {string} entry */
  async function remind(entry) {
    if (!navigator.onLine) return; // retoma no evento "online"
    try {
      const scheduled = await scheduleExitReminders(entry);
      remindedExit = scheduled?.exitLabel ?? null;
      renderReminders();
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  }

  /** Salva a consulta atual no histórico (Enter, toque numa consulta recente ou após SAVE_DELAY_MS). */
  function persist(entry = current) {
    clearTimeout(timer);
    if (!entry || entry === lastSaved) return queue;
    lastSaved = entry;
    queue = queue.then(async () => {
      try {
        await saveQuery(entry);
        renderRecent(await listHistory(5));
        void remind(entry);
      } catch (error) {
        lastSaved = null;
        toast(errorMessage(error), 'error');
      }
    });
    return queue;
  }

  // Pré-preenche com a consulta de hoje (a de outro dia daria uma contagem errada), se couber na janela atual.
  const prefill = lastSaved && validateEntry(lastSaved, entryWindow).valid ? lastSaved : '';
  const picker = createEntryPicker({
    value: prefill,
    entryWindow,
    onChange(result) {
      current = result.valid ? result.value : null;
      renderResult();
      clearTimeout(timer);
      if (current) timer = window.setTimeout(() => persist(), SAVE_DELAY_MS);
    },
    onSubmit: () => persist(),
  });
  container.querySelector('.home__picker')?.append(picker.element);
  tickClock();
  renderRecent(recent);
  renderReminders();
  // Agendamento que falhou antes (sem rede, inscrição trocada) é refeito ao abrir ou ao voltar a conexão.
  const resumeReminders = () => {
    if (lastSaved) void remind(lastSaved);
  };
  resumeReminders();
  window.addEventListener('online', resumeReminders);
  nowBtn.addEventListener('click', () => {
    const state = displayState(pontoNow(), entryWindow);
    if (state.phase !== 'open') return;
    picker.setValue(state.entry);
    void persist();
  });
  remindersBox?.addEventListener('click', async (e) => {
    const button = /** @type {HTMLButtonElement | null} */ (/** @type {HTMLElement} */ (e.target).closest('[data-reminders]'));
    if (!button) return;
    button.disabled = true;
    try {
      if (button.dataset.reminders === 'on') {
        const status = await enableReminders();
        if (status === 'on' && current) await remind(current);
        else if (status === 'on') toast('Lembretes ativados.', 'success');
      } else {
        await disableReminders();
        remindedExit = null;
        toast('Lembretes desativados.', 'success');
      }
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
    renderReminders();
  });
  // No toque, focar abriria o teclado do aparelho por cima da saída.
  if (mode === 'home' && !isTouch()) setTimeout(() => picker.focus(), 50);

  const installBox = /** @type {HTMLElement | null} */ (container.querySelector('.home__install'));
  const renderInstall = () => {
    if (installBox) installBox.hidden = !canInstall();
  };
  renderInstall();
  const unbindInstall = onInstallChange(renderInstall);
  installBox?.querySelector('[data-install]')?.addEventListener('click', () => void promptInstall());

  resultBox.addEventListener('click', async (e) => {
    if (!current || !(/** @type {HTMLElement} */ (e.target).closest('[data-copy]'))) return;
    const ok = await copyText(`Entrada ${current} → Saída ${calculateExit(current)}`);
    toast(ok ? 'Horário copiado.' : 'Não foi possível copiar.', ok ? 'success' : 'error');
  });
  recentBox.addEventListener('click', (e) => {
    const item = /** @type {HTMLElement} */ (e.target).closest('[data-entry]');
    if (!item) return;
    picker.setValue(/** @type {string} */ (item.getAttribute('data-entry')));
    void persist(); // ação explícita: salva na hora (volta ao topo como consulta de hoje)
  });

  const countdown = window.setInterval(() => {
    tickClock();
    tick();
  }, 1000);
  // Ao sair da página, para o timer e salva a consulta pendente.
  return () => {
    clearInterval(countdown);
    unbindFullscreen();
    unbindInstall();
    window.removeEventListener('online', resumeReminders);
    void persist();
  };
}
