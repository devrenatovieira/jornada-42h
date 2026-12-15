/**
 * Regras da jornada de 42 horas semanais. Módulo puro (sem DOM): roda no navegador e no Node (testes).
 *
 * SAÍDA = ENTRADA + jornada efetiva (08:24) + intervalo (01:00) = ENTRADA + 09:24
 */

/** Regras fixas. Entrada permitida de 07:00 a 08:30, com precisão de 1 minuto. */
export const RULES = Object.freeze({
  minimumEntry: '07:00',
  maximumEntry: '08:30',
  dailyWorkMinutes: 8 * 60 + 24, // 8h24
  breakMinutes: 60, // 1h
  weeklyHours: 42,
});

/** Permanência total: 9h24 (564 min). */
export const STAY_MINUTES = RULES.dailyWorkMinutes + RULES.breakMinutes;

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "HH:MM" → minutos desde 00:00 (NaN se inválido). @param {string} value */
export function parseTime(value) {
  const match = typeof value === 'string' ? TIME_PATTERN.exec(value.trim()) : null;
  return match ? Number(match[1]) * 60 + Number(match[2]) : Number.NaN;
}

/** Minutos → "HH:MM" (relógio de 24h). @param {number} totalMinutes */
export function formatTime(totalMinutes) {
  const m = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** Duração legível: 504 → "8h24", 60 → "1h", 2520 → "42h". @param {number} minutes */
export function formatDuration(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

/**
 * Saída prevista para uma entrada "HH:MM".
 * @param {string} entry
 * @returns {string}
 */
export function calculateExit(entry) {
  const minutes = parseTime(entry);
  if (Number.isNaN(minutes)) throw new TypeError(`Horário inválido: ${entry}`);
  return formatTime(minutes + STAY_MINUTES);
}

/** Todas as entradas possíveis, minuto a minuto (91 linhas). */
export function generateScheduleTable() {
  const start = parseTime(RULES.minimumEntry);
  const end = parseTime(RULES.maximumEntry);
  const rows = [];
  for (let minute = start; minute <= end; minute += 1) {
    const entry = formatTime(minute);
    rows.push({ entry, exit: calculateExit(entry) });
  }
  return rows;
}

/** Date → "YYYY-MM-DD" no fuso local. @param {Date} date */
export function toISODate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** "YYYY-MM-DD" → "DD/MM/YYYY". @param {string} iso */
export function formatDateBR(iso) {
  const [y, m, d] = String(iso).split('-');
  return d && m && y ? `${d}/${m}/${y}` : String(iso);
}
