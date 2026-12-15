/** Validação do horário de entrada. Módulo puro. */
import { RULES, parseTime } from './calculations.js';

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
 * @returns {{ valid: true, value: string } | { valid: false, code: 'empty' | 'format' | 'too-early' | 'too-late', error: string }}
 */
export function validateEntry(value) {
  const normalized = normalizeTimeInput(value);
  if (!normalized) return { valid: false, code: 'empty', error: 'Informe o horário de entrada.' };
  const minutes = parseTime(normalized);
  if (Number.isNaN(minutes)) return { valid: false, code: 'format', error: 'Formato inválido. Use HH:MM, por exemplo 07:42.' };
  if (minutes < parseTime(RULES.minimumEntry)) {
    return { valid: false, code: 'too-early', error: `Entrada não permitida antes de ${RULES.minimumEntry}.` };
  }
  if (minutes > parseTime(RULES.maximumEntry)) {
    return { valid: false, code: 'too-late', error: `Entrada não permitida depois de ${RULES.maximumEntry}.` };
  }
  return { valid: true, value: normalized };
}
