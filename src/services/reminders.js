/**
 * Lembretes de saída por notificação (Web Push): o servidor envia avisos 10, 5, 2 e 1 minuto antes
 * e na hora da saída, mesmo com o site fechado. Este módulo pede permissão, assina o push e agenda a saída do dia.
 *
 * O lembrete "vigente" fica no Cache Storage (lido pelo Service Worker): se a pessoa corrigir o horário,
 * avisos do agendamento antigo chegam com outro id e são descartados.
 *
 * No app Android não há Web Push: o próprio app agenda alarmes (ExitReminder.java) a partir do que syncWidget() envia.
 */
import { calculateExit, exitDate, pontoTime } from '../core/calculations.js';
import { getClockOffset } from '../database/settingsRepository.js';
import { androidApp } from './widget.js';

const PREF_KEY = 'j42h:reminders';
const STATE_CACHE = 'zire-reminder-state';
const STATE_URL = '/__reminder-state.json';

/** @typedef {'unsupported' | 'app-update' | 'ios-install' | 'denied' | 'off' | 'on'} ReminderStatus */

export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone === true;

/** @returns {ReminderStatus} */
export function reminderStatus() {
  const app = androidApp();
  if (app) return app.reminders ? app.reminders() : 'app-update';
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) return isIOS() && !isStandalone() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return localStorage.getItem(PREF_KEY) === 'on' && Notification.permission === 'granted' ? 'on' : 'off';
}

/** "BASE64URL" → Uint8Array (formato pedido por pushManager.subscribe). @param {string} base64 */
function urlBase64ToBytes(base64) {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

async function getSubscription() {
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing) return existing;
  const response = await fetch('./api/push-key');
  if (!response.ok) throw new Error('Notificações indisponíveis no momento. Tente mais tarde.');
  const { publicKey } = await response.json();
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToBytes(publicKey) });
}

/** @typedef {{ id: string, exitAt: string, endpoint?: string }} ReminderState endpoint: inscrição que recebe os avisos (só depois de agendados) */

/** @returns {Promise<ReminderState | null>} */
async function readState() {
  const response = await (await caches.open(STATE_CACHE)).match(STATE_URL);
  return response ? response.json() : null;
}

/** @param {ReminderState | null} state */
async function saveState(state) {
  const cache = await caches.open(STATE_CACHE);
  if (state) await cache.put(STATE_URL, new Response(JSON.stringify(state), { headers: { 'Content-Type': 'application/json' } }));
  else await cache.delete(STATE_URL);
}

/**
 * Pede permissão e liga os lembretes.
 * @returns {Promise<ReminderStatus>}
 */
export async function enableReminders() {
  if (androidApp()) return setAppReminders(true);
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  await getSubscription();
  localStorage.setItem(PREF_KEY, 'on');
  return 'on';
}

/** O app responde com o evento "zire-reminders", depois da pergunta de permissão. @param {boolean} on @returns {Promise<ReminderStatus>} */
async function setAppReminders(on) {
  await new Promise((resolve) => {
    window.addEventListener('zire-reminders', resolve, { once: true });
    androidApp()?.setReminders?.(on);
  });
  return reminderStatus();
}

/** Desliga: cancela a inscrição (avisos pendentes deixam de ser entregues). */
export async function disableReminders() {
  if (androidApp()) return void (await setAppReminders(false));
  localStorage.setItem(PREF_KEY, 'off');
  await saveState(null);
  const registration = await navigator.serviceWorker.ready;
  await (await registration.pushManager.getSubscription())?.unsubscribe();
}

/** Um agendamento por vez: consultas seguidas não se atropelam. @type {Promise<unknown>} */
let queue = Promise.resolve();

/**
 * Garante os avisos para a saída de hoje de quem entrou em `entry` ("HH:MM", horário local).
 * Pode ser chamada de novo à vontade: só agenda se ainda não houver avisos dessa saída para esta inscrição.
 * Não faz nada se os lembretes estiverem desligados ou se a saída já passou.
 * @param {string} entry
 * @param {Date} [now]
 * @returns {Promise<{ exitLabel: string } | null>}
 */
export function scheduleExitReminders(entry, now = new Date()) {
  const result = queue.then(() => schedule(entry, now));
  queue = result.catch(() => {});
  return result;
}

/** @param {string} entry @param {Date} now @returns {Promise<{ exitLabel: string } | null>} */
async function schedule(entry, now) {
  if (reminderStatus() !== 'on') return null;
  const exitLabel = calculateExit(entry);
  // Com o ponto adiantado, a saída chega antes no relógio real, que é o que o servidor usa.
  const offset = await getClockOffset();
  const exit = pontoTime(-offset, exitDate(entry, pontoTime(offset, now.getTime())).getTime());
  const id = crypto.randomUUID();
  const exitAt = exit.toISOString(); // UTC; o texto exibido vai em exitLabel
  if (androidApp()) return exit > now ? { exitLabel } : null;
  if (exit <= now) {
    await saveState({ id, exitAt }); // descarta avisos pendentes de um horário corrigido
    return null;
  }

  const subscription = await getSubscription();
  const { endpoint } = subscription;
  const previous = await readState();
  if (previous?.endpoint === endpoint && previous.exitAt === exitAt) return { exitLabel };

  // O id novo entra antes do envio (um aviso imediato já o encontra e os antigos são descartados);
  // o endpoint, só depois da confirmação: sem ele, a próxima chamada agenda de novo.
  await saveState({ id, exitAt });
  const response = await fetch('./api/reminders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, exitAt, exitLabel, subscription: subscription.toJSON() }),
    keepalive: true, // termina mesmo se a página for fechada
  }).catch(() => null);
  if (!response?.ok) throw new Error('Não foi possível agendar os lembretes de saída. Abra o app de novo para tentar outra vez.');
  await saveState({ id, exitAt, endpoint });
  return { exitLabel };
}
