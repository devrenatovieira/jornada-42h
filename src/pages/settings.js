/** Configurações: nome, horário de entrada, relógio do ponto, tema, fundo, exportação JSON e limpeza dos dados. */
import { getProfile, saveName } from '../database/usersRepository.js';
import { listHistory } from '../database/historyRepository.js';
import { MAX_CLOCK_OFFSET, getClockOffset, getTheme, saveClockOffset, saveTheme, getEntryWindow, saveEntryWindow } from '../database/settingsRepository.js';
import { DEFAULT_WINDOW, LATEST_POSSIBLE_ENTRY, generateScheduleTable, pontoTime, toISODate } from '../core/calculations.js';
import { readAllStores, clearAllStores } from '../database/db.js';
import { buildBackup, backupFileName, downloadJson } from '../services/backup.js';
import { LIVE_BACKGROUND } from '../core/backgrounds.js';
import { applyBackground } from '../services/background.js';
import { scheduleExitReminders } from '../services/reminders.js';
import { applyTheme, clearThemeCache } from '../services/theme.js';
import { APK_URL, APK_VERSION, androidApp, apkUpdateUrl, appOutdated, canGetAndroidApp, syncWidget } from '../services/widget.js';
import { icon, escapeHtml } from '../ui/dom.js';
import { mountBackgroundPicker } from '../ui/background-picker.js';
import { confirmDialog } from '../ui/dialog.js';
import { toast, errorMessage } from '../ui/toast.js';

/** Só no Android: baixar o app ou, já dentro dele, colocar o widget na tela inicial. */
function widgetCard() {
  if (androidApp()) {
    return `<section class="card" data-testid="widget-card">
      <h2>Widget na tela inicial</h2>
      <p class="muted">Mostra quanto falta para a saída sem abrir o app. A chegada informada no Início aparece lá, e o botão “Cheguei agora” do widget aparece aqui.</p>
      <div class="actions"><button type="button" class="btn btn--primary" data-add-widget>${icon('plus', 16)} Adicionar widget</button></div>
    </section>
    <section class="card" data-testid="app-version">
      <h2>Versão do app</h2>
      ${
        appOutdated()
          ? `<p class="muted">Instalada: ${escapeHtml(androidApp()?.version?.() ?? 'anterior à 1.1.0')}. Há uma versão nova: <strong>${APK_VERSION}</strong>. Instale por cima, sem desinstalar, para não perder o histórico.</p>
      <div class="actions"><a class="btn btn--primary" href="${apkUpdateUrl()}">${icon('download', 16)} Baixar versão ${APK_VERSION}</a></div>`
          : `<p class="muted">${escapeHtml(androidApp()?.version?.() ?? '')} (a mais nova).</p>`
      }
    </section>`;
  }
  if (!canGetAndroidApp()) return '';
  return `<section class="card" data-testid="widget-card">
      <h2>App para Android</h2>
      <p class="muted">Versão <strong>${APK_VERSION}</strong>. Instale o app para ter o contador da saída na tela inicial do celular e os avisos de saída. O Android vai pedir para permitir a instalação de fora da Play Store. O app começa sem o histórico deste navegador.</p>
      <div class="actions"><a class="btn btn--primary" href="${APK_URL}" download>${icon('download', 16)} Baixar app ${APK_VERSION} (APK)</a></div>
    </section>`;
}

