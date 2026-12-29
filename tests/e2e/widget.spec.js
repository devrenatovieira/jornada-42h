// Ponte com o widget do app Android (window.ZireAndroid) e oferta do APK.
import { test, expect } from '@playwright/test';
import { openApp, trackErrors, consult } from './helpers.js';
import { APK_VERSION } from '../../src/services/widget.js';

/** Simula o app: guarda a chegada como o lado Android (ShiftStore) e registra o que a página envia. */
async function fakeApp(page, { arrival = '', pending = false, version = APK_VERSION, reminders = 'on' } = {}) {
  await page.clock.install({ time: new Date('2026-12-28T08:00:00') });
  await page.addInitScript(({ version, reminders, ...initial }) => {
    const calls = { shifts: [], pinned: 0, files: [] };
    const load = () => JSON.parse(sessionStorage.getItem('native') ?? JSON.stringify(initial));
    const save = (state) => sessionStorage.setItem('native', JSON.stringify(state));
    Object.assign(window, {
      calls,
      arriveOnWidget: (arrival) => save({ arrival, pending: true }),
      ZireAndroid: {
        arrival: () => load().arrival,
        arrivalPending: () => load().pending,
        confirmArrival: () => save({ ...load(), pending: false }),
        setShift: (...args) => {
          if (load().pending) return;
          save({ arrival: args[1], pending: false });
          calls.shifts.push(args);
        },
        addWidget: () => { calls.pinned += 1; return true; },
        saveJson: (name, content) => calls.files.push([name, content]),
        // O app 1.0 não tinha estes.
        ...(version !== '1.0' && {
          version: () => version,
          reminders: () => reminders,
          setReminders: (on) => {
            reminders = on ? 'on' : 'off';
            setTimeout(() => window.dispatchEvent(new Event('zire-reminders')));
          },
        }),
      },
    });
  }, { arrival, pending, version, reminders });
}
const lastShift = (page) => page.evaluate(() => window.calls.shifts.at(-1));

test('widget: a chegada do Início vai para o widget, e excluir no histórico a remove', async ({ page }) => {
  const errors = trackErrors(page);
  await fakeApp(page);
  await openApp(page);
  await expect.poll(() => lastShift(page)).toEqual(['2026-12-28', '', '07:00', '08:30', 0]);
  await consult(page, '07:42');
  await expect.poll(() => lastShift(page)).toEqual(['2026-12-28', '07:42', '07:00', '08:30', 0]);
  await expect(page.getByTestId('reminders')).toContainText('na hora da saída das 17:06, mesmo com o app fechado');

  await page.locator('#nav a', { hasText: 'Histórico' }).click();
  await page.locator('[data-delete]').click();
  await expect.poll(() => lastShift(page)).toEqual(['2026-12-28', '', '07:00', '08:30', 0]);
  expect(errors).toEqual([]);
});

