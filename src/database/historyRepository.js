/**
 * Histórico de consultas (store "history").
 * A mesma entrada consultada no mesmo dia não duplica: o registro existente é atualizado e volta ao topo.
 */
import { db, STORES, DatabaseError, createId, withTransaction, requestToPromise } from './db.js';
import { calculateExit, toISODate } from '../core/calculations.js';
import { validateEntry } from '../core/validation.js';
import { getEntryWindow } from './settingsRepository.js';

/**
 * @typedef {object} HistoryEntry
 * @property {string} id
 * @property {string} date YYYY-MM-DD (data local da consulta)
 * @property {string} entry HH:MM
 * @property {string} exit HH:MM (saída prevista)
 * @property {string} createdAt ISO 8601 UTC
 */

/**
 * Registra uma consulta (validada pela janela de entrada configurada).
 * @param {string} entry
 * @param {Date} [when]
 * @returns {Promise<HistoryEntry>}
 */
export async function saveQuery(entry, when = new Date()) {
  const check = validateEntry(entry, await getEntryWindow());
  if (!check.valid) throw new DatabaseError(check.error, 'constraint');
  const date = toISODate(when);
  return withTransaction(STORES.history, 'readwrite', async (s) => {
    const store = s[STORES.history];
    const existing = await requestToPromise(store.index('dateEntry').get([date, check.value]));
    /** @type {HistoryEntry} */
    const record = { id: existing?.id ?? createId(), date, entry: check.value, exit: calculateExit(check.value), createdAt: when.toISOString() };
    await requestToPromise(store.put(record));
    return record;
  });
}

/**
 * Consultas da mais recente para a mais antiga.
 * @param {number} [limit]
 * @returns {Promise<HistoryEntry[]>}
 */
export async function listHistory(limit) {
  const all = /** @type {HistoryEntry[]} */ (await db.getAllFromIndex(STORES.history, 'createdAt'));
  all.reverse();
  return limit ? all.slice(0, limit) : all;
}

/** @param {string} id */
export function deleteQuery(id) {
  return db.delete(STORES.history, id);
}
