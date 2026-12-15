/** Tema claro/escuro. Persistido no IndexedDB e espelhado no localStorage para evitar "flash" ao abrir. */
const KEY = 'j42h:theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');
let current = 'system';

/** @param {'light' | 'dark' | 'system'} preference @returns {'light' | 'dark'} */
export function applyTheme(preference) {
  current = preference;
  const resolved = preference === 'system' ? (media.matches ? 'dark' : 'light') : preference;
  document.documentElement.dataset.theme = resolved;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#0b1510' : '#005B35');
  try {
    localStorage.setItem(KEY, JSON.stringify(preference));
  } catch {
    /* preferência opcional */
  }
  return resolved;
}

export function clearThemeCache() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith('j42h:')).forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

media.addEventListener('change', () => current === 'system' && applyTheme('system'));
