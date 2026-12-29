/**
 * Início: mesmo visual do painel, para uso pessoal. A chegada fica fixa no horário informado
 * (não acompanha o relógio, como no painel), com timer, lembretes e últimas consultas.
 * No modo PC, fica só o essencial: saída com o timer, limite de entrada e últimos horários.
 * No modo celular, só o contador regressivo em tela cheia; a chegada é informada no Início.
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
import { bindFullscreen, fullscreenButton, keepFullscreen } from '../ui/fullscreen.js';
import { toast, errorMessage } from '../ui/toast.js';
import { APK_VERSION, androidApp, apkUpdateUrl, syncWidget } from '../services/widget.js';
import { reminderStatus, enableReminders, disableReminders, isIOS, isStandalone, scheduleExitReminders } from '../services/reminders.js';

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

  const resultPanel = '<section class="display__result" data-testid="result" aria-live="polite"></section>';

  /** O iPhone não permite tela cheia no navegador (sem botão), só pelo app instalado. */
  const installHint = () =>
    !document.fullscreenEnabled && isIOS() && !isStandalone()
      ? '<p class="home__hint">Para tela cheia no iPhone: Compartilhar → Adicionar à Tela de Início</p>'
      : '';

  const phoneLayout = () => `
    <div class="home home--phone">
      <h1 class="sr-only">Contagem para a saída</h1>
      ${fullscreenButton()}
      ${resultPanel}
      ${installHint()}
    </div>`;

  const fullLayout = () => `
    <div class="home${pc ? ' home--pc' : ''}">
      <header class="home__header">
        <div class="display__brand">
          ${brandVideo()}
          <div>
            <h1 data-testid="greeting">${firstName ? `Olá, ${escapeHtml(firstName)}!` : 'Olá!<span class="home__welcome"> Bem-vindo ao Zire Timer.</span>'}</h1>
            <p>${pc ? 'Acompanhe seu horário de saída.' : 'Informe sua chegada para ver o horário de saída.'}</p>
          </div>
        </div>
        ${clock('home-clock')}
        ${fullscreenButton()}
      </header>

      <div class="home__main">
        ${
          pc
            ? ''
            : `<section class="home__panel home__entry" aria-label="Horário de chegada">
          <div class="home__picker"></div>
          ${nowButton}
        </section>`
        }

        <div class="home__center">
          ${resultPanel}
          ${pc ? nowButton : recentPanel}
        </div>

        <aside class="home__side">
          <div class="display__notice" data-testid="home-notice"></div>
          ${
            pc
              ? recentPanel
              : `<ul class="summary" aria-label="Resumo da jornada">
            <li>${icon('briefcase')}<span>Jornada diária</span><strong>${formatDuration(RULES.dailyWorkMinutes)}</strong></li>
            <li>${icon('coffee')}<span>Intervalo</span><strong>${formatDuration(RULES.breakMinutes)}</strong></li>
            <li>${icon('calendar-days')}<span>Jornada semanal</span><strong>${RULES.weeklyHours}h</strong></li>
          </ul>
          <section class="home__panel reminders" data-testid="reminders" aria-live="polite"></section>`
          }
        </aside>
      </div>

      <footer class="display__footer">
        <p class="display__signature">Desenvolvido pelo <strong>Time de Desenvolvimento de Novos Projetos</strong></p>
        ${brandLogos()}
      </footer>
    </div>`;

  container.innerHTML = phone ? phoneLayout() : fullLayout();

  const root = /** @type {HTMLElement} */ (container.querySelector('.home'));
  const nowBtn = /** @type {HTMLButtonElement | null} */ (root.querySelector('[data-now]'));
  const noticeBox = /** @type {HTMLElement | null} */ (root.querySelector('.display__notice'));
  if (phone) keepFullscreen(root);
  else startBrandVideo(root);
  const unbindFullscreen = bindFullscreen(root);
  const resultBox = /** @type {HTMLElement} */ (container.querySelector('.display__result'));
  const recentBox = /** @type {HTMLElement | null} */ (container.querySelector('[data-recent]'));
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
    if (!nowBtn) return;
    nowBtn.hidden = displayState(pontoNow(), entryWindow).phase !== 'open' || (pc && Boolean(current));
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
    if (!phone) updateClock(root, now, clockOffset);
    updateSkyWindow(root, now);
    if (toISODate(new Date()) !== today) void startNewDay();
    const state = displayState(now, entryWindow);
    if (root.dataset.phase === state.phase) return;
    root.dataset.phase = state.phase;
    if (noticeBox) noticeBox.innerHTML = entryNotice(state, entryWindow);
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
      resultBox.innerHTML = `<div class="home__window">${skyWindow()}</div><p>Informe a hora de chegada<br />para ver o horário de saída.</p>${mode === 'home' ? '' : '<a href="#/dashboard" class="btn btn--on-dark">Informar chegada</a>'}`;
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
    if (!recentBox) return;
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
    const place = androidApp() ? 'app' : 'site';
    const text = {
      on: remindedExit
        ? `Você será avisado 10, 5, 2 e 1 minuto antes e na hora da saída das <strong>${remindedExit}</strong>, mesmo com o ${place} fechado.`
        : `Ativos: ao consultar seu horário, você recebe avisos 10, 5, 2 e 1 minuto antes e na hora da saída, mesmo com o ${place} fechado.`,
      off: `Receba uma notificação 10, 5, 2 e 1 minuto antes e na hora de bater o ponto de saída, mesmo com o ${place} fechado.`,
      denied: androidApp()
        ? 'Falta permitir as notificações do Zire Timer para receber os avisos de saída.'
        : 'As notificações estão bloqueadas neste navegador. Libere nas configurações do site para receber os avisos.',
      'app-update': `Atualize o app para a versão ${APK_VERSION} para receber os avisos de saída.`,
      'ios-install': 'No iPhone, toque em Compartilhar → <strong>Adicionar à Tela de Início</strong> e abra o app por lá para receber os avisos.',
      unsupported: 'Este navegador não permite notificações de lembrete.',
    }[status];
    const action =
      status === 'on'
        ? `<button type="button" class="btn btn--ghost" data-reminders="off">${icon('bell-off', 16)} Desativar</button>`
        : status === 'off'
          ? `<button type="button" class="btn btn--primary" data-reminders="on">${icon('bell', 16)} Avisar na saída</button>`
          : status === 'denied' && androidApp()
            ? `<button type="button" class="btn btn--primary" data-reminders="on">${icon('bell', 16)} Permitir notificações</button>`
            : status === 'app-update'
              ? `<a class="btn btn--primary" href="${apkUpdateUrl()}">${icon('download', 16)} Baixar versão ${APK_VERSION}</a>`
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
    if (!navigator.onLine && !androidApp()) return; // retoma no evento "online"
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
        void syncWidget();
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
  const appRemindersChanged = () => {
    renderReminders();
    resumeReminders();
  };
  window.addEventListener('zire-reminders', appRemindersChanged);
  nowBtn?.addEventListener('click', () => {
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

  resultBox.addEventListener('click', async (e) => {
    if (!current || !(/** @type {HTMLElement} */ (e.target).closest('[data-copy]'))) return;
    const ok = await copyText(`Entrada ${current} → Saída ${calculateExit(current)}`);
    toast(ok ? 'Horário copiado.' : 'Não foi possível copiar.', ok ? 'success' : 'error');
  });
  recentBox?.addEventListener('click', (e) => {
    const item = /** @type {HTMLElement} */ (e.target).closest('[data-entry]');
    if (!item) return;
    picker.setValue(/** @type {string} */ (item.getAttribute('data-entry')));
    void persist(); // ação explícita: salva na hora (volta ao topo como consulta de hoje)
  });

  // Com a tela oculta não há o que desenhar; ao voltar, atualiza na hora.
  const update = () => {
    if (document.visibilityState !== 'visible') return;
    tickClock();
    tick();
  };
  const countdown = window.setInterval(update, 1000);
  document.addEventListener('visibilitychange', update);
  // Ao sair da página, para o timer e salva a consulta pendente.
  return () => {
    clearInterval(countdown);
    document.removeEventListener('visibilitychange', update);
    unbindFullscreen();
    window.removeEventListener('online', resumeReminders);
    window.removeEventListener('zire-reminders', appRemindersChanged);
    void persist();
  };
}
