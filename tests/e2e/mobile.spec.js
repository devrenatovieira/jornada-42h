// Modo celular e Início em telas pequenas (toque, em pé e deitado).
import { test, expect } from '@playwright/test';
import { openApp, trackErrors, consult } from './helpers.js';

const PORTRAIT = [[320, 568], [360, 640], [390, 844], [430, 932]];
const LANDSCAPE = [[568, 320], [667, 375], [844, 390]];

const openPhone = async (browser, [width, height], time = '08:00') => {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.clock.install({ time: new Date(`2026-12-28T${time}:00`) });
  return page;
};
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
/** Distância entre o fim do elemento e o fim da tela (negativa: está abaixo da dobra). */
const roomBelow = (locator) => locator.evaluate((el) => window.innerHeight - el.getBoundingClientRect().bottom);

test('modo celular: escolhido no menu, informa a chegada, some o menu e volta ao Início', async ({ browser }) => {
  const page = await openPhone(browser, [390, 844]);
  const errors = trackErrors(page);
  await openApp(page);
  await page.locator('#nav a', { hasText: 'Modo' }).tap();
  await page.getByRole('button', { name: /^Celular/ }).tap();
  await expect(page).toHaveURL(/#\/celular$/);
  await expect(page.locator('.sidebar')).toBeHidden();
  await expect(page.getByTestId('entry-input')).not.toBeFocused();

  await page.getByTestId('now-button').tap();
  await expect(page.getByTestId('result-exit')).toHaveText('17:24');
  await expect(page.getByTestId('now-button')).toBeHidden();
  await page.getByRole('button', { name: 'Aumentar um minuto' }).tap();
  await expect(page.getByTestId('result-exit')).toHaveText('17:25');
  await expect(page.getByTestId('reminders')).toBeAttached();
  await expect(page.getByTestId('install')).toBeHidden();

  await page.getByRole('link', { name: 'Voltar ao Início' }).tap();
  await expect(page).toHaveURL(/#\/dashboard$/);
  await expect(page.locator('.sidebar')).toBeVisible();
  expect(errors).toEqual([]);
  await page.context().close();
});

test('modo celular: saída e chegada cabem na primeira tela, em pé e deitado', async ({ browser }) => {
  await Promise.all(
    [...PORTRAIT, ...LANDSCAPE].map(async (size) => {
      const page = await openPhone(browser, size);
      // Pior caso do cabeçalho: tempo em Manaus ao lado da data.
      await page.route('**/api/weather', (route) => route.fulfill({ json: { kind: 'clouds', label: 'Parcialmente nublado', temp: 31 } }));
      await openApp(page, '/celular');
      const label = size.join('x');
      expect(await noSideScroll(page), label).toBe(true);
      await page.getByTestId('entry-input').fill('07:42');
      await expect(page.locator('.ring')).toBeVisible();
      expect(await noSideScroll(page), label).toBe(true);
      expect(await roomBelow(page.locator('.home__entry')), label).toBeGreaterThanOrEqual(0);
      // O círculo não invade a borda do próprio cartão.
      const inside = await page.locator('.ring').evaluate((ring) => {
        const r = ring.getBoundingClientRect();
        const box = /** @type {HTMLElement} */ (ring.closest('.display__result')).getBoundingClientRect();
        return r.top >= box.top && r.bottom <= box.bottom && r.left >= box.left && r.right <= box.right;
      });
      expect(inside, label).toBe(true);
      await page.context().close();
    }),
  );
});

test('início no celular: saída na primeira tela, toque de 44px, teclado fecha com o horário completo', async ({ browser }) => {
  await Promise.all(
    PORTRAIT.map(async (size) => {
      const page = await openPhone(browser, size, '10:00');
      await openApp(page);
      const label = size.join('x');
      const input = page.getByTestId('entry-input');
      await expect(input).not.toBeFocused();
      await input.tap();
      await input.pressSequentially('0742');
      await expect(input).not.toBeFocused();
      await expect(page.getByTestId('result-exit')).toHaveText('17:06');
      const nav = await page.locator('.sidebar').boundingBox();
      expect(await roomBelow(page.getByTestId('result-exit')), label).toBeGreaterThanOrEqual(nav?.height ?? 0);
      const small = await page.locator('.app :is(a, button, input):visible').evaluateAll((els) =>
        els.filter((el) => el.getBoundingClientRect().height < 43.5 || el.getBoundingClientRect().width < 43.5).map((el) => el.className),
      );
      expect(small, label).toEqual([]);
      await page.context().close();
    }),
  );
});

test('todas as telas: sem rolagem horizontal, em pé e deitado', async ({ browser }) => {
  await Promise.all(
    [[320, 568], [390, 844], [568, 320], [844, 390]].map(async (size) => {
      const page = await openPhone(browser, size);
      for (const route of ['/dashboard', '/tabela', '/historico', '/configuracoes', '/painel', '/pc', '/celular']) {
        await openApp(page, route);
        await expect(page.locator('.page > *').first()).toBeVisible();
        expect(await noSideScroll(page), `${route} ${size.join('x')}`).toBe(true);
      }
      await page.context().close();
    }),
  );
});

test('modo celular: oferece instalar quando o navegador permite', async ({ browser }) => {
  const page = await openPhone(browser, [390, 844]);
  await openApp(page, '/celular');
  await consult(page, '07:42');
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(event, { prompt: async () => { document.body.dataset.prompted = 'true'; } });
    window.dispatchEvent(event);
  });
  await page.getByRole('button', { name: 'Instalar' }).tap();
  await expect(page.locator('body')).toHaveAttribute('data-prompted', 'true');
  await expect(page.getByTestId('install')).toBeHidden();
  await page.context().close();
});

test('computador: a saudação completa tem um tamanho só', async ({ page }) => {
  await openApp(page);
  await expect(page.getByTestId('greeting')).toHaveText('Olá! Bem-vindo ao Zire Timer.');
  const sizes = await page.getByTestId('greeting').evaluate((h1) => [h1, h1.querySelector('span')].map((el) => el && getComputedStyle(el).fontSize));
  expect(sizes[0]).toBe(sizes[1]);
});
