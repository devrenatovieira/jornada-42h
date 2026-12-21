/** Dashboard: saudação, resumo da jornada, consulta da saída e últimas consultas. */
import { RULES, STAY_MINUTES, calculateExit, exitDate, formatCountdown, formatDuration, formatDateBR, toISODate } from '../core/calculations.js';
import { getProfile } from '../database/usersRepository.js';
import { saveQuery, listHistory } from '../database/historyRepository.js';
import { getEntryWindow } from '../database/settingsRepository.js';
import { validateEntry } from '../core/validation.js';
import { icon, escapeHtml, copyText } from '../ui/dom.js';
import { createEntryPicker } from '../ui/entry-picker.js';
import { toast, errorMessage } from '../ui/toast.js';
import { reminderStatus, enableReminders, disableReminders, scheduleExitReminders } from '../services/reminders.js';

/** Tempo sem alterações até a consulta ir para o histórico. */
const SAVE_DELAY_MS = 1200;

/** @type {import('../router.js').Route['render']} */
export async function renderDashboard(container) {
  const [profile, recent, entryWindow] = await Promise.all([getProfile(), listHistory(5), getEntryWindow()]);
  const firstName = profile?.name?.split(' ')[0];

  container.innerHTML = `
    <header class="page-header">
      <h1 data-testid="greeting">${firstName ? `Olá, ${escapeHtml(firstName)}!` : 'Olá! Bem-vindo ao Zire Timer.'}</h1>
      <p>Informe seu horário de entrada para ver a saída prevista.</p>
    </header>

    <ul class="summary" aria-label="Resumo da jornada">
      <li>${icon('briefcase')}<span>Jornada diária</span><strong>${formatDuration(RULES.dailyWorkMinutes)}</strong></li>
      <li>${icon('coffee')}<span>Intervalo</span><strong>${formatDuration(RULES.breakMinutes)}</strong></li>
      <li>${icon('calendar-days')}<span>Jornada semanal</span><strong>${RULES.weeklyHours}h</strong></li>
    </ul>

    <section class="card consult" aria-label="Consultar horário de saída">
      <div class="consult__picker"></div>
      <div class="consult__result" data-testid="result" aria-live="polite"></div>
    </section>

    <section class="card reminders" data-testid="reminders" aria-live="polite"></section>

    <section class="card">
      <div class="card__header">
        <h2>Últimas consultas</h2>
        <a href="#/historico" class="link">Ver histórico ${icon('arrow-right', 16)}</a>
      </div>
      <div data-recent></div>
    </section>`;

  const resultBox = /** @type {HTMLElement} */ (container.querySelector('.consult__result'));
  const recentBox = /** @type {HTMLElement} */ (container.querySelector('[data-recent]'));
  const remindersBox = /** @type {HTMLElement} */ (container.querySelector('.reminders'));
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

  /** Atualiza o timer; calcula pelo relógio, então não atrasa com a aba em segundo plano. */
  function tick() {
    const box = resultBox.querySelector('[data-testid="countdown"]');
    if (!box || !countdownEnd) return;
    const left = countdownEnd.getTime() - Date.now();
    const value = /** @type {HTMLElement} */ (box.querySelector('strong'));
    value.textContent = left > 0 ? formatCountdown(left) : 'Turno finalizado';
    /** @type {HTMLElement} */ (box.querySelector('span')).hidden = left <= 0;
    if (left <= 0 && countdownRunning) toast('Fim do turno! Bata o ponto de saída.', 'info');
    countdownRunning = left > 0;
  }

  function renderResult() {
    countdownRunning = false;
    countdownEnd = current ? exitDate(current, new Date()) : null;
    if (!current) {
      resultBox.innerHTML = `<div class="exit exit--empty">${icon('clock', 28)}<p>A saída prevista aparece aqui.</p></div>`;
      return;
    }
    resultBox.innerHTML = `
      <div class="exit">
        <span class="exit__label">Saída prevista</span>
        <strong class="exit__time" data-testid="result-exit">${calculateExit(current)}</strong>
        <span class="exit__detail">${current} + ${formatDuration(RULES.dailyWorkMinutes)} de jornada + ${formatDuration(RULES.breakMinutes)} de intervalo (${formatDuration(STAY_MINUTES)})</span>
        <div class="exit__countdown" role="timer" aria-live="off" data-testid="countdown"><span>Faltam para o fim do turno</span><strong></strong></div>
        <button type="button" class="btn btn--on-dark" data-copy>${icon('copy', 16)} Copiar</button>
      </div>`;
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

  /** Agenda os avisos da saída de hoje (só se os lembretes estiverem ativos). @param {string} entry */
  async function remind(entry) {
    try {
      const scheduled = await scheduleExitReminders(entry);
      if (scheduled) {
        remindedExit = scheduled.exitLabel;
        renderReminders();
      }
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
  container.querySelector('.consult__picker')?.append(picker.element);
  renderRecent(recent);
  renderReminders();
  remindersBox.addEventListener('click', async (e) => {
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
  setTimeout(() => picker.focus(), 50);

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

  const countdown = window.setInterval(tick, 1000);
  // Ao sair da página, para o timer e salva a consulta pendente.
  return () => {
    clearInterval(countdown);
    void persist();
  };
}
