/** Tema claro/escuro. Persistido no IndexedDB e espelhado no localStorage para evitar "flash" ao abrir. */
import { LIVE_BACKGROUND } from '../core/backgrounds.js';

const KEY = 'j42h:theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');
let current = 'system';

/** @param {'light' | 'dark' | 'system'} preference @returns {'light' | 'dark'} */
export function applyTheme(preference) {
  current = preference;
  const resolved = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
  document.documentElement.dataset.theme = resolved;
  updateBarColor();
  try {
    localStorage.setItem(KEY, JSON.stringify(preference));
  } catch {
    /* preferência opcional */
  }
  return resolved;
}

/** Cor da barra do navegador e do celular: a do fundo escolhido, onde ele aparece; senão, a do tema. */
export function updateBarColor() {
  const { theme, backdrop = LIVE_BACKGROUND } = document.documentElement.dataset;
  const shown = document.body.matches('.is-home, .is-display') && backdrop !== LIVE_BACKGROUND;
  const color = shown ? getComputedStyle(document.body).backgroundColor : theme === 'dark' ? '#0b1510' : '#005B35';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

export function clearThemeCache() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('j42h:')).forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

media.addEventListener('change', () => current === 'system' && applyTheme('system'));
