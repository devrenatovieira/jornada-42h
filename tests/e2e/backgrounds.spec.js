// Fundos: temas do sistema e imagens do usuário.
import { test, expect } from '@playwright/test';
import { openApp, trackErrors } from './helpers.js';

const backdrop = (page) => page.locator('html');
const option = (page, name) => page.locator('.backdrop', { hasText: name });
const skyImage = (page) => page.locator('.sky').evaluate((el) => getComputedStyle(el).backgroundImage);

/** PNG de uma cor, gerado no navegador. */
async function png(page, width, height, color) {
  const base64 = await page.evaluate(
    ([w, h, c]) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, w, h);
      return canvas.toDataURL('image/png').split(',')[1];
    },
    [width, height, color],
  );
  return Buffer.from(base64, 'base64');
}

const upload = (page, name, buffer) => page.getByTestId('background-file').setInputFiles({ name, mimeType: 'image/png', buffer });

test('fundo: os 6 temas do sistema se aplicam, persistem e voltam ao padrão', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page, '/configuracoes');
  await expect(page.locator('.backdrop')).toHaveCount(7);
  await expect(option(page, 'Manaus ao vivo').locator('input')).toBeChecked();

  for (const [name, id] of [['Aurora', 'aurora'], ['Floresta', 'floresta'], ['Encontro das Águas', 'encontro-das-aguas'], ['Galáxia', 'galaxia'], ['Pôr do sol', 'por-do-sol'], ['Grafite', 'grafite']]) {
    await option(page, name).click();
    await expect(backdrop(page)).toHaveAttribute('data-backdrop', id);
    expect(await skyImage(page)).toContain(`/assets/fundos/${id}.svg`);
  }

  await openApp(page);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await expect(backdrop(page)).toHaveAttribute('data-backdrop', 'grafite');
  await expect(page.locator('.sky')).toBeVisible();
  await expect(page.locator('.sky__city').first()).toBeHidden();

  await openApp(page, '/configuracoes');
  await option(page, 'Manaus ao vivo').click();
  await openApp(page);
  await expect(page.locator('.sky__city').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('fundo: até 3 imagens do usuário, reduzidas, persistentes e removíveis', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page, '/configuracoes');
  const count = page.getByTestId('background-count');
  await expect(count).toHaveText('0 de 3 imagens suas');

  await upload(page, 'praia.png', await png(page, 4000, 2000, '#fff'));
  await expect(count).toHaveText('1 de 3 imagens suas');
  await expect(option(page, 'praia').locator('input')).toBeChecked();
  await expect(backdrop(page)).toHaveAttribute('data-backdrop', 'custom');
  expect(await skyImage(page)).toContain('url("blob:');
  const stored = await page.evaluate(async () => {
    const [b] = await (await import('/src/database/backgroundsRepository.js')).listBackgrounds();
    const { width, height } = await createImageBitmap(b.image);
    return { width, height, type: b.image.type };
  });
  expect(stored).toEqual({ width: 2560, height: 1280, type: 'image/jpeg' });

  // Nome de arquivo com HTML aparece como texto.
  await upload(page, '<b>serra.png', await png(page, 40, 30, '#24507a'));
  await expect(option(page, '<b>serra')).toBeVisible();
  await upload(page, 'rio.png', await png(page, 40, 30, '#7a5024'));
  await expect(count).toContainText('3 de 3');
  await expect(page.getByRole('button', { name: 'Adicionar imagem' })).toBeDisabled();
  const extra = await page.evaluate(async () => {
    const repo = await import('/src/database/backgroundsRepository.js');
    return repo.addBackground('quarta', new Blob(['x'])).then(() => 'gravou', (e) => e.message);
  });
  expect(extra).toContain('Você já tem 3 imagens');

  await openApp(page);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  expect(await skyImage(page)).toContain('url("blob:');

  // Remover a que está em uso volta ao padrão.
  await openApp(page, '/configuracoes');
  await page.getByRole('button', { name: 'Remover rio' }).click();
  await page.getByRole('button', { name: 'Remover', exact: true }).click();
  await expect(count).toHaveText('2 de 3 imagens suas');
  await expect(backdrop(page)).toHaveAttribute('data-backdrop', 'manaus');
  await expect(option(page, 'Manaus ao vivo').locator('input')).toBeChecked();

  // Apagar todos os dados leva as imagens junto.
  await option(page, 'praia').click();
  await expect(backdrop(page)).toHaveAttribute('data-backdrop', 'custom');
  await page.getByRole('button', { name: 'Apagar todos os dados' }).click();
  await page.getByRole('button', { name: 'Apagar tudo' }).click();
  await expect(count).toHaveText('0 de 3 imagens suas');
  await expect(backdrop(page)).toHaveAttribute('data-backdrop', 'manaus');
  expect(errors).toEqual([]);
});

test('fundo no celular: ilustração vertical, barra do navegador na cor do tema e sem rolagem horizontal', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const barColor = () => page.locator('meta[name="theme-color"]').getAttribute('content');
  await openApp(page, '/configuracoes');
  await option(page, 'Aurora').tap();
  await expect(backdrop(page)).toHaveAttribute('data-backdrop', 'aurora');
  expect(await skyImage(page)).toContain('/assets/fundos/aurora-celular.svg');
  const thumb = option(page, 'Aurora').locator('img');
  expect(await thumb.evaluate((img) => img.currentSrc)).toContain('aurora-celular.svg');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await barColor()).toBe('#005B35');
  await openApp(page);
  await expect.poll(barColor).toBe('rgb(5, 15, 26)');
  await context.close();
});

test('fundo: arquivo que não é imagem é recusado', async ({ page }) => {
  await openApp(page, '/configuracoes');
  await upload(page, 'falso.png', Buffer.from('não sou uma imagem'));
  await expect(page.locator('.toast--error')).toContainText('Não foi possível abrir este arquivo');
  await expect(page.getByTestId('background-count')).toHaveText('0 de 3 imagens suas');
  await expect(page.getByRole('button', { name: 'Adicionar imagem' })).toBeEnabled();
});

test('banco v2 → v3 mantém os dados e permite adicionar fundos', async ({ page }) => {
  await page.goto('/manifest.json');
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('Jornada42hDB', 2);
        req.onupgradeneeded = () => {
          const db = req.result;
          db.createObjectStore('users', { keyPath: 'id' }).put({ id: 'local-profile', name: 'Ana Lima' });
          db.createObjectStore('settings', { keyPath: 'id' }).put({ id: 'app-settings', theme: 'dark' });
          const history = db.createObjectStore('history', { keyPath: 'id' });
          history.createIndex('createdAt', 'createdAt');
          history.createIndex('dateEntry', ['date', 'entry'], { unique: true });
          history.put({ id: 'h1', date: '2026-12-10', entry: '07:42', exit: '17:06', createdAt: '2026-12-10T12:00:00.000Z' });
        };
        req.onsuccess = () => {
          req.result.close();
          resolve(undefined);
        };
        req.onerror = () => reject(req.error);
      }),
  );
  await openApp(page);
  await expect(page.getByTestId('greeting')).toHaveText('Olá, Ana!');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.recent__item')).toHaveCount(1);
  await openApp(page, '/configuracoes');
  await upload(page, 'praia.png', await png(page, 40, 30, '#fff'));
  await expect(page.getByTestId('background-count')).toHaveText('1 de 3 imagens suas');
});
