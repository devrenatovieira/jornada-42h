import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

// A gravação de trace às vezes engole o push simulado pelo DevTools (só pode ser desligada por arquivo).
test.use({ trace: 'off' });

test('service worker: push mostra o aviso e descarta o de um horário antigo', async ({ page, context }) => {
  await context.grantPermissions(['notifications']);
  await openApp(page);
  // "ready" chega ainda em "activating": espera ativar de vez, senão o push simulado pode se perder.
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated');
  const cdp = await context.newCDPSession(page);
  /** @type {string} */
  const registrationId = await new Promise((resolve) => {
    cdp.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const reg = registrations.find((r) => !r.isDeleted);
      if (reg) resolve(reg.registrationId);
    });
    void cdp.send('ServiceWorker.enable');
  });
  const origin = new URL(page.url()).origin;
  const push = (data) => cdp.send('ServiceWorker.deliverPushMessage', { origin, registrationId, data: JSON.stringify(data) });
  const titles = () =>
    page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => `${n.tag}|${n.title}|${n.body}`));

  // Lembrete vigente = "atual": o aviso aparece.
  await page.evaluate(async () => {
    const cache = await caches.open('zire-reminder-state');
    await cache.put('/__reminder-state.json', new Response(JSON.stringify({ id: 'atual', exitAt: new Date().toISOString() })));
  });
  await push({ id: 'atual', title: 'Faltam 5 minutos para a sua saída', body: 'Bata o ponto de saída às 17:06.', minutesLeft: 5 });
  await expect.poll(titles).toEqual(['zire-exit|Faltam 5 minutos para a sua saída|Bata o ponto de saída às 17:06.']);

  // Aviso de um agendamento antigo: não substitui o vigente.
  await push({ id: 'antigo', title: 'Faltam 2 minutos para a sua saída', body: 'Bata o ponto de saída às 16:50.', minutesLeft: 2 });
  await page.waitForTimeout(500);
  expect(await titles()).toEqual(['zire-exit|Faltam 5 minutos para a sua saída|Bata o ponto de saída às 17:06.']);
});
