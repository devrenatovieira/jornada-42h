import { test, expect, chromium } from '@playwright/test';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openApp, trackErrors, consult } from './helpers.js';
import { chromiumLaunchOptions } from '../../scripts/browser.mjs';

test.describe('Dashboard: consulta da saída', () => {
  for (const [entry, exit] of [
    ['07:00', '16:24'],
    ['07:05', '16:29'],
    ['07:42', '17:06'],
    ['08:00', '17:24'],
    ['08:30', '17:54'],
  ]) {
    test(`entrada ${entry} = saída ${exit}`, async ({ page }) => {
      const errors = trackErrors(page);
      await openApp(page);
      await page.getByTestId('entry-input').fill(entry);
      await expect(page.getByTestId('result-exit')).toHaveText(exit);
      expect(errors).toEqual([]);
    });
  }

  for (const [entry, message] of [
    ['06:59', 'Entrada não permitida antes de 07:00.'],
    ['08:31', 'Entrada não permitida depois de 08:30.'],
  ]) {
    test(`entrada ${entry} é inválida`, async ({ page }) => {
      await openApp(page);
      await page.getByTestId('entry-input').fill(entry);
      await expect(page.locator('.entry-picker__msg')).toHaveText(message);
      await expect(page.getByTestId('result-exit')).toHaveCount(0);
    });
  }

  test('saudação, resumo da jornada e foco no campo de entrada', async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('greeting')).toHaveText('Olá! Bem-vindo ao Zire Timer.');
    await expect(page.locator('.summary')).toContainText('8h24');
    await expect(page.locator('.summary')).toContainText('1h');
    await expect(page.locator('.summary')).toContainText('42h');
    await expect(page.getByTestId('entry-input')).toBeFocused();
  });

  test('digitação com máscara, ±1 minuto, setas e atalhos', async ({ page }) => {
    await openApp(page);
    const input = page.getByTestId('entry-input');
    await input.pressSequentially('742');
    await input.blur();
    await input.fill('');
    await input.pressSequentially('0742');
    await expect(input).toHaveValue('07:42');
    await expect(page.getByTestId('result-exit')).toHaveText('17:06');
    await page.getByRole('button', { name: 'Aumentar um minuto' }).click();
    await expect(page.getByTestId('result-exit')).toHaveText('17:07');
    await input.press('ArrowDown');
    await input.press('ArrowDown');
    await expect(input).toHaveValue('07:41');
    await page.getByRole('button', { name: '08:00' }).click();
    await expect(page.getByTestId('result-exit')).toHaveText('17:24');
  });
});

test('configurações: horário de entrada personalizado vale no app todo', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page, '/configuracoes');
  await page.locator('#min-entry').fill('06:00');
  await page.locator('#max-entry').fill('09:00');
  await page.getByRole('button', { name: 'Salvar horário' }).click();
  await expect(page.locator('.toast').last()).toContainText('Entrada de 06:00 a 09:00 (181 horários)');

  // início depois do limite: recusado, mantém o anterior
  await page.locator('#min-entry').fill('10:00');
  await page.getByRole('button', { name: 'Salvar horário' }).click();
  await expect(page.locator('.toast').last()).toContainText('O início não pode ser depois do limite');

  await openApp(page, '/dashboard');
  await expect(page.locator('[data-quick]')).toHaveText(['06:00', '07:00', '08:00', '09:00']);
  await consult(page, '06:30');
  await expect(page.getByTestId('result-exit')).toHaveText('15:54');
  await expect(page.locator('.recent__item').first()).toContainText('06:30');
  await page.getByTestId('entry-input').fill('05:59');
  await expect(page.locator('.entry-picker__msg')).toHaveText('Entrada não permitida antes de 06:00.');

  await openApp(page, '/tabela');
  await expect(page.locator('[data-testid="schedule-table"] tbody tr')).toHaveCount(181);
  await expect(page.getByTestId('table-range')).toContainText('entre 06:00 e 09:00');

  // persiste após recarregar e volta ao padrão com "Restaurar"
  await page.reload();
  await openApp(page, '/configuracoes');
  await expect(page.locator('#min-entry')).toHaveValue('06:00');
  await page.getByRole('button', { name: /Restaurar 07:00–08:30/ }).click();
  await expect(page.locator('#min-entry')).toHaveValue('07:00');
  await expect(page.locator('#max-entry')).toHaveValue('08:30');
  await openApp(page, '/tabela');
  await expect(page.locator('[data-testid="schedule-table"] tbody tr')).toHaveCount(91);
  expect(errors).toEqual([]);
});

