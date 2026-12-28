/** Configurações (store "settings"): tema, fundo, janela de horário de entrada e adiantamento do relógio do ponto. */
import { db, STORES, DatabaseError, nowISO } from './db.js';
import { LIVE_BACKGROUND } from '../core/backgrounds.js';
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

/** Fundo escolhido: tema do sistema ou id de uma imagem do usuário. @returns {Promise<string>} */
export async function getBackground() {
  return (await read())?.background ?? LIVE_BACKGROUND;
}

/** @param {string} background */
export function saveBackground(background) {
  return update({ background });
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

/** Maior adiantamento aceito, em minutos. */
export const MAX_CLOCK_OFFSET = 60;

const isClockOffset = (/** @type {unknown} */ value) => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= MAX_CLOCK_OFFSET;

/** Quantos minutos o relógio do ponto está à frente deste aparelho (padrão 0). @returns {Promise<number>} */
export async function getClockOffset() {
  const value = (await read())?.clockOffsetMinutes;
  return isClockOffset(value) ? value : 0;
}

/** @param {number} minutes */
export async function saveClockOffset(minutes) {
  if (!isClockOffset(minutes)) throw new DatabaseError(`Informe um número inteiro de 0 a ${MAX_CLOCK_OFFSET} minutos.`, 'constraint');
  await update({ clockOffsetMinutes: minutes });
  return minutes;
}
