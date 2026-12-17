/** Tabela de horários: todas as entradas da janela configurada (padrão 07:00 a 08:30, 91), com pesquisa e cópia. */
import { generateScheduleTable } from '../core/calculations.js';
import { getEntryWindow } from '../database/settingsRepository.js';
import { normalizeTimeInput } from '../core/validation.js';
import { icon, copyText } from '../ui/dom.js';
import { toast } from '../ui/toast.js';

/** @type {import('../router.js').Route['render']} */
export async function renderTable(container) {
  const entryWindow = await getEntryWindow();
  const ROWS = generateScheduleTable(entryWindow);
  container.innerHTML = `
    <header class="page-header">
      <h1>Tabela de horários</h1>
      <p data-testid="table-range">${ROWS.length} entradas possíveis entre ${entryWindow.minimumEntry} e ${entryWindow.maximumEntry}, minuto a minuto.</p>
    </header>
    <section class="card">
      <label class="search">
        ${icon('search')}
        <span class="sr-only">Pesquisar horário</span>
        <input type="search" placeholder="Pesquisar entrada ou saída (ex.: 07:42 ou 17:06)" data-testid="table-search" />
      </label>
      <table class="table" data-testid="schedule-table">
        <thead><tr><th scope="col">Entrada</th><th scope="col">Saída prevista</th><th scope="col"><span class="sr-only">Copiar</span></th></tr></thead>
        <tbody></tbody>
      </table>
      <p class="muted small" data-testid="table-info" aria-live="polite"></p>
    </section>`;

  const tbody = /** @type {HTMLElement} */ (container.querySelector('tbody'));
  const info = /** @type {HTMLElement} */ (container.querySelector('[data-testid="table-info"]'));

  /** @param {string} query */
  function render(query) {
    const raw = query.trim();
    const normalized = normalizeTimeInput(raw);
    const list = raw ? ROWS.filter((r) => [r.entry, r.exit].some((t) => t.includes(raw) || t.includes(normalized))) : ROWS;
    tbody.innerHTML = list.length
      ? list
          .map(
            (r) => `<tr>
              <td><strong>${r.entry}</strong></td>
              <td><span class="pill">${r.exit}</span></td>
              <td class="table__action"><button type="button" class="icon-btn" data-copy="${r.entry}|${r.exit}" aria-label="Copiar ${r.entry} → ${r.exit}" title="Copiar">${icon('copy', 17)}</button></td>
            </tr>`,
          )
          .join('')
      : `<tr><td colspan="3" class="table__empty">Nenhum horário encontrado. A entrada vai de ${entryWindow.minimumEntry} a ${entryWindow.maximumEntry}.</td></tr>`;
    info.textContent = raw ? `${list.length} de ${ROWS.length} horários` : `${ROWS.length} horários`;
  }

  container.querySelector('input')?.addEventListener('input', (e) => render(/** @type {HTMLInputElement} */ (e.target).value));
  tbody.addEventListener('click', async (e) => {
    const button = /** @type {HTMLElement} */ (e.target).closest('[data-copy]');
    if (!button) return;
    const [entry, exit] = /** @type {string} */ (button.getAttribute('data-copy')).split('|');
    const ok = await copyText(`Entrada ${entry} → Saída ${exit}`);
    toast(ok ? `Copiado: ${entry} → ${exit}` : 'Não foi possível copiar.', ok ? 'success' : 'error');
  });
  render('');
}
