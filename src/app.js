/** Ponto de entrada: abre o IndexedDB, aplica o tema, monta a navegação e registra o Service Worker. */
import { openDatabase } from './database/db.js';
import { getBackground, getTheme } from './database/settingsRepository.js';
import { createRouter } from './router.js';
import { applyBackground } from './services/background.js';
import { applyTheme, updateBarColor } from './services/theme.js';
import { androidApp, importArrival, startWidgetSync } from './services/widget.js';
import { icon, escapeHtml } from './ui/dom.js';
import { renderDashboard } from './pages/dashboard.js';
import { renderTable } from './pages/table.js';
import { renderHistory } from './pages/history.js';
import { renderSettings } from './pages/settings.js';
import { renderDisplay } from './pages/display.js';
import { choiceDialog } from './ui/dialog.js';
import { startSky } from './ui/sky.js';

/** @type {Array<import('./router.js').Route & { icon: string, label: string, shortLabel?: string, hidden?: boolean }>} */
const ROUTES = [
  { path: '/dashboard', title: 'Dashboard', label: 'Início', icon: 'layout-dashboard', render: (el) => renderDashboard(el) },
  { path: '/tabela', title: 'Tabela de horários', label: 'Tabela', icon: 'table-2', render: renderTable },
  { path: '/historico', title: 'Histórico', label: 'Histórico', icon: 'history', render: renderHistory },
  { path: '/configuracoes', title: 'Configurações', label: 'Configurações', icon: 'settings', render: renderSettings },
  // Painel em tela cheia para o display compartilhado (também em /painel, via redirect da Vercel).
  { path: '/painel', title: 'Painel', label: 'Modo painel', shortLabel: 'Modo', icon: 'monitor', render: renderDisplay },
  // Início enxuto para deixar aberto no computador; aberto pela escolha do Modo painel.
  { path: '/pc', title: 'Modo PC', label: 'Modo PC', icon: 'monitor', render: (el) => renderDashboard(el, 'pc'), hidden: true },
  // Só o contador regressivo, para Android e iPhone (também em /celular, via redirect da Vercel).
  { path: '/celular', title: 'Modo celular', label: 'Modo celular', icon: 'smartphone', render: (el) => renderDashboard(el, 'phone'), hidden: true },
];

const DISPLAY_PATH = '/painel';
const HOME_PATH = '/dashboard';
const PC_PATH = '/pc';
const PHONE_PATH = '/celular';

/** No celular só o começo do rótulo aparece ("Modo painel" → "Modo"), para caber na barra. @param {{ label: string, shortLabel?: string }} route */
const navLabel = ({ label, shortLabel = label }) =>
  label === shortLabel ? label : `${shortLabel}<span class="nav__rest">${label.slice(shortLabel.length)}</span>`;

function renderNav() {
  /** @type {HTMLElement} */ (document.getElementById('nav')).innerHTML = ROUTES.filter((r) => !r.hidden).map(
    (r) => `<a href="#${r.path}" class="nav__link" data-path="${r.path}" aria-label="${r.label}">${icon(r.icon, 20)}<span>${navLabel(r)}</span></a>`,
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
        { value: PHONE_PATH, label: 'Celular', description: 'Só o contador regressivo, em tela cheia', icon: 'smartphone' },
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
  // No app Android o cenário fica parado (.is-eco no app.css): redesenhar a tela sem parar gasta muita bateria.
  document.documentElement.classList.toggle('is-eco', Boolean(androidApp()));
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
      document.body.classList.toggle('is-home', [HOME_PATH, PC_PATH, PHONE_PATH].includes(route.path));
      document.body.classList.toggle('is-phone', route.path === PHONE_PATH);
      updateBarColor();
      const navPath = [PC_PATH, PHONE_PATH].includes(route.path) ? DISPLAY_PATH : route.path;
      document.querySelectorAll('[data-path]').forEach((link) => {
        const active = link.getAttribute('data-path') === navPath;
        link.classList.toggle('is-active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
    },
  });
  // Horário marcado no widget do Android entra antes da primeira tela.
  await importArrival().catch((error) => console.warn('Chegada do widget não importada:', error));
  await router.start();
  startWidgetSync(() => void router.start());
  document.body.dataset.ready = 'true';
}

void main();