/** @type {import('../router.js').Route['render']} */
export async function renderSettings(container) {
  const [profile, theme, entryWindow, clockOffset] = await Promise.all([getProfile(), getTheme(), getEntryWindow(), getClockOffset()]);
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
      <h2>Horário de entrada</h2>
      <p class="muted">Defina a partir de que horas você pode entrar e até quando. A saída continua sendo entrada + 9h24 (8h24 de jornada + 1h de intervalo).</p>
      <form class="window-form" data-testid="window-form" novalidate>
        <label class="field">
          <span>Início (mais cedo)</span>
          <input id="min-entry" name="minimumEntry" type="time" step="60" max="${LATEST_POSSIBLE_ENTRY}" required value="${entryWindow.minimumEntry}" />
        </label>
        <label class="field">
          <span>Limite (mais tarde)</span>
          <input id="max-entry" name="maximumEntry" type="time" step="60" max="${LATEST_POSSIBLE_ENTRY}" required value="${entryWindow.maximumEntry}" />
        </label>
        <div class="actions">
          <button type="submit" class="btn btn--primary">${icon('save', 16)} Salvar horário</button>
          <button type="button" class="btn btn--ghost" data-reset-window>Restaurar ${DEFAULT_WINDOW.minimumEntry}–${DEFAULT_WINDOW.maximumEntry}</button>
        </div>
      </form>
    </section>

    <section class="card">
      <h2>Relógio do ponto</h2>
      <p class="muted">O relógio do ponto está adiantado em relação a este aparelho? Informe quantos minutos: o app passa a usar a hora do ponto no relógio, em “Cheguei agora”, na contagem e nos lembretes.</p>
      <form class="window-form" data-testid="clock-form" novalidate>
        <label class="field">
          <span>Adiantado em (minutos)</span>
          <input id="clock-offset" name="minutes" type="number" inputmode="numeric" min="0" max="${MAX_CLOCK_OFFSET}" step="1" required value="${clockOffset}" />
        </label>
        <p class="clock-preview" data-testid="clock-preview"></p>
        <div class="actions">
          <button type="submit" class="btn btn--primary">${icon('save', 16)} Salvar minutos</button>
        </div>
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
      <h2>Fundo</h2>
      <p class="muted">Aparece no Início, nos modos PC e celular e no painel. Suas imagens (JPG, PNG ou WebP) ficam só neste aparelho e são escurecidas para o texto continuar legível.</p>
      <div class="backdrop-picker" data-testid="background-picker"></div>
    </section>

    ${widgetCard()}

    <section class="card">
      <h2>Dados</h2>
      <p class="muted">Exporte uma cópia em JSON antes de limpar o navegador ou trocar de aparelho.</p>
      <div class="actions">
        <button type="button" class="btn btn--ghost" data-export>${icon('download', 16)} Exportar dados (JSON)</button>
        <button type="button" class="btn btn--danger-ghost" data-clear>${icon('trash-2', 16)} Apagar todos os dados</button>
      </div>
      <p class="privacy">${icon('lock', 14)} Sem servidores, sem login, sem rastreamento.</p>
    </section>`;

  await mountBackgroundPicker(/** @type {HTMLElement} */ (container.querySelector('.backdrop-picker')));

  container.querySelector('form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const saved = await saveName(/** @type {HTMLInputElement} */ (container.querySelector('#name')).value);
      toast(saved.name ? `Nome salvo: ${saved.name}.` : 'Nome removido.');
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });

  const windowForm = /** @type {HTMLFormElement} */ (container.querySelector('[data-testid="window-form"]'));
  /** @param {string} min @param {string} max */
  async function applyWindow(min, max) {
    try {
      const saved = await saveEntryWindow(min, max);
      /** @type {HTMLInputElement} */ (windowForm.elements.namedItem('minimumEntry')).value = saved.minimumEntry;
      /** @type {HTMLInputElement} */ (windowForm.elements.namedItem('maximumEntry')).value = saved.maximumEntry;
      toast(`Entrada de ${saved.minimumEntry} a ${saved.maximumEntry} (${generateScheduleTable(saved).length} horários).`);
      await syncWidget();
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  }
  windowForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(windowForm);
    void applyWindow(String(data.get('minimumEntry') ?? ''), String(data.get('maximumEntry') ?? ''));
  });
  container.querySelector('[data-reset-window]')?.addEventListener('click', () =>
    applyWindow(DEFAULT_WINDOW.minimumEntry, DEFAULT_WINDOW.maximumEntry),
  );

  const clockForm = /** @type {HTMLFormElement} */ (container.querySelector('[data-testid="clock-form"]'));
  const offsetInput = /** @type {HTMLInputElement} */ (container.querySelector('#clock-offset'));
  const preview = /** @type {HTMLElement} */ (container.querySelector('.clock-preview'));
  /** Prévia ao vivo, para acertar comparando com o relógio do ponto. */
  function renderPreview() {
    const time = (/** @type {Date} */ d) => d.toLocaleTimeString('pt-BR');
    const minutes = offsetInput.valueAsNumber;
    preview.innerHTML = `Hora do ponto: <strong>${Number.isInteger(minutes) ? time(pontoTime(minutes)) : '--:--:--'}</strong><br />Neste aparelho: ${time(new Date())}`;
  }
  renderPreview();
  offsetInput.addEventListener('input', renderPreview);
  const previewTimer = window.setInterval(() => (preview.isConnected ? renderPreview() : clearInterval(previewTimer)), 1000);
  clockForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const minutes = await saveClockOffset(offsetInput.valueAsNumber);
      toast(minutes ? `Relógio do ponto adiantado em ${minutes} min.` : 'Relógio do ponto igual ao deste aparelho.');
      await syncWidget();
      // Avisos de hoje já agendados mudam para a nova hora.
      const [last] = await listHistory(1);
      if (last?.date === toISODate(new Date())) await scheduleExitReminders(last.entry);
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

  container.querySelector('[data-add-widget]')?.addEventListener('click', () => {
    if (!androidApp()?.addWidget()) toast('Segure o dedo na tela inicial, toque em Widgets e escolha Zire Timer.', 'info');
  });

  container.querySelector('[data-export]')?.addEventListener('click', async () => {
    try {
      const backup = buildBackup(await readAllStores());
      const app = androidApp();
      if (app) return app.saveJson(backupFileName(), JSON.stringify(backup, null, 2));
      downloadJson(backup, backupFileName());
      toast(`Dados exportados (${backup.data.history.length} consultas).`);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });

  container.querySelector('[data-clear]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Apagar todos os dados?',
      message: 'Nome, histórico, configurações e suas imagens de fundo serão removidos deste dispositivo. Esta ação não pode ser desfeita.',
      confirmLabel: 'Apagar tudo',
    });
    if (!ok) return;
    try {
      await clearAllStores();
      clearThemeCache();
      applyTheme('system');
      await applyBackground(LIVE_BACKGROUND);
      await syncWidget();
      toast('Todos os dados foram apagados.');
      await renderSettings(container);
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  });
}
