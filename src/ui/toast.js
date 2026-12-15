/** Notificações discretas (aria-live). */
import { icon, escapeHtml } from './dom.js';

const ICON_BY_TYPE = { success: 'circle-check', error: 'circle-x', info: 'info' };

/** @param {string} message @param {'success' | 'error' | 'info'} [type] */
export function toast(message, type = 'success') {
  const region = document.getElementById('toast-region');
  if (!region) return;
  const item = document.createElement('div');
  item.className = `toast toast--${type}`;
  item.setAttribute('role', type === 'error' ? 'alert' : 'status');
  item.innerHTML = `${icon(ICON_BY_TYPE[type])}<span>${escapeHtml(message)}</span>`;
  region.append(item);
  setTimeout(() => item.remove(), type === 'error' ? 5000 : 2800);
}

/** @param {unknown} error */
export function errorMessage(error) {
  return error instanceof Error && error.message ? error.message : 'Ocorreu um erro inesperado.';
}
