/** Configurações (store "settings"): tema claro ou escuro. */
import { db, STORES, nowISO } from './db.js';

const SETTINGS_ID = 'app-settings';

/** @typedef {'light' | 'dark' | 'system'} Theme */

/** Tema salvo; "system" (segue o sistema) até o usuário escolher. @returns {Promise<Theme>} */
export async function getTheme() {
  const stored = await db.get(STORES.settings, SETTINGS_ID);
  return stored?.theme ?? 'system';
}

/** @param {'light' | 'dark'} theme */
export function saveTheme(theme) {
  return db.put(STORES.settings, { id: SETTINGS_ID, theme, updatedAt: nowISO() });
}
