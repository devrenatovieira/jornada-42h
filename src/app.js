/** Ponto de entrada: abre o IndexedDB, aplica o tema, monta a navegação e registra o Service Worker. */
import { openDatabase } from './database/db.js';
import { getTheme } from './database/settingsRepository.js';
import { createRouter } from './router.js';
import { applyTheme } from './services/theme.js';
import { icon, escapeHtml } from './ui/dom.js';
import { renderDashboard } from './pages/dashboard.js';
import { renderTable } from './pages/table.js';
import { renderHistory } from './pages/history.js';
import { renderSettings } from './pages/settings.js';
import { renderDisplay } from './pages/display.js';

/** @type {Array<import('./router.js').Route & { icon: string, label: string, desktopOnly?: boolean }>} */
const ROUTES = [
  { path: '/dashboard', title: 'Dashboard', label: 'Início', icon: 'layout-dashboard', render: renderDashboard },
  { path: '/tabela', title: 'Tabela de horários', label: 'Tabela', icon: 'table-2', render: renderTable },
  { path: '/historico', title: 'Histórico', label: 'Histórico', icon: 'history', render: renderHistory },
  { path: '/configuracoes', title: 'Configurações', label: 'Configurações', icon: 'settings', render: renderSettings },
  // Painel em tela cheia para o display compartilhado (também em /painel, via redirect da Vercel).
  { path: '/painel', title: 'Painel', label: 'Modo painel', icon: 'monitor', render: renderDisplay, desktopOnly: true },
];

const DISPLAY_PATH = '/painel';
const HOME_PATH = '/dashboard';

function renderNav() {
  /** @type {HTMLElement} */ (document.getElementById('nav')).innerHTML = ROUTES.map(
    (r) => `<a href="#${r.path}" class="nav__link${r.desktopOnly ? ' nav__link--desktop' : ''}" data-path="${r.path}">${icon(r.icon, 20)}<span>${r.label}</span></a>`,
  ).join('');
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch((error) => console.warn('Service Worker não registrado:', error));
  });
}

async function main() {
  renderNav();
  registerServiceWorker();
  const view = /** @type {HTMLElement} */ (document.getElementById('view'));

  try {
    await openDatabase();
    applyTheme(await getTheme());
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
      document.body.classList.toggle('is-home', route.path === HOME_PATH);
      document.querySelectorAll('[data-path]').forEach((link) => {
        const active = link.getAttribute('data-path') === route.path;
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