test('widget: "Cheguei agora" marcado lá aparece no Início, ao abrir e ao voltar para o app', async ({ page }) => {
  await fakeApp(page, { arrival: '07:15', pending: true });
  await openApp(page);
  await expect(page.getByTestId('result-exit')).toHaveText('16:39');
  await expect(page.locator('.recent__item')).toHaveCount(1);

  await page.evaluate(() => {
    window.arriveOnWidget('07:50');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByTestId('result-exit')).toHaveText('17:14');
  await expect.poll(() => lastShift(page)).toEqual(['2026-12-28', '07:50', '07:00', '08:30', 0]);
});

test('widget: se o app fechar antes de gravar, a chegada não se perde e volta para o Início', async ({ page }) => {
  // Já lida (sem pendência), mas a gravação da página se perdeu: o histórico daqui está vazio.
  await fakeApp(page, { arrival: '07:50', pending: false });
  await openApp(page);
  await expect(page.getByTestId('result-exit')).toHaveText('17:14');
  await expect.poll(() => lastShift(page)).toEqual(['2026-12-28', '07:50', '07:00', '08:30', 0]);
});

test('widget: um horário corrigido no Início vale mais que o do widget já confirmado', async ({ page }) => {
  await fakeApp(page);
  await openApp(page);
  await consult(page, '07:42');
  await expect.poll(() => lastShift(page)).toEqual(['2026-12-28', '07:42', '07:00', '08:30', 0]);
  await consult(page, '07:45');
  await expect.poll(() => lastShift(page)).toEqual(['2026-12-28', '07:45', '07:00', '08:30', 0]);
  await page.reload();
  await expect(page.getByTestId('result-exit')).toHaveText('17:09');
});

test('widget: configurações do ponto, botão de adicionar e exportação pelo app', async ({ page }) => {
  await fakeApp(page);
  await openApp(page, '/configuracoes');
  await page.locator('#clock-offset').fill('5');
  await page.getByRole('button', { name: 'Salvar minutos' }).click();
  await expect.poll(() => lastShift(page)).toEqual(['2026-12-28', '', '07:00', '08:30', 5]);
  await page.getByRole('button', { name: 'Adicionar widget' }).click();
  expect(await page.evaluate(() => window.calls.pinned)).toBe(1);
  await page.getByRole('button', { name: /Exportar dados/ }).click();
  await expect.poll(() => page.evaluate(() => window.calls.files[0]?.[0])).toBe('jornada-42h-backup-2026-12-28.json');
});

test('widget: o APK só é oferecido no Android, e baixa pelo Service Worker sem virar página', async ({ page, browser, baseURL }) => {
  await openApp(page, '/configuracoes');
  await expect(page.getByTestId('widget-card')).toHaveCount(0);

  const context = await browser.newContext({ baseURL, userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) Chrome/140 Mobile', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const phone = await context.newPage();
  await openApp(phone, '/configuracoes');
  await phone.evaluate(() => navigator.serviceWorker.ready);
  await phone.reload();
  await expect(phone.locator('body')).toHaveAttribute('data-ready', 'true');
  await expect(phone.getByTestId('widget-card')).toContainText(`Versão ${APK_VERSION}`);
  const [download] = await Promise.all([phone.waitForEvent('download'), phone.getByRole('link', { name: /Baixar app/ }).tap()]);
  expect(download.suggestedFilename()).toBe('zire-timer.apk');
  const head = await phone.evaluate(async () => {
    const bytes = new Uint8Array(await (await fetch('/downloads/zire-timer.apk')).arrayBuffer());
    return String.fromCharCode(bytes[0], bytes[1]);
  });
  expect(head).toBe('PK');
  await context.close();
});

test('app Android: sem animações contínuas nem vídeo em loop, para poupar bateria', async ({ page }) => {
  await fakeApp(page, { arrival: '07:15', pending: true });
  await openApp(page);
  await expect(page.getByTestId('countdown')).toBeVisible();
  const endless = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations === Infinity)
        .map((a) => /** @type {CSSAnimation} */ (a).animationName),
    );
  for (const weather of ['clear', 'storm']) {
    await page.evaluate((kind) => { document.body.dataset.weather = kind; }, weather);
    expect(await endless()).toEqual([]);
  }
  await page.locator('.ring').evaluate((ring) => ring.classList.add('is-final'));
  expect(await endless()).toEqual([]);

  const replayed = await page.locator('.display__logo').evaluate((video) => {
    let plays = 0;
    video.play = async () => { plays += 1; };
    video.dispatchEvent(new Event('ended'));
    return plays;
  });
  expect(replayed).toBe(0);
});

test('contador: parado com a tela oculta e certo ao voltar', async ({ page }) => {
  await fakeApp(page, { arrival: '07:15', pending: true });
  await openApp(page);
  const time = page.locator('.ring__center strong');
  const setVisibility = (state) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await setVisibility('hidden');
  const before = await time.textContent();
  await page.clock.runFor(60_000);
  await expect(time).toHaveText(before);
  await setVisibility('visible');
  await expect(time).not.toHaveText(before);
});

test('app Android: lembretes pedem a permissão, ligam e desligam pelo próprio app, mesmo sem internet', async ({ page, context }) => {
  await fakeApp(page, { arrival: '07:42', pending: true, reminders: 'denied' });
  await openApp(page);
  await context.setOffline(true);
  const box = page.getByTestId('reminders');
  await expect(box).toContainText('Falta permitir as notificações');
  await box.getByRole('button', { name: 'Permitir notificações' }).click();
  await expect(box).toContainText('saída das 17:06');
  await box.getByRole('button', { name: 'Desativar' }).click();
  await expect(box.getByRole('button', { name: 'Avisar na saída' })).toBeVisible();
});

test('app Android: o antigo oferece a versão nova; o atual mostra a sua', async ({ page }) => {
  await fakeApp(page, { version: '1.0' });
  await openApp(page);
  const link = page.getByTestId('reminders').getByRole('link', { name: `Baixar versão ${APK_VERSION}` });
  await expect(link).toHaveAttribute('href', /^http:.*\/downloads\/zire-timer\.apk$/);
  await openApp(page, '/configuracoes');
  await expect(page.getByTestId('app-version')).toContainText(`Há uma versão nova: ${APK_VERSION}`);
});

test('app Android: na versão atual não pede atualização', async ({ page }) => {
  await fakeApp(page);
  await openApp(page, '/configuracoes');
  await expect(page.getByTestId('app-version')).toContainText(`${APK_VERSION} (a mais nova)`);
});
