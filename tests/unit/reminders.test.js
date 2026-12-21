// Regras dos lembretes de saída (api/_lib/reminders.js). Executar: npm run test:unit
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { planReminders, validateReminderRequest, isAllowedPushEndpoint, reminderText } from '../../api/_lib/reminders.js';

const NOW = Date.parse('2026-12-18T11:00:00Z'); // 07:00 em Manaus (UTC-4)
const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc123', keys: { p256dh: 'BOr1-_x', auth: 'k3y_-' } };
const valid = { id: '0b7c5f1e-1111-4a2b-9c3d-123456789abc', exitAt: '2026-12-18T21:06:00.000Z', exitLabel: '17:06', subscription };

describe('planReminders', () => {
  test('agenda 10, 5, 2 e 1 minuto antes e na hora da saída', () => {
    assert.deepEqual(planReminders(valid.exitAt, NOW), [
      { minutesLeft: 10, sendAt: '2026-12-18T20:56:00.000Z', delaySeconds: 35760 },
      { minutesLeft: 5, sendAt: '2026-12-18T21:01:00.000Z', delaySeconds: 36060 },
      { minutesLeft: 2, sendAt: '2026-12-18T21:04:00.000Z', delaySeconds: 36240 },
      { minutesLeft: 1, sendAt: '2026-12-18T21:05:00.000Z', delaySeconds: 36300 },
      { minutesLeft: 0, sendAt: '2026-12-18T21:06:00.000Z', delaySeconds: 36360 },
    ]);
  });
  test('pula avisos que já passaram', () => {
    const now = Date.parse('2026-12-18T21:03:00Z');
    assert.deepEqual(planReminders(valid.exitAt, now).map((r) => r.minutesLeft), [2, 1, 0]);
  });
});

describe('validateReminderRequest', () => {
  test('aceita pedido válido', () => {
    const r = validateReminderRequest(valid, NOW);
    assert.equal(r.ok, true);
  });
  for (const [name, change] of [
    ['exitAt sem Z (não UTC)', { exitAt: '2026-12-18T17:06:00' }],
    ['exitAt no passado', { exitAt: '2026-12-18T10:00:00Z' }],
    ['exitAt muito à frente', { exitAt: '2026-12-20T10:00:00Z' }],
    ['exitLabel inválido', { exitLabel: '25:00' }],
    ['id inválido', { id: '<script>' }],
    ['endpoint fora dos serviços de push', { subscription: { ...subscription, endpoint: 'https://evil.example.com/x' } }],
    ['endpoint http', { subscription: { ...subscription, endpoint: 'http://fcm.googleapis.com/fcm/send/abc' } }],
    ['chaves ausentes', { subscription: { endpoint: subscription.endpoint } }],
  ]) {
    test(`recusa: ${name}`, () => assert.equal(validateReminderRequest({ ...valid, ...change }, NOW).ok, false));
  }
  test('recusa corpo não-objeto', () => assert.equal(validateReminderRequest('x', NOW).ok, false));
});

test('serviços de push aceitos', () => {
  for (const url of [
    'https://fcm.googleapis.com/fcm/send/x',
    'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://wns2-bl2p.notify.windows.com/w/?token=x',
    'https://web.push.apple.com/x',
    'https://jmt17.google.com/fcm/send/x',
  ]) assert.ok(isAllowedPushEndpoint(url), url);
  assert.equal(isAllowedPushEndpoint('https://fcm.googleapis.com.evil.com/x'), false);
  assert.equal(isAllowedPushEndpoint('https://jmt17.google.com.evil.com/x'), false);
});

test('texto da notificação', () => {
  assert.deepEqual(reminderText(10, '17:06'), { title: 'Faltam 10 minutos para a sua saída', body: 'Bata o ponto de saída às 17:06.' });
  assert.equal(reminderText(1, '17:06').title, 'Falta 1 minuto para a sua saída');
  assert.deepEqual(reminderText(0, '17:06'), { title: 'Fim do turno!', body: 'São 17:06. Bata o ponto de saída.' });
});
