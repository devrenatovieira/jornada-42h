/** Diálogos modais com <dialog> nativo (foco, Esc e backdrop inclusos). */
import { escapeHtml, icon } from './dom.js';

/**
 * Abre o diálogo e resolve o data-result do botão clicado (null ao cancelar, com Esc ou clique fora).
 * @param {string} title @param {string} body HTML já escapado
 * @returns {Promise<string | null>}
 */
function openDialog(title, body) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'dialog';
    dialog.setAttribute('aria-labelledby', 'dialog-title');
    dialog.innerHTML = `<h2 id="dialog-title" class="dialog__title">${escapeHtml(title)}</h2>${body}`;
    document.body.append(dialog);
    const close = (/** @type {string | null} */ result) => {
      dialog.close();
      dialog.remove();
      resolve(result);
    };
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(null);
    });
    dialog.addEventListener('click', (e) => {
      const target = /** @type {HTMLElement} */ (e.target);
      if (target === dialog) return close(null);
      const button = target.closest('[data-result]');
      if (button) close(button.getAttribute('data-result') || null);
    });
    dialog.showModal();
  });
}

/**
 * Resolve true somente se o usuário confirmar.
 * @param {{ title: string, message: string, confirmLabel: string }} options
 * @returns {Promise<boolean>}
 */
export async function confirmDialog({ title, message, confirmLabel }) {
  const result = await openDialog(
    title,
    `<p class="dialog__message">${escapeHtml(message)}</p>
    <div class="dialog__actions">
      <button type="button" class="btn btn--ghost" data-result="">Cancelar</button>
      <button type="button" class="btn btn--danger" data-result="confirm">${escapeHtml(confirmLabel)}</button>
    </div>`,
  );
  return result === 'confirm';
}

/**
 * Escolha entre opções; resolve o valor escolhido ou null.
 * @param {{ title: string, options: Array<{ value: string, label: string, description: string, icon: string }> }} config
 */
export function choiceDialog({ title, options }) {
  return openDialog(
    title,
    `<div class="choices">${options
      .map(
        (o) => `<button type="button" class="choice" data-result="${escapeHtml(o.value)}">
          ${icon(o.icon, 32)}<strong>${escapeHtml(o.label)}</strong><span>${escapeHtml(o.description)}</span></button>`,
      )
      .join('')}</div>
    <div class="dialog__actions"><button type="button" class="btn btn--ghost" data-result="">Cancelar</button></div>`,
  );
}