test('tabela: 91 horários, pesquisa e cópia', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openApp(page, '/tabela');
  const rows = page.locator('[data-testid="schedule-table"] tbody tr');
  await expect(rows).toHaveCount(91);
  await expect(rows.first()).toContainText('07:00');
  await expect(rows.first()).toContainText('16:24');
  await expect(rows.last()).toContainText('08:30');
  await expect(rows.last()).toContainText('17:54');

  await page.getByTestId('table-search').fill('17:06');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('07:42');
  await page.getByTestId('table-search').fill('742');
  await expect(rows).toHaveCount(1);
  await page.getByTestId('table-search').fill('06:00');
  await expect(page.locator('.table__empty')).toBeVisible();

  await page.getByTestId('table-search').fill('07:42');
  await rows.first().getByRole('button', { name: /Copiar/ }).click();
  await expect(page.locator('.toast').last()).toContainText('Copiado: 07:42 → 17:06');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Entrada 07:42 → Saída 17:06');
});

test('histórico: salva consultas sem duplicar, persiste ao recarregar e permite excluir', async ({ page }) => {
  await openApp(page);
  await consult(page, '07:42');
  await consult(page, '08:00');
  await consult(page, '07:42'); // mesma entrada no mesmo dia: não duplica, volta ao topo
  const recent = page.locator('.recent__item');
  await expect(recent).toHaveCount(2);
  await expect(recent.first()).toContainText('07:42');
  await expect(recent.first()).toContainText('17:06');
  await expect(recent.first()).toContainText('Hoje');

  // salvamento automático sem Enter
  await page.getByTestId('entry-input').fill('08:15');
  await expect(recent).toHaveCount(3, { timeout: 4000 });

  // clicar numa consulta recente refaz o cálculo
  await recent.filter({ hasText: '08:00' }).click();
  await expect(page.getByTestId('result-exit')).toHaveText('17:24');

  await page.reload();
  await openApp(page, '/historico');
  const rows = page.locator('[data-testid="history-table"] tbody tr');
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText('08:00');
  await expect(rows.first()).toContainText('17:24');

  await rows.filter({ hasText: '08:15' }).getByRole('button', { name: /Excluir/ }).click();
  await expect(rows).toHaveCount(2);
  await page.reload();
  await expect(page.locator('[data-testid="history-table"] tbody tr')).toHaveCount(2);
});

test('histórico persiste após fechar e reabrir o navegador', async ({ baseURL }) => {
  const profileDir = mkdtempSync(join(tmpdir(), 'j42h-profile-'));
  try {
    let context = await chromium.launchPersistentContext(profileDir, { ...chromiumLaunchOptions(), baseURL });
    let page = context.pages()[0] ?? (await context.newPage());
    await openApp(page);
    await consult(page, '07:42');
    await expect(page.locator('.recent__item')).toHaveCount(1);
    await context.close();

    context = await chromium.launchPersistentContext(profileDir, { ...chromiumLaunchOptions(), baseURL });
    page = context.pages()[0] ?? (await context.newPage());
    await openApp(page, '/historico');
    await expect(page.locator('[data-testid="history-table"] tbody tr')).toHaveCount(1);
    await expect(page.locator('[data-testid="history-table"]')).toContainText('17:06');
    await context.close();
  } finally {
    rmSync(profileDir, { recursive: true, force: true });
  }
});

