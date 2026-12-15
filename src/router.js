/** Roteador por hash (#/rota). Funciona offline e sem configuração de servidor. */

/**
 * @typedef {object} Route
 * @property {string} path ex.: "/tabela"
 * @property {string} title
 * @property {(container: HTMLElement) => (void | (() => void)) | Promise<void | (() => void)>} render
 */

/** @param {{ routes: Route[], container: HTMLElement, fallback: string, onChange?: (route: Route) => void }} options */
export function createRouter({ routes, container, fallback, onChange }) {
  /** @type {(() => void) | void} */
  let cleanup;
  let token = 0;

  async function resolve() {
    const path = location.hash.replace(/^#/, '').split('?')[0];
    const route = routes.find((r) => r.path === path);
    if (!route) {
      history.replaceState(null, '', `#${fallback}`);
      return resolve();
    }
    const current = ++token;
    if (typeof cleanup === 'function') cleanup();
    cleanup = undefined;
    // Cada navegação ganha seu próprio contêiner: se o usuário trocar de página antes desta
    // terminar de carregar, ela escreve num elemento já descartado e não sobrescreve a nova.
    const page = document.createElement('div');
    page.className = 'page';
    container.replaceChildren(page);
    document.title = `${route.title} · Jornada 42h`;
    onChange?.(route);
    try {
      const result = await route.render(page);
      if (current === token) cleanup = result;
      else if (typeof result === 'function') result();
    } catch (error) {
      console.error(error);
      page.innerHTML = '<div class="card"><h1>Não foi possível carregar esta página.</h1></div>';
    }
    window.scrollTo({ top: 0 });
  }

  window.addEventListener('hashchange', resolve);
  return { start: resolve };
}
