/** Dashboard: saudação, resumo da jornada, consulta da saída e últimas consultas. */
import { RULES, STAY_MINUTES, calculateExit, formatDuration, formatDateBR, toISODate } from '../core/calculations.js';
import { getProfile } from '../database/usersRepository.js';
import { saveQuery, listHistory } from '../database/historyRepository.js';
import { getEntryWindow } from '../database/settingsRepository.js';
import { validateEntry } from '../core/validation.js';
import { icon, escapeHtml, copyText } from '../ui/dom.js';
import { createEntryPicker } from '../ui/entry-picker.js';
import { toast, errorMessage } from '../ui/toast.js';

/** Tempo sem alterações até a consulta ir para o histórico. */
const SAVE_DELAY_MS = 1200;

/** @type {import('../router.js').Route['render']} */
export async function renderDashboard(container) {
  const [profile, recent, entryWindow] = await Promise.all([getProfile(), listHistory(5), getEntryWindow()]);
  const firstName = profile?.name?.split(' ')[0];

  container.innerHTML = `
    <header class="page-header">
      <h1 data-testid="greeting">${firstName ? `Olá, ${escapeHtml(firstName)}!` : 'Olá! Bem-vindo ao Jornada 42h.'}</h1>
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

    <section class="card">
      <div class="card__header">
        <h2>Últimas consultas</h2>
        <a href="#/historico" class="link">Ver histórico ${icon('arrow-right', 16)}</a>
      </div>
      <div data-recent></div>
    </section>`;

  const resultBox = /** @type {HTMLElement} */ (container.querySelector('.consult__result'));
  const recentBox = /** @type {HTMLElement} */ (container.querySelector('[data-recent]'));
  /** @type {string | null} */
  let current = null;
  /** @type {string | null} última entrada enviada ao histórico (não salva de novo sem alteração) */
  let lastSaved = recent[0]?.entry ?? null;
  let timer = 0;
  /** Gravações em fila: consultas confirmadas em sequência rápida não se perdem nem se embaralham. */
  let queue = Promise.resolve();

  function renderResult() {
    if (!current) {
      resultBox.innerHTML = `<div class="exit exit--empty">${icon('clock', 28)}<p>A saída prevista aparece aqui.</p></div>`;
      return;
    }
    resultBox.innerHTML = `
      <div class="exit">
        <span class="exit__label">Saída prevista</span>
        <strong class="exit__time" data-testid="result-exit">${calculateExit(current)}</strong>
        <span class="exit__detail">${current} + ${formatDuration(RULES.dailyWorkMinutes)} de jornada + ${formatDuration(RULES.breakMinutes)} de intervalo (${formatDuration(STAY_MINUTES)})</span>
        <button type="button" class="btn btn--on-dark" data-copy>${icon('copy', 16)} Copiar</button>
      </div>`;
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

  /** Salva a consulta atual no histórico (Enter, toque numa consulta recente ou após SAVE_DELAY_MS). */
  function persist(entry = current) {
    clearTimeout(timer);
    if (!entry || entry === lastSaved) return queue;
    lastSaved = entry;
    queue = queue.then(async () => {
      try {
        await saveQuery(entry);
        renderRecent(await listHistory(5));
      } catch (error) {
        lastSaved = null;
        toast(errorMessage(error), 'error');
      }
    });
    return queue;
  }

  // Pré-preenche com a última consulta só se ela couber na janela atual.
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

  // Ao sair da página, salva a consulta pendente.
  return () => void persist();
}
