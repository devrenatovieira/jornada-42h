/** Utilitários de DOM. Todo texto vindo do usuário deve passar por escapeHtml. */
import { ICONS } from './icon-data.js';

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** @param {unknown} value */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

/**
 * SVG inline de um ícone Lucide (subconjunto local gerado por scripts/build-icons.mjs).
 * @param {string} name kebab-case, ex.: "clock"
 * @param {number} [size]
 */
export function icon(name, size = 18) {
  const node = ICONS[name];
  if (!node) return '';
  const children = node.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${children}</svg>`;
}

/** Aparelho usado com o dedo (celular, tablet): sem mouse como entrada principal. */
export const isTouch = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches;

/** Copia texto para a área de transferência (com fallback). @param {string} text */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = Object.assign(document.createElement('textarea'), { value: text });
    area.style.cssText = 'position:fixed;opacity:0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

/** Hora local "HH:MM" de um timestamp ISO. @param {string} iso */
export function formatClock(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
