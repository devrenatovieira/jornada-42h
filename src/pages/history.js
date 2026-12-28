/** Histórico de consultas: data, entrada e saída prevista, com exclusão. */
import { formatDateBR } from '../core/calculations.js';
import { listHistory, deleteQuery } from '../database/historyRepository.js';
import { syncWidget } from '../services/widget.js';
import { icon, formatClock } from '../ui/dom.js';
import { toast, errorMessage } from '../ui/toast.js';

/** @type {import('../router.js').Route['render']} */
export async function renderHistory(container) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Histórico</h1>
      <p>Suas consultas ficam salvas neste dispositivo.</p>
    </header>
    <section class="card" data-list></section>`;
  const box = /** @type {HTMLElement} */ (container.querySelector('[data-list]'));

  async function load() {
    const items = await listHistory();
    box.innerHTML = items.length
      ? `<table class="table" data-testid="history-table">
          <thead><tr><th scope="col">Data</th><th scope="col">Entrada</th><th scope="col">Saída prevista</th><th scope="col"><span class="sr-only">Excluir</span></th></tr></thead>
          <tbody>${items
            .map(
              (q) => `<tr data-id="${q.id}">
                <td>${formatDateBR(q.date)}<small class="muted"> ${formatClock(q.createdAt)}</small></td>
                <td><strong>${q.entry}</strong></td>
                <td><span class="pill">${q.exit}</span></td>
                <td class="table__action"><button type="button" class="icon-btn icon-btn--danger" data-delete aria-label="Excluir consulta de ${formatDateBR(q.date)} ${q.entry}" title="Excluir">${icon('trash-2', 17)}</button></td>
              </tr>`,
            )
            .join('')}</tbody>
        </table>
        <p class="muted small">${items.length} ${items.length === 1 ? 'consulta' : 'consultas'}</p>`
      : `<div class="empty">${icon('history', 28)}<p>Nenhuma consulta salva ainda.</p><a href="#/dashboard" class="btn btn--primary">Consultar horário</a></div>`;
  }

  box.addEventListener('click', async (e) => {
    const row = /** @type {HTMLElement} */ (e.target).closest('[data-delete]')?.closest('tr');
    if (!row) return;
    try {
      await deleteQuery(/** @type {string} */ (row.getAttribute('data-id')));
      toast('Consulta excluída.');
      await load();
      await syncWidget();
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });

  await load();
}
