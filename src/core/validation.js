/** Validação do horário de entrada. Módulo puro. */
import { DEFAULT_WINDOW, LATEST_POSSIBLE_ENTRY, parseTime } from './calculations.js';

/**
 * Normaliza digitação livre: "742" → "07:42", "0742" → "07:42", "7:42" → "07:42", "7h42" → "07:42".
 * @param {string} raw
 */
export function normalizeTimeInput(raw) {
  const value = String(raw ?? '').trim().toLowerCase().replace('h', ':');
  if (/^\d{1,2}:\d{2}$/.test(value)) return value.padStart(5, '0');
  const digits = value.replace(/\D/g, '');
  if (digits.length === 3) return `0${digits[0]}:${digits.slice(1)}`;
  if (digits.length === 4) return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  return value;
}

/**
 * @param {string} value
 * @param {import('./calculations.js').EntryWindow} [entryWindow] janela configurada (padrão 07:00–08:30)
 * @returns {{ valid: true, value: string } | { valid: false, code: 'empty' | 'format' | 'too-early' | 'too-late', error: string }}
 */
export function validateEntry(value, entryWindow = DEFAULT_WINDOW) {
  const normalized = normalizeTimeInput(value);
  if (!normalized) return { valid: false, code: 'empty', error: 'Informe o horário de entrada.' };
  const minutes = parseTime(normalized);
  if (Number.isNaN(minutes)) return { valid: false, code: 'format', error: 'Formato inválido. Use HH:MM, por exemplo 07:42.' };
  if (minutes < parseTime(entryWindow.minimumEntry)) {
    return { valid: false, code: 'too-early', error: `Entrada não permitida antes de ${entryWindow.minimumEntry}.` };
  }
  if (minutes > parseTime(entryWindow.maximumEntry)) {
    return { valid: false, code: 'too-late', error: `Entrada não permitida depois de ${entryWindow.maximumEntry}.` };
  }
  return { valid: true, value: normalized };
}

/**
 * Valida a janela de entrada escolhida em Configurações.
 * @param {string} minimumEntry
 * @param {string} maximumEntry
 * @returns {{ valid: true, value: import('./calculations.js').EntryWindow } | { valid: false, error: string }}
 */
export function validateEntryWindow(minimumEntry, maximumEntry) {
  const min = normalizeTimeInput(minimumEntry);
  const max = normalizeTimeInput(maximumEntry);
  if (Number.isNaN(parseTime(min)) || Number.isNaN(parseTime(max))) {
    return { valid: false, error: 'Informe o início e o limite no formato HH:MM.' };
  }
  if (parseTime(min) > parseTime(max)) {
    return { valid: false, error: 'O início não pode ser depois do limite de entrada.' };
  }
  if (parseTime(max) > parseTime(LATEST_POSSIBLE_ENTRY)) {
    return { valid: false, error: `O limite de entrada vai até ${LATEST_POSSIBLE_ENTRY} (a saída precisa ser no mesmo dia).` };
  }
  return { valid: true, value: { minimumEntry: min, maximumEntry: max } };
}
