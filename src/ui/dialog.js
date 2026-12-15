/** Confirmação modal com <dialog> nativo (foco, Esc e backdrop inclusos). */
import { escapeHtml } from './dom.js';

/**
 * Resolve true somente se o usuário confirmar.
 * @param {{ title: string, message: string, confirmLabel: string }} options
 * @returns {Promise<boolean>}
 */
export function confirmDialog({ title, message, confirmLabel }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'dialog';
    dialog.setAttribute('aria-labelledby', 'dialog-title');
    dialog.innerHTML = `
      <h2 id="dialog-title" class="dialog__title">${escapeHtml(title)}</h2>
      <p class="dialog__message">${escapeHtml(message)}</p>
      <div class="dialog__actions">
        <button type="button" class="btn btn--ghost" data-result="false">Cancelar</button>
        <button type="button" class="btn btn--danger" data-result="true">${escapeHtml(confirmLabel)}</button>
      </div>`;
    document.body.append(dialog);
    const close = (/** @type {boolean} */ result) => {
      dialog.close();
      dialog.remove();
      resolve(result);
    };
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(false);
    });
    dialog.addEventListener('click', (e) => {
      const target = /** @type {HTMLElement} */ (e.target);
      if (target === dialog) close(false);
      const button = target.closest('[data-result]');
      if (button) close(button.getAttribute('data-result') === 'true');
    });
    dialog.showModal();
  });
}
