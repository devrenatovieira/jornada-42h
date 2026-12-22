/**
 * Regras da jornada de 42 horas semanais. Módulo puro (sem DOM): roda no navegador e no Node (testes).
 *
 * SAÍDA = ENTRADA + jornada efetiva (08:24) + intervalo (01:00) = ENTRADA + 09:24
 */

/**
 * Regras da jornada. 8h24 + 1h são fixas; a janela de entrada (07:00 a 08:30) é o padrão
 * e pode ser alterada pelo usuário em Configurações (ver EntryWindow).
 */
export const RULES = Object.freeze({
  minimumEntry: '07:00',
  maximumEntry: '08:30',
  dailyWorkMinutes: 8 * 60 + 24, // 8h24
  breakMinutes: 60, // 1h
  weeklyHours: 42,
});

/** Permanência total: 9h24 (564 min). */
export const STAY_MINUTES = RULES.dailyWorkMinutes + RULES.breakMinutes;

/**
 * Janela de entrada permitida.
 * @typedef {{ minimumEntry: string, maximumEntry: string }} EntryWindow
 */

/** @type {EntryWindow} */
export const DEFAULT_WINDOW = Object.freeze({ minimumEntry: RULES.minimumEntry, maximumEntry: RULES.maximumEntry });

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

/**
 * Instante da saída de quem entrou em `entry` no dia de `day` (horário local).
 * @param {string} entry
 * @param {Date} day
 */
export function exitDate(entry, day) {
  const minutes = parseTime(calculateExit(entry));
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(minutes / 60), minutes % 60);
}

/** Hora do relógio do ponto, que anda `offsetMinutes` à frente deste aparelho. @param {number} offsetMinutes @param {number} [ms] */
export const pontoTime = (offsetMinutes, ms = Date.now()) => new Date(ms + offsetMinutes * 60_000);

/** Tempo restante "HH:MM:SS"; arredonda para cima, então só zera na hora exata. @param {number} ms */
export function formatCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Entrada mais tarde aceita numa janela: a saída precisa cair no mesmo dia (até 23:59). */
export const LATEST_POSSIBLE_ENTRY = formatTime(24 * 60 - 1 - STAY_MINUTES); // 14:35

/**
 * Todas as entradas possíveis da janela, minuto a minuto (91 linhas no padrão).
 * @param {EntryWindow} [entryWindow]
 */
export function generateScheduleTable(entryWindow = DEFAULT_WINDOW) {
  const start = parseTime(entryWindow.minimumEntry);
  const end = parseTime(entryWindow.maximumEntry);
  const rows = [];
  for (let minute = start; minute <= end; minute += 1) {
    const entry = formatTime(minute);
    rows.push({ entry, exit: calculateExit(entry) });
  }
  return rows;
}

/**
 * Até 4 atalhos distribuídos na janela (início, fim e pontos intermediários arredondados a 5 min).
 * Padrão 07:00–08:30 → 07:00, 07:30, 08:00, 08:30.
 * @param {EntryWindow} [entryWindow]
 */
export function quickTimes(entryWindow = DEFAULT_WINDOW) {
  const start = parseTime(entryWindow.minimumEntry);
  const end = parseTime(entryWindow.maximumEntry);
  const points = [start, start + (end - start) / 3, start + ((end - start) * 2) / 3, end];
  const rounded = points.map((m, i) => (i === 0 || i === 3 ? m : Math.round(m / 5) * 5));
  return [...new Set(rounded.map(formatTime))];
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

/** Antecedência com que o botão "Agora" aparece antes do início da janela (06:55 no padrão). */
export const NOW_LEAD_MINUTES = 5;

/**
 * Situação do painel num instante:
 * - "before": cedo demais, botão "Agora" ainda oculto (aparece em `opensAt`);
 * - "open": botão "Agora" visível; `entry` é a hora atual limitada à janela (06:55 conta como 07:00);
 * - "closed": passou do limite de entrada; `lastExit` é a saída de quem entrou no limite (17:54 no padrão).
 * @param {Date} date
 * @param {EntryWindow} [entryWindow]
 * @returns {{ phase: 'before', opensAt: string, lastExit: string }
 *   | { phase: 'open', entry: string, lastExit: string }
 *   | { phase: 'closed', lastExit: string }}
 */
export function displayState(date, entryWindow = DEFAULT_WINDOW) {
  const now = date.getHours() * 60 + date.getMinutes();
  const min = parseTime(entryWindow.minimumEntry);
  const max = parseTime(entryWindow.maximumEntry);
  const opensAt = min - NOW_LEAD_MINUTES;
  const lastExit = calculateExit(entryWindow.maximumEntry);
  if (now < opensAt) return { phase: 'before', opensAt: formatTime(opensAt), lastExit };
  if (now > max) return { phase: 'closed', lastExit };
  return { phase: 'open', entry: formatTime(Math.max(min, now)), lastExit };
}

/**
 * Entradas dos últimos `count` minutos até agora (incluindo o minuto atual), sempre dentro da janela:
 * antes do início mostra os primeiros minutos (07:00–07:04); depois do limite, os últimos (08:26–08:30).
 * @param {Date} date
 * @param {EntryWindow} [entryWindow]
 * @param {number} [count]
 * @returns {{ entry: string, exit: string }[]}
 */
export function recentEntries(date, entryWindow = DEFAULT_WINDOW, count = 5) {
  const min = parseTime(entryWindow.minimumEntry);
  const max = parseTime(entryWindow.maximumEntry);
  const now = date.getHours() * 60 + date.getMinutes();
  const end = Math.min(max, Math.max(min + count - 1, now));
  const start = Math.max(min, end - count + 1);
  const rows = [];
  for (let minute = start; minute <= end; minute += 1) {
    const entry = formatTime(minute);
    rows.push({ entry, exit: calculateExit(entry) });
  }
  return rows;
}
