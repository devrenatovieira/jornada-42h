/** POST /api/reminders — agenda os avisos de saída (10, 5, 2 e 1 min antes e na hora) no Vercel Queues. */
import { send } from '@vercel/queue';
import { REMINDER_TOPIC, planReminders, validateReminderRequest } from './_lib/reminders.js';

const MAX_BODY_BYTES = 4096;
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

/** @param {Request} request */
export async function POST(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json({ error: 'Corpo muito grande.' }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'JSON inválido.' }, 400);
  }
  const now = Date.now();
  const check = validateReminderRequest(body, now);
  if (!check.ok) return json({ error: check.error }, 400);

  const { id, exitLabel, subscription } = check.value;
  const plan = planReminders(check.value.exitAt, now);
  await Promise.all(
    plan.map(({ minutesLeft, sendAt, delaySeconds }) =>
      send(
        REMINDER_TOPIC,
        { id, exitLabel, minutesLeft, sendAt, subscription },
        {
          delaySeconds,
          retentionSeconds: Math.min(604_800, Math.max(3600, delaySeconds + 3600)),
          idempotencyKey: `${id}-${minutesLeft}`,
        },
      ),
    ),
  );
  return json({ scheduled: plan.map((r) => r.minutesLeft) }, 201);
}
