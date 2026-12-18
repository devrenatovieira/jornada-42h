/** Consumidor do tópico "exit-reminders": envia o push na hora marcada. */
import { handleCallback } from '@vercel/queue';
import { sendNotification, setVapidDetails } from 'web-push';
import { MAX_LATE_MS, reminderText } from '../_lib/reminders.js';

const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT = 'https://jornada-42h.vercel.app' } = process.env;
if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

/**
 * @typedef {{ id: string, exitLabel: string, minutesLeft: number, sendAt: string,
 *   subscription: { endpoint: string, keys: { p256dh: string, auth: string } } }} ReminderMessage
 */

export const POST = handleCallback(
  /** @param {ReminderMessage} message */
  async (message, metadata) => {
    if (Date.now() - Date.parse(message.sendAt) > MAX_LATE_MS) {
      console.warn('lembrete atrasado descartado', metadata.messageId);
      return;
    }
    const { title, body } = reminderText(message.minutesLeft, message.exitLabel);
    const payload = JSON.stringify({ id: message.id, title, body, minutesLeft: message.minutesLeft, exitLabel: message.exitLabel });
    try {
      await sendNotification(message.subscription, payload, { TTL: 120, urgency: 'high' });
    } catch (error) {
      const status = /** @type {{ statusCode?: number }} */ (error).statusCode;
      // Inscrição cancelada/expirada (notificações desativadas): nada a fazer, confirma a mensagem.
      if (status === 404 || status === 410) return;
      throw error;
    }
  },
  {
    // Push é urgente: tenta de novo rápido, no máximo 3 vezes.
    retry: (_error, metadata) => (metadata.deliveryCount >= 3 ? { acknowledge: true } : { afterSeconds: 10 }),
  },
);
