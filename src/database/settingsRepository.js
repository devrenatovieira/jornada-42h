/** Configurações (store "settings"): tema e janela de horário de entrada. */
import { db, STORES, DatabaseError, nowISO } from './db.js';
import { DEFAULT_WINDOW } from '../core/calculations.js';
import { validateEntryWindow } from '../core/validation.js';

const SETTINGS_ID = 'app-settings';

/** @typedef {'light' | 'dark' | 'system'} Theme */

function read() {
  return db.get(STORES.settings, SETTINGS_ID);
}

/** Grava só os campos informados, mantendo os demais. @param {Record<string, unknown>} changes */
async function update(changes) {
  const stored = await read();
  return db.put(STORES.settings, { ...stored, ...changes, id: SETTINGS_ID, updatedAt: nowISO() });
}

/** Tema salvo; "system" (segue o sistema) até o usuário escolher. @returns {Promise<Theme>} */
export async function getTheme() {
  return (await read())?.theme ?? 'system';
}

/** @param {'light' | 'dark'} theme */
export function saveTheme(theme) {
  return update({ theme });
}

/**
 * Janela de entrada configurada; padrão 07:00–08:30 (também se o valor salvo for inválido).
 * @returns {Promise<import('../core/calculations.js').EntryWindow>}
 */
export async function getEntryWindow() {
  const stored = await read();
  if (!stored?.minimumEntry || !stored?.maximumEntry) return { ...DEFAULT_WINDOW };
  const check = validateEntryWindow(stored.minimumEntry, stored.maximumEntry);
  return check.valid ? check.value : { ...DEFAULT_WINDOW };
}

/**
 * @param {string} minimumEntry
 * @param {string} maximumEntry
 * @returns {Promise<import('../core/calculations.js').EntryWindow>}
 */
export async function saveEntryWindow(minimumEntry, maximumEntry) {
  const check = validateEntryWindow(minimumEntry, maximumEntry);
  if (!check.valid) throw new DatabaseError(check.error, 'constraint');
  await update(check.value);
  return check.value;
}