test('configurações: nome, tema, exportação JSON e limpeza com confirmação', async ({ page }, testInfo) => {
  await openApp(page);
  await consult(page, '07:42');
  await expect(page.locator('.recent__item')).toHaveCount(1);

  await openApp(page, '/configuracoes');
  await page.locator('#name').fill('Renata Souza');
  await page.getByRole('button', { name: 'Salvar', exact: true }).click();
  await expect(page.locator('.toast').last()).toContainText('Nome salvo');
  await page.locator('.segmented label', { hasText: 'Escuro' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  // a gravação do tema no IndexedDB é assíncrona: espera concluir antes de recarregar
  await expect.poll(() => page.evaluate(async () => (await import('/src/database/settingsRepository.js')).getTheme())).toBe('dark');

  await page.reload();
  await openApp(page);
  await expect(page.getByTestId('greeting')).toHaveText('Olá, Renata!');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  // Exportação
  await openApp(page, '/configuracoes');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Exportar dados/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^jornada-42h-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const file = testInfo.outputPath('backup.json');
  await download.saveAs(file);
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  expect(backup).toMatchObject({ app: 'Jornada 42h', schemaVersion: 2 });
  expect(Object.keys(backup.data)).toEqual(['users', 'history', 'settings']);
  expect(backup.data.history).toHaveLength(1);
  expect(backup.data.history[0]).toMatchObject({ entry: '07:42', exit: '17:06' });
  expect(backup.data.users[0].name).toBe('Renata Souza');
  expect(backup.data.settings[0].theme).toBe('dark');

  // Limpeza: cancelar mantém os dados
  await page.getByRole('button', { name: 'Apagar todos os dados' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await openApp(page, '/historico');
  await expect(page.locator('[data-testid="history-table"] tbody tr')).toHaveCount(1);

  // Confirmar apaga tudo
  await openApp(page, '/configuracoes');
  await page.getByRole('button', { name: 'Apagar todos os dados' }).click();
  await page.getByRole('button', { name: 'Apagar tudo' }).click();
  await expect(page.locator('.toast').last()).toContainText('Todos os dados foram apagados');
  await expect(page.locator('#name')).toHaveValue('');
  await openApp(page, '/historico');
  await expect(page.locator('.empty')).toContainText('Nenhuma consulta salva');
});

test('funciona offline após o primeiro carregamento', async ({ page, context }) => {
  await openApp(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  for (const route of ['/tabela', '/historico', '/configuracoes', '/dashboard']) {
    await page.goto(`/#${route}`);
    await expect(page.locator('h1')).toBeVisible();
  }
  await consult(page, '07:42');
  await expect(page.getByTestId('result-exit')).toHaveText('17:06');
  await expect(page.locator('.recent__item')).toHaveCount(1); // IndexedDB funciona offline
  await context.setOffline(false);
});

test('navegação: 4 páginas + modo painel, sem erros de console', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  await expect(page.locator('#nav a')).toHaveCount(5);
  for (const [label, title] of [
    ['Tabela', 'Tabela de horários'],
    ['Histórico', 'Histórico'],
    ['Configurações', 'Configurações'],
    ['Início', 'Dashboard'],
  ]) {
    await page.locator('#nav a', { hasText: label }).click();
    await expect(page).toHaveTitle(`${title} · Zire Timer`);
    await expect(page.locator('#nav a.is-active')).toHaveText(label);
  }
  await page.locator('#nav a', { hasText: 'Modo painel' }).click();
  await expect(page.getByTestId('display')).toBeVisible();
  await page.goto('/#/dashboard');
  await expect(page.locator('.sidebar')).toBeVisible();
  expect(errors).toEqual([]);
});

test('celular: navegação inferior e sem rolagem horizontal', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  for (const route of ['/dashboard', '/tabela', '/historico', '/configuracoes']) {
    await openApp(page, route);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), route).toBe(true);
  }
  const nav = page.locator('.sidebar');
  const box = await nav.boundingBox();
  expect(box && box.y + box.height).toBeCloseTo(740, -1);
  await page.locator('#nav a', { hasText: 'Tabela' }).tap();
  await expect(page.locator('h1')).toHaveText('Tabela de horários');
  await context.close();
});

test('navegação rápida: página anterior ainda carregando não sobrescreve a atual', async ({ page }) => {
  await page.goto('/manifest.json'); // mesma origem, sem o app: roteador testado isoladamente
  const shown = await page.evaluate(async () => {
    const { createRouter } = await import('/src/router.js');
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const container = document.body.appendChild(document.createElement('main'));
    const router = createRouter({
      container,
      fallback: '/rapida',
      routes: [
        { path: '/lenta', title: 'Lenta', render: async (el) => { await sleep(300); el.innerHTML = '<h1>lenta</h1>'; } },
        { path: '/rapida', title: 'Rápida', render: (el) => { el.innerHTML = '<h1>rápida</h1>'; } },
      ],
    });
    location.hash = '/lenta';
    void router.start(); // página lenta começa a carregar…
    await sleep(50);
    location.hash = '/rapida'; // …e o usuário troca de página antes de ela terminar
    await sleep(500);
    return container.textContent;
  });
  expect(shown).toBe('rápida');
});

test.describe('Painel (display)', () => {
  /** Abre o painel com o relógio do navegador fixado em hoje às HH:MM. */
  async function openDisplay(page, hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date();
    d.setHours(h, m, 10, 0);
    await page.clock.setFixedTime(d);
    await openApp(page, '/painel');
  }

  test('teclado na tela calcula a saída, sem sidebar, com QR, assinatura e logos', async ({ page }) => {
    const errors = trackErrors(page);
    await openDisplay(page, '07:20');
    await expect(page.locator('.sidebar')).toBeHidden();
    for (const d of ['0', '7', '4', '2']) await page.locator(`[data-digit="${d}"]`).click();
    await expect(page.getByTestId('display-value')).toHaveText('07:42');
    await expect(page.getByTestId('display-exit')).toHaveText('17:06');
    await page.locator('[data-clear]').click();
    // Sem nada digitado, volta a mostrar a hora atual e a saída de quem chega agora.
    await expect(page.getByTestId('display-value')).toHaveText('07:20');
    await expect(page.getByTestId('display-exit')).toHaveText('16:44');
    await expect(page.getByTestId('recent-entries').locator('li')).toHaveText([
      /07:16.*16:40/, /07:17.*16:41/, /07:18.*16:42/, /07:19.*16:43/, /07:20.*16:44/,
    ]);
    await expect(page.locator('.display__logo')).toBeVisible();
    await expect(page.locator('.display__qr img')).toBeVisible();
    await expect(page.getByTestId('signature')).toHaveText('Desenvolvido pelo Time de Desenvolvimento de Novos Projetos');
    await expect(page.getByAltText('Transire')).toBeVisible();
    await expect(page.getByAltText('Amazonas Inovare')).toBeVisible();
    // Tudo cabe numa tela 16:9 sem rolagem.
    const overflow = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  test('teclado físico e entrada fora da janela', async ({ page }) => {
    await openDisplay(page, '07:20');
    await page.keyboard.type('0831');
    await expect(page.getByTestId('display-msg')).toHaveText('Entrada não permitida depois de 08:30.');
    await page.keyboard.press('Escape');
    await page.keyboard.type('800');
    await expect(page.getByTestId('display-exit')).toHaveText('17:24');
  });

  test('"Cheguei agora" usa a hora atual', async ({ page }) => {
    await openDisplay(page, '07:42');
    await page.getByTestId('now-button').click();
    await expect(page.getByTestId('display-exit')).toHaveText('17:06');
  });

  test('às 06:55 o botão aparece e conta como 07:00', async ({ page }) => {
    await openDisplay(page, '06:55');
    await page.getByTestId('now-button').click();
    await expect(page.getByTestId('display-exit')).toHaveText('16:24');
    await expect(page.locator('.display__result-note')).toHaveText('Chegada às 06:55 conta como 07:00');
  });

  test('antes de 06:55 o botão fica oculto', async ({ page }) => {
    await openDisplay(page, '06:50');
    await expect(page.getByTestId('now-button')).toBeHidden();
    await expect(page.getByTestId('display-value')).toHaveText('06:50');
    await expect(page.getByTestId('display-exit')).toHaveCount(0);
    await expect(page.getByTestId('recent-entries').locator('li').first()).toContainText('07:00');
  });

  test('após 08:30 o botão some e aparece a saída fixa 17:54', async ({ page }) => {
    await openDisplay(page, '08:31');
    await expect(page.getByTestId('now-button')).toBeHidden();
    await expect(page.getByTestId('display-notice')).toContainText('Entrada encerrada às 08:30');
    await expect(page.getByTestId('fixed-exit')).toHaveText('17:54');
    // A hora atual aparece no campo mesmo depois do limite, com a saída fixa no resultado.
    await expect(page.getByTestId('display-value')).toHaveText('08:31');
    await expect(page.getByTestId('display-exit')).toHaveText('17:54');
    await expect(page.getByTestId('recent-entries').locator('li').first()).toContainText('08:26');
    await expect(page.getByTestId('recent-entries').locator('li').last()).toContainText('08:30');
  });
});
