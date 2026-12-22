/** Botão de tela cheia compartilhado pelo Início e pelo painel. */
import { icon } from './dom.js';

/** Vazio onde o navegador não permite tela cheia (ex.: iPhone). */
export const fullscreenButton = () =>
  document.fullscreenEnabled
    ? `<button type="button" class="display__fs" data-fullscreen aria-label="Tela cheia" title="Tela cheia">${icon('maximize', 26)}</button>`
    : '';

/** Os navegadores só aceitam a partir de um gesto do usuário; a recusa é ignorada. */
export async function enterFullscreen() {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    /* navegador recusou */
  }
}

async function exitFullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
}

/**
 * Liga o botão e mantém ícone e rótulo em dia (também ao sair com Esc).
 * @param {HTMLElement} root
 * @returns {() => void} limpeza ao sair da página: remove o listener e sai da tela cheia
 */
export function bindFullscreen(root) {
  const button = /** @type {HTMLElement | null} */ (root.querySelector('[data-fullscreen]'));
  function sync() {
    if (!button) return;
    const full = Boolean(document.fullscreenElement);
    const label = full ? 'Sair da tela cheia' : 'Tela cheia';
    button.innerHTML = icon(full ? 'minimize' : 'maximize', 26);
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  button?.addEventListener('click', () => void (document.fullscreenElement ? exitFullscreen() : enterFullscreen()));
  document.addEventListener('fullscreenchange', sync);
  sync();
  return () => {
    document.removeEventListener('fullscreenchange', sync);
    void exitFullscreen();
  };
}
