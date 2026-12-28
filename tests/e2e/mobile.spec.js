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

test('modo celular: só o contador; a chegada vem do Início', async ({ browser }) => {
  const page = await openPhone(browser, [390, 844]);
  const errors = trackErrors(page);
  await openApp(page);
  await page.locator('#nav a', { hasText: 'Modo' }).tap();
  await page.getByRole('button', { name: /^Celular/ }).tap();
  await expect(page).toHaveURL(/#\/celular$/);
  await expect(page.locator('.sidebar')).toBeHidden();
  await expect(page.locator('.ring')).toHaveCount(0);

  // Sem chegada: o atalho leva ao Início.
  await page.getByRole('link', { name: 'Informar chegada' }).tap();
  await expect(page).toHaveURL(/#\/dashboard$/);
  await consult(page, '07:42');
  await expect(page.locator('.recent__item')).toHaveCount(1);

  await openApp(page, '/celular');
  await expect(page.getByTestId('result-exit')).toHaveText('17:06');
  const count = page.locator('.ring__center strong');
  await expect(count).toHaveText(/^09:0[56]:\d\d$/);
  const before = await count.textContent();
  await page.clock.runFor(3000);
  await expect(count).not.toHaveText(before ?? '');
  await expect(page.locator('.app :is(button, a):visible')).toHaveCount(1); // só o de tela cheia
  await expect(page.locator('.app :is(input, .home__panel, .display__notice, .display__clock, footer):visible')).toHaveCount(0);

  await openApp(page);
  await expect(page.locator('.sidebar')).toBeVisible();
  expect(errors).toEqual([]);
  await page.context().close();
});

test('modo celular: o contador cabe na tela sem rolar, em pé e deitado', async ({ browser }) => {
  await Promise.all(
    [...PORTRAIT, ...LANDSCAPE].map(async (size) => {
      const page = await openPhone(browser, size);
      const label = size.join('x');
      const fits = () => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth);
      await openApp(page, '/celular');
      await expect(page.getByRole('link', { name: 'Informar chegada' })).toBeInViewport({ ratio: 1 });
      expect(await fits(), label).toBe(true);
      await openApp(page);
      await consult(page, '07:42');
      await expect(page.locator('.recent__item')).toHaveCount(1);
      await openApp(page, '/celular');
      await expect(page.locator('.ring')).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId('result-exit')).toBeInViewport({ ratio: 1 });
      expect(await fits(), label).toBe(true);
      const overlap = await page.evaluate(() => {
        const [a, b, c] = ['.ring', '.home__exit', '.display__fs'].map((sel) => /** @type {Element} */ (document.querySelector(sel)).getBoundingClientRect());
        const hit = (p, q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom;
        return hit(a, b) || hit(a, c) || hit(b, c);
      });
      expect(overlap, label).toBe(false);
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
        els.filter((el) => el.isConnected && (el.getBoundingClientRect().height < 43.5 || el.getBoundingClientRect().width < 43.5)).map((el) => el.className),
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

test('computador: a saudação completa tem um tamanho só', async ({ page }) => {
  await openApp(page);
  await expect(page.getByTestId('greeting')).toHaveText('Olá! Bem-vindo ao Zire Timer.');
  const sizes = await page.getByTestId('greeting').evaluate((h1) => [h1, h1.querySelector('span')].map((el) => el && getComputedStyle(el).fontSize));
  expect(sizes[0]).toBe(sizes[1]);
});

test('modo celular: sempre em tela cheia, o botão alterna, um toque volta e o voltar do celular leva ao Início', async ({ browser }) => {
  const page = await openPhone(browser, [390, 844]);
  const isFull = () => page.evaluate(() => Boolean(document.fullscreenElement));
  await openApp(page);
  await consult(page, '07:42');
  await page.locator('#nav a', { hasText: 'Modo' }).tap();
  await page.getByRole('button', { name: /^Celular/ }).tap();
  await expect(page.locator('.ring')).toBeVisible();
  await expect.poll(isFull).toBe(true);

  await page.getByRole('button', { name: 'Sair da tela cheia' }).tap();
  await expect.poll(isFull).toBe(false);
  await page.locator('.ring').tap();
  await expect.poll(isFull).toBe(true);

  await page.goBack();
  await expect(page).toHaveURL(/#\/dashboard$/);
  await expect.poll(isFull).toBe(false);

  // Do Início já em tela cheia, ela continua no modo celular.
  await page.getByRole('button', { name: 'Tela cheia', exact: true }).tap();
  await expect.poll(isFull).toBe(true);
  await page.evaluate(() => { location.hash = '/celular'; });
  await expect(page.locator('.ring')).toBeVisible();
  await page.waitForTimeout(300);
  expect(await isFull()).toBe(true);
  await page.context().close();
});

test('painel no celular: o primeiro toque entra em tela cheia', async ({ browser }) => {
  const page = await openPhone(browser, [390, 844]);
  await openApp(page, '/painel');
  await page.getByRole('button', { name: '7', exact: true }).tap();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  await page.context().close();
});

test('iPhone: sem tela cheia no navegador, o modo celular explica como instalar', async ({ browser }) => {
  const page = await openPhone(browser, [390, 844]);
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { value: false });
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' });
  });
  await openApp(page, '/celular');
  await expect(page.locator('.home__hint')).toContainText('Adicionar à Tela de Início');
  await expect(page.locator('.display__fs')).toHaveCount(0);
  await page.context().close();
});
