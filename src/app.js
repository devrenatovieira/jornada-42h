/** Ponto de entrada: abre o IndexedDB, aplica o tema, monta a navegação e registra o Service Worker. */
import { openDatabase } from './database/db.js';
import { getBackground, getTheme } from './database/settingsRepository.js';
import { createRouter } from './router.js';
import { applyBackground } from './services/background.js';
import { applyTheme, updateBarColor } from './services/theme.js';
import { icon, escapeHtml } from './ui/dom.js';
import { renderDashboard } from './pages/dashboard.js';
import { renderTable } from './pages/table.js';
import { renderHistory } from './pages/history.js';
import { renderSettings } from './pages/settings.js';
import { renderDisplay } from './pages/display.js';
import { choiceDialog } from './ui/dialog.js';
import { startSky } from './ui/sky.js';

/** @type {Array<import('./router.js').Route & { icon: string, label: string, desktopOnly?: boolean, hidden?: boolean }>} */
const ROUTES = [
  { path: '/dashboard', title: 'Dashboard', label: 'Início', icon: 'layout-dashboard', render: renderDashboard },
  { path: '/tabela', title: 'Tabela de horários', label: 'Tabela', icon: 'table-2', render: renderTable },
  { path: '/historico', title: 'Histórico', label: 'Histórico', icon: 'history', render: renderHistory },
  { path: '/configuracoes', title: 'Configurações', label: 'Configurações', icon: 'settings', render: renderSettings },
  // Painel em tela cheia para o display compartilhado (também em /painel, via redirect da Vercel).
  { path: '/painel', title: 'Painel', label: 'Modo painel', icon: 'monitor', render: renderDisplay, desktopOnly: true },
  // Início enxuto para deixar aberto no computador; aberto pela escolha do Modo painel.
  { path: '/pc', title: 'Modo PC', label: 'Modo PC', icon: 'monitor', render: (el) => renderDashboard(el, { pc: true }), hidden: true },
];

const DISPLAY_PATH = '/painel';
const HOME_PATH = '/dashboard';
const PC_PATH = '/pc';

function renderNav() {
  /** @type {HTMLElement} */ (document.getElementById('nav')).innerHTML = ROUTES.filter((r) => !r.hidden).map(
    (r) => `<a href="#${r.path}" class="nav__link${r.desktopOnly ? ' nav__link--desktop' : ''}" data-path="${r.path}">${icon(r.icon, 20)}<span>${r.label}</span></a>`,
  ).join('');
}

/** "Modo painel" pergunta qual tela abrir; em nova aba (Ctrl/⌘ + clique) o link segue normal. */
function setupModeChoice() {
  document.querySelector(`[data-path="${DISPLAY_PATH}"]`)?.addEventListener('click', async (event) => {
    const e = /** @type {MouseEvent} */ (event);
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    const path = await choiceDialog({
      title: 'Como você quer usar?',
      options: [
        { value: DISPLAY_PATH, label: 'Display', description: 'Tela compartilhada, com teclado e QR code', icon: 'monitor' },
        { value: PC_PATH, label: 'PC', description: 'Só a sua saída, o limite e os últimos horários', icon: 'layout-dashboard' },
      ],
    });
    if (path) location.hash = path;
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch((error) => console.warn('Service Worker não registrado:', error));
  });
}

async function main() {
  renderNav();
  setupModeChoice();
  startSky();
  registerServiceWorker();
  const view = /** @type {HTMLElement} */ (document.getElementById('view'));

  try {
    await openDatabase();
    applyTheme(await getTheme());
    await applyBackground(await getBackground());
  } catch (error) {
    console.error(error);
    view.innerHTML = `<div class="card"><h1>Armazenamento local indisponível</h1>
      <p>${escapeHtml(/** @type {Error} */ (error).message)} Verifique se o navegador permite armazenamento de sites (o modo privado pode bloquear o IndexedDB).</p></div>`;
    return;
  }

  const router = createRouter({
    routes: ROUTES,
    container: view,
    fallback: '/dashboard',
    onChange(route) {
      document.body.classList.toggle('is-display', route.path === DISPLAY_PATH);
      document.body.classList.toggle('is-home', route.path === HOME_PATH || route.path === PC_PATH);
      updateBarColor();
      const navPath = route.path === PC_PATH ? DISPLAY_PATH : route.path;
      document.querySelectorAll('[data-path]').forEach((link) => {
        const active = link.getAttribute('data-path') === navPath;
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    },
  });
  await router.start();
  document.body.dataset.ready = 'true';
}

void main();
