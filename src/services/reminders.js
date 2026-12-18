/**
 * Lembretes de saída por notificação (Web Push): o servidor envia avisos 10, 5, 2 e 1 minuto antes
 * da saída, mesmo com o site fechado. Este módulo pede permissão, assina o push e agenda a saída do dia.
 *
 * O lembrete "vigente" fica no Cache Storage (lido pelo Service Worker): se a pessoa corrigir o horário,
 * avisos do agendamento antigo chegam com outro id e são descartados.
 */
import { calculateExit, parseTime } from '../core/calculations.js';

const PREF_KEY = 'j42h:reminders';
const STATE_CACHE = 'zire-reminder-state';
const STATE_URL = '/__reminder-state.json';

/** @typedef {'unsupported' | 'ios-install' | 'denied' | 'off' | 'on'} ReminderStatus */

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone === true;

/** @returns {ReminderStatus} */
export function reminderStatus() {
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

/** @param {{ id: string, exitAt: string } | null} state */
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
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  await getSubscription();
  localStorage.setItem(PREF_KEY, 'on');
  return 'on';
}

/** Desliga: cancela a inscrição (avisos pendentes deixam de ser entregues). */
export async function disableReminders() {
  localStorage.setItem(PREF_KEY, 'off');
  await saveState(null);
  const registration = await navigator.serviceWorker.ready;
  await (await registration.pushManager.getSubscription())?.unsubscribe();
}

/**
 * Agenda os avisos para a saída de hoje de quem entrou em `entry` ("HH:MM", horário local).
 * Não faz nada se os lembretes estiverem desligados ou se a saída já passou.
 * @param {string} entry
 * @param {Date} [now]
 * @returns {Promise<{ exitLabel: string } | null>}
 */
export async function scheduleExitReminders(entry, now = new Date()) {
  if (reminderStatus() !== 'on') return null;
  const exitLabel = calculateExit(entry);
  const minutes = parseTime(exitLabel);
  const exit = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(minutes / 60), minutes % 60);
  if (exit.getTime() <= now.getTime() + 60_000) return null;

  const subscription = await getSubscription();
  const id = crypto.randomUUID();
  const exitAt = exit.toISOString(); // UTC; o texto exibido vai em exitLabel
  await saveState({ id, exitAt });
  const response = await fetch('./api/reminders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, exitAt, exitLabel, subscription: subscription.toJSON() }),
  });
  if (!response.ok) throw new Error('Não foi possível agendar os lembretes de saída.');
  return { exitLabel };
}
