/**
 * Regras dos lembretes de saída (módulo puro: roda na função da Vercel e nos testes do Node).
 * Avisos 10, 5, 2 e 1 minuto antes e na hora da saída (0). Horários trafegam em UTC (ISO 8601 com "Z");
 * `exitLabel` ("17:06") é só o texto exibido, já no horário local de quem pediu.
 */

export const REMINDER_TOPIC = 'exit-reminders';
export const OFFSETS_MINUTES = Object.freeze([10, 5, 2, 1, 0]);
/** Lembrete agendado para no máximo 16h à frente (a saída é sempre no mesmo dia). */
export const MAX_AHEAD_MS = 16 * 60 * 60 * 1000;
/** Aviso que chegaria mais de 2 min atrasado é descartado (já não serve). */
export const MAX_LATE_MS = 2 * 60 * 1000;

/** Serviços de push dos navegadores (Chrome/Edge/Android, Firefox, Windows, Safari/iOS). */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^jmt\d+\.google\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/;
const LABEL = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID = /^[A-Za-z0-9-]{8,64}$/;
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

/** @param {unknown} value */
export function isAllowedPushEndpoint(value) {
  if (typeof value !== 'string' || value.length > 1024) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && PUSH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

/**
 * @typedef {{ endpoint: string, keys: { p256dh: string, auth: string } }} PushSubscriptionJSON
 * @typedef {{ id: string, exitAt: string, exitLabel: string, subscription: PushSubscriptionJSON }} ReminderRequest
 */

/**
 * Valida o corpo de POST /api/reminders (entrada externa: nada é confiado).
 * @param {unknown} body
 * @param {number} now epoch ms
 * @returns {{ ok: true, value: ReminderRequest } | { ok: false, error: string }}
 */
export function validateReminderRequest(body, now) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Corpo inválido.' };
  const { id, exitAt, exitLabel, subscription } = /** @type {Record<string, any>} */ (body);
  if (typeof id !== 'string' || !ID.test(id)) return { ok: false, error: 'id inválido.' };
  if (typeof exitLabel !== 'string' || !LABEL.test(exitLabel)) return { ok: false, error: 'exitLabel inválido.' };
  if (typeof exitAt !== 'string' || !ISO_UTC.test(exitAt)) return { ok: false, error: 'exitAt deve ser ISO 8601 em UTC.' };
  const exitMs = Date.parse(exitAt);
  if (Number.isNaN(exitMs) || exitMs <= now || exitMs - now > MAX_AHEAD_MS) return { ok: false, error: 'exitAt fora do intervalo.' };
  const keys = subscription?.keys;
  if (
    !isAllowedPushEndpoint(subscription?.endpoint) ||
    typeof keys?.p256dh !== 'string' || keys.p256dh.length > 200 || !B64URL.test(keys.p256dh) ||
    typeof keys?.auth !== 'string' || keys.auth.length > 64 || !B64URL.test(keys.auth)
  ) {
    return { ok: false, error: 'Inscrição de push inválida.' };
  }
  return {
    ok: true,
    value: { id, exitAt: new Date(exitMs).toISOString(), exitLabel, subscription: { endpoint: subscription.endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } } },
  };
}

/**
 * Avisos ainda no futuro, com o atraso de entrega de cada um.
 * @param {string} exitAt ISO UTC
 * @param {number} now epoch ms
 * @returns {{ minutesLeft: number, sendAt: string, delaySeconds: number }[]}
 */
export function planReminders(exitAt, now) {
  const exitMs = Date.parse(exitAt);
  return OFFSETS_MINUTES.map((minutesLeft) => {
    const sendMs = exitMs - minutesLeft * 60_000;
    return { minutesLeft, sendAt: new Date(sendMs).toISOString(), delaySeconds: Math.round((sendMs - now) / 1000) };
  }).filter((r) => r.delaySeconds >= 0);
}

/** Texto da notificação. @param {number} minutesLeft @param {string} exitLabel */
export function reminderText(minutesLeft, exitLabel) {
  if (minutesLeft === 0) return { title: 'Fim do turno!', body: `São ${exitLabel}. Bata o ponto de saída.` };
  const falta = minutesLeft === 1 ? 'Falta 1 minuto' : `Faltam ${minutesLeft} minutos`;
  return { title: `${falta} para a sua saída`, body: `Bata o ponto de saída às ${exitLabel}.` };
}
