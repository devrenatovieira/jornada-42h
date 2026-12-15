/** Configurações: nome, tema, exportação JSON e limpeza dos dados. */
import { getProfile, saveName } from '../database/usersRepository.js';
import { getTheme, saveTheme } from '../database/settingsRepository.js';
import { readAllStores, clearAllStores } from '../database/db.js';
import { buildBackup, backupFileName, downloadJson } from '../services/backup.js';
import { applyTheme, clearThemeCache } from '../services/theme.js';
import { icon, escapeHtml } from '../ui/dom.js';
import { confirmDialog } from '../ui/dialog.js';
import { toast, errorMessage } from '../ui/toast.js';

/** @type {import('../router.js').Route['render']} */
export async function renderSettings(container) {
  const [profile, theme] = await Promise.all([getProfile(), getTheme()]);
  const activeTheme = theme === 'system' ? document.documentElement.dataset.theme : theme;

  container.innerHTML = `
    <header class="page-header">
      <h1>Configurações</h1>
      <p>Seus dados ficam apenas neste navegador e dispositivo.</p>
    </header>

    <section class="card">
      <h2>Seu nome</h2>
      <form class="inline-form" data-testid="name-form">
        <label class="sr-only" for="name">Nome</label>
        <input id="name" name="name" maxlength="80" autocomplete="name" placeholder="Como quer ser chamado(a)" value="${escapeHtml(profile?.name ?? '')}" />
        <button type="submit" class="btn btn--primary">${icon('save', 16)} Salvar</button>
      </form>
    </section>

    <section class="card">
      <h2>Tema</h2>
      <div class="segmented" role="radiogroup" aria-label="Tema">
        <label><input type="radio" name="theme" value="light" ${activeTheme === 'light' ? 'checked' : ''} />${icon('sun', 16)} Claro</label>
        <label><input type="radio" name="theme" value="dark" ${activeTheme === 'dark' ? 'checked' : ''} />${icon('moon', 16)} Escuro</label>
      </div>
    </section>

    <section class="card">
      <h2>Dados</h2>
      <p class="muted">Exporte uma cópia em JSON antes de limpar o navegador ou trocar de aparelho.</p>
      <div class="actions">
        <button type="button" class="btn btn--ghost" data-export>${icon('download', 16)} Exportar dados (JSON)</button>
        <button type="button" class="btn btn--danger-ghost" data-clear>${icon('trash-2', 16)} Apagar todos os dados</button>
      </div>
      <p class="privacy">${icon('lock', 14)} Sem servidores, sem login, sem rastreamento.</p>
    </section>`;

  container.querySelector('form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const saved = await saveName(/** @type {HTMLInputElement} */ (container.querySelector('#name')).value);
      toast(saved.name ? `Nome salvo: ${saved.name}.` : 'Nome removido.');
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });

  container.querySelectorAll('input[name="theme"]').forEach((radio) =>
    radio.addEventListener('change', async () => {
      const value = /** @type {'light' | 'dark'} */ (/** @type {HTMLInputElement} */ (radio).value);
      applyTheme(value);
      try {
        await saveTheme(value);
      } catch (error) {
        toast(errorMessage(error), 'error');
      }
    }),
  );

  container.querySelector('[data-export]')?.addEventListener('click', async () => {
    try {
      const backup = buildBackup(await readAllStores());
      downloadJson(backup, backupFileName());
      toast(`Dados exportados (${backup.data.history.length} consultas).`);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });

  container.querySelector('[data-clear]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Apagar todos os dados?',
      message: 'Nome, histórico e configurações serão removidos deste dispositivo. Esta ação não pode ser desfeita.',
      confirmLabel: 'Apagar tudo',
    });
    if (!ok) return;
    try {
      await clearAllStores();
      clearThemeCache();
      applyTheme('system');
      toast('Todos os dados foram apagados.');
      await renderSettings(container);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });
}
