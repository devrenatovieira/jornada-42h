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
  await page.getByRole('button', { name: /^Display/ }).click();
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
    await expect(page.getByTestId('sky-window')).toBeVisible();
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
    // A chegada para em 08:30 (só o relógio do cabeçalho continua), com a saída fixa no resultado.
    await expect(page.getByTestId('display-value')).toHaveText('08:30');
    await expect(page.getByTestId('display-value')).not.toHaveClass(/is-live/);
    await expect(page.getByTestId('display-clock')).toHaveText('08:31');
    await expect(page.getByTestId('display-exit')).toHaveText('17:54');
    await expect(page.getByTestId('recent-entries').locator('li').first()).toContainText('08:26');
    await expect(page.getByTestId('recent-entries').locator('li').last()).toContainText('08:30');
  });
});

async function fakePush(page) {
  // Push real depende do serviço do navegador: aqui a permissão e a inscrição são simuladas.
  await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => (localStorage.getItem('test:perm') ?? 'default') });
    Notification.requestPermission = async () => (localStorage.setItem('test:perm', 'granted'), 'granted');
    const endpoint = 'https://fcm.googleapis.com/fcm/send/teste';
    const fake = { endpoint, toJSON: () => ({ endpoint, keys: { p256dh: 'BPk', auth: 'au' } }), unsubscribe: async () => true };
    PushManager.prototype.getSubscription = async () => (window.__subscribed ? fake : null);
    PushManager.prototype.subscribe = async () => ((window.__subscribed = true), fake);
  });
  await page.route('**/api/push-key', (route) => route.fulfill({ json: { publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' } }));
}

test('lembretes de saída: ativa, agenda 17:06 em UTC e desativa', async ({ page }) => {
  await fakePush(page);
  /** @type {any[]} */
  const requests = [];
  await page.route('**/api/reminders', async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, json: { scheduled: [10, 5, 2, 1, 0] } });
  });
  const d = new Date();
  d.setHours(7, 45, 0, 0);
  await page.clock.setFixedTime(d);
  await openApp(page);
  await page.evaluate(() => navigator.serviceWorker.ready);

  await expect(page.getByTestId('reminders')).toContainText('10, 5, 2 e 1 minuto antes e na hora');
  await page.getByTestId('entry-input').fill('07:42');
  await page.getByRole('button', { name: 'Avisar na saída' }).click();
  await expect(page.getByTestId('reminders')).toContainText('saída das 17:06');
  expect(requests).toHaveLength(1);
  const expected = new Date(d);
  expected.setHours(17, 6, 0, 0);
  expect(requests[0]).toMatchObject({ exitLabel: '17:06', exitAt: expected.toISOString() });
  expect(requests[0].exitAt.endsWith('Z')).toBe(true);
  expect(requests[0].subscription.endpoint).toContain('fcm.googleapis.com');

  await page.getByRole('button', { name: 'Desativar' }).click();
  await expect(page.getByRole('button', { name: 'Avisar na saída' })).toBeVisible();
});

test('painel: a chegada acompanha o relógio e para em 08:30', async ({ page }) => {
  const d = new Date();
  d.setHours(8, 29, 30, 0);
  await page.clock.install({ time: d });
  await openApp(page, '/painel');
  await expect(page.getByTestId('display-value')).toHaveText('08:29');
  await page.clock.runFor(60_000);
  await expect(page.getByTestId('display-value')).toHaveText('08:30');
  await page.clock.runFor(5 * 60_000);
  await expect(page.getByTestId('display-clock')).toHaveText(/08:3[56]/);
  await expect(page.getByTestId('display-value')).toHaveText('08:30');
  await expect(page.getByTestId('display-exit')).toHaveText('17:54');
});

test('início: "Cheguei agora" fixa a chegada, que não acompanha o relógio', async ({ page }) => {
  const errors = trackErrors(page);
  const d = new Date();
  d.setHours(7, 42, 0, 0);
  await page.clock.install({ time: d });
  await openApp(page);
  await expect(page.getByTestId('entry-input')).toHaveValue('');
  await page.getByTestId('now-button').click();
  await expect(page.getByTestId('now-button')).toHaveText('Chegada às 07:42');
  await expect(page.getByTestId('now-button')).toBeDisabled();
  await expect(page.locator('.recent__item')).toHaveCount(1);
  await page.clock.runFor(10 * 60_000);
  await expect(page.getByTestId('home-clock')).toHaveText(/07:5[23]/);
  await expect(page.getByTestId('entry-input')).toHaveValue('07:42');
  await expect(page.getByTestId('result-exit')).toHaveText('17:06');
  await page.reload();
  await expect(page.getByTestId('entry-input')).toHaveValue('07:42');
  expect(errors).toEqual([]);
});

test('início: sem teclado na tela e com aviso de entrada encerrada', async ({ page }) => {
  const d = new Date();
  d.setHours(9, 15, 0, 0);
  await page.clock.setFixedTime(d);
  await openApp(page);
  await expect(page.getByTestId('now-button')).toBeHidden();
  await expect(page.getByTestId('home-notice')).toContainText('Entrada encerrada às 08:30');
  await expect(page.locator('.keypad')).toHaveCount(0);
  await page.keyboard.type('0815'); // o campo já abre com foco
  await expect(page.getByTestId('result-exit')).toHaveText('17:39');
});

test('painel: horário digitado volta para a hora atual 1 minuto após a última edição', async ({ page }) => {
  const d = new Date();
  d.setHours(7, 20, 0, 0);
  await page.clock.install({ time: d });
  await openApp(page, '/painel');
  await page.keyboard.type('0715');
  await expect(page.getByTestId('display-value')).toHaveText('07:15');
  await page.clock.runFor(30_000);
  await page.keyboard.press('Backspace');
  await page.keyboard.type('2'); // editou de novo: o minuto recomeça
  await expect(page.getByTestId('display-value')).toHaveText('07:12');
  await page.clock.runFor(55_000);
  await expect(page.getByTestId('display-value')).toHaveText('07:12');
  await page.clock.runFor(6_000);
  await expect(page.getByTestId('display-value')).toHaveText('07:21');
  await expect(page.locator('.display__qr code')).toHaveCount(0);
});

test('timer regressivo: conta até a saída, avisa no fim e não reaproveita a entrada de outro dia', async ({ page }) => {
  const errors = trackErrors(page);
  const d = new Date();
  d.setHours(17, 5, 50, 0);
  await page.clock.install({ time: d });
  await page.clock.pauseAt(new Date(d.getTime() + 1000)); // 17:05:51
  await page.goto('/#/dashboard');
  await page.clock.runFor(100);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await consult(page, '08:00');
  await expect(page.getByTestId('countdown').locator('strong')).toHaveText('18:09');
  // Última hora: o círculo vale 60 minutos.
  expect(await page.locator('.ring__arc').evaluate((el) => Number(el.style.strokeDashoffset))).toBeCloseTo(100 * (1 - 1089 / 3600), 1);
  await consult(page, '07:42');
  await expect(page.locator('.recent__item')).toHaveCount(2);
  await expect(page.getByTestId('countdown')).toContainText('00:09');
  await page.clock.runFor(5_000);
  await expect(page.getByTestId('countdown')).toContainText('00:04');
  await expect(page.locator('.ring__tick.is-on')).toHaveCount(4);
  await expect(page.locator('.toast')).toHaveCount(0);
  await page.clock.runFor(5_000);
  await expect(page.getByTestId('countdown').locator('strong')).toHaveText('Turno finalizado');
  await expect(page.locator('.confetti i')).toHaveCount(48);
  await expect(page.getByTestId('countdown').locator('span')).toBeHidden();
  await expect(page.locator('.toast')).toHaveText('Fim do turno! Bata o ponto de saída.');

  // Dia seguinte: campo vazio, sem contagem da véspera.
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  await page.clock.setFixedTime(d);
  await page.reload();
  await expect(page.locator('.recent__item')).toHaveCount(2);
  await expect(page.getByTestId('entry-input')).toHaveValue('');
  await expect(page.getByTestId('countdown')).toHaveCount(0);
  // Mesma entrada da véspera: vale como consulta de hoje.
  await consult(page, '07:42');
  await expect(page.locator('.recent__item').first()).toContainText('Hoje');
  await expect(page.getByTestId('countdown')).toContainText('09:06:00');
  // 09:06 de 09:24: o arco está quase cheio.
  const offset = await page.locator('.ring__arc').evaluate((el) => Number(el.style.strokeDashoffset));
  expect(offset).toBeCloseTo(100 * (1 - 546 / 564), 1);
  expect(errors).toEqual([]);
});

test('início: tela cheia opcional esconde o menu e termina ao sair da página', async ({ page }) => {
  const errors = trackErrors(page);
  await openApp(page);
  const isFull = () => page.evaluate(() => Boolean(document.fullscreenElement));
  // Tocar na página não entra em tela cheia: só o botão.
  await page.getByTestId('greeting').click();
  expect(await isFull()).toBe(false);

  await page.getByRole('button', { name: 'Tela cheia', exact: true }).click();
  await expect(page.locator('.sidebar')).toBeHidden();
  expect(await isFull()).toBe(true);
  await page.getByRole('button', { name: 'Sair da tela cheia' }).click();
  await expect(page.locator('.sidebar')).toBeVisible();
  expect(await isFull()).toBe(false);

  // Com o timer aberto, tudo cabe sem rolagem no notebook e na TV.
  await consult(page, '07:42');
  await expect(page.locator('.ring')).toBeVisible();
  for (const [width, height] of [[1280, 720], [1920, 1080]]) {
    if (await isFull()) await page.getByRole('button', { name: 'Sair da tela cheia' }).click();
    await expect.poll(isFull).toBe(false);
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: 'Tela cheia', exact: true }).click();
    await expect(page.locator('.sidebar')).toBeHidden();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  }
  await page.getByRole('link', { name: 'Ver histórico' }).click();
  await expect(page.locator('h1')).toHaveText('Histórico');
  await expect(page.locator('.sidebar')).toBeVisible();
  await expect.poll(isFull).toBe(false);
  expect(errors).toEqual([]);
});

test('modo PC: só saída, limite e últimos horários; vira o dia sem a chegada de ontem', async ({ page }) => {
  const errors = trackErrors(page);
  const d = new Date();
  d.setHours(8, 0, 0, 0);
  await page.clock.install({ time: d });
  await openApp(page);
  await page.locator('#nav a', { hasText: 'Modo painel' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page).toHaveURL(/#\/dashboard$/);
  await page.locator('#nav a', { hasText: 'Modo painel' }).click();
  await page.getByRole('button', { name: /^PC/ }).click();
  await expect(page).toHaveURL(/#\/pc$/);
  await expect(page.locator('#nav a.is-active')).toHaveText('Modo painel');
  await expect(page.getByTestId('entry-input')).toHaveCount(0);
  await expect(page.locator('.summary, .reminders')).toHaveCount(0);

  await page.getByTestId('now-button').click();
  await expect(page.getByTestId('result-exit')).toHaveText('17:24');
  await expect(page.getByTestId('now-button')).toBeHidden();
  await expect(page.getByTestId('home-notice')).toContainText('Entrada aberta até 08:30');
  await expect(page.locator('.recent__item')).toHaveCount(1);

  await page.clock.fastForward(24 * 3_600_000);
  await expect(page.getByTestId('result-exit')).toHaveCount(0);
  await expect(page.getByTestId('now-button')).toBeVisible();
  await expect(page.locator('.recent__item').first()).not.toContainText('Hoje');
  expect(errors).toEqual([]);
});

test('fundo: muda com a hora e vira chuva quando chove em Manaus', async ({ page }) => {
  let weather = { kind: 'clear', label: 'Sem chuva', temp: 30 };
  await page.route('**/api/weather', (route) => route.fulfill({ json: weather }));
  const d = new Date();
  d.setHours(8, 0, 0, 0);
  await page.clock.install({ time: d });
  await openApp(page);
  const top = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--sky-top'));
  expect(await top()).toBe('rgb(4, 98, 66)');
  await expect(page.locator('.sky__rain').first()).toBeHidden();
  await page.clock.fastForward(4 * 3_600_000);
  await expect.poll(top).toBe('rgb(14, 92, 124)');

  weather = { kind: 'rain', label: 'Chuva', temp: 25 };
  await page.clock.runFor(4 * 60_000);
  await expect(page.locator('body')).toHaveAttribute('data-weather', 'rain');
  await expect(page.locator('.sky__rain').first()).toBeVisible();
  await page.clock.runFor(1_000);
  await expect(page.getByTestId('weather')).toHaveText('25° · Chuva');
});

test('timer: sol de dia e, à noite, a Lua na fase real', async ({ page }) => {
  const errors = trackErrors(page);
  await page.clock.install({ time: new Date(2026, 11, 23, 12, 0) });
  await openApp(page);
  await consult(page, '08:30');
  await expect(page.locator('.ring .window__sun')).toBeVisible();
  await expect(page.locator('.ring .window__moon')).toBeHidden();
  await page.clock.fastForward(8 * 3_600_000); // 20:00, véspera da cheia de 24/12
  await expect(page.locator('.ring .window__moon')).toBeVisible();
  await expect(page.locator('.ring .window__sun')).toBeHidden();
  await expect(page.locator('.ring__note')).toHaveText('Lua cheia');
  expect(errors).toEqual([]);
});

test('lembretes: agendamento que falhou é refeito ao abrir, sem repetir, e corrigir o horário descarta o antigo', async ({ page }) => {
  await fakePush(page);
  /** @type {any[]} */
  const requests = [];
  let status = 503;
  await page.route('**/api/reminders', async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ status, json: {} });
  });
  const state = () => page.evaluate(async () => (await (await caches.open('zire-reminder-state')).match('/__reminder-state.json'))?.json());
  const d = new Date();
  d.setHours(17, 0, 0, 0);
  await page.clock.setFixedTime(d);
  await openApp(page);
  await consult(page, '07:42');
  await expect(page.locator('.recent__item')).toHaveCount(1);
  await page.getByRole('button', { name: 'Avisar na saída' }).click();
  await expect(page.locator('.toast')).toContainText('Não foi possível agendar');
  expect(requests).toHaveLength(1);

  status = 201;
  await page.reload();
  await expect(page.getByTestId('reminders')).toContainText('saída das 17:06');
  expect(requests).toHaveLength(2);
  await expect.poll(async () => (await state()).id).toBe(requests[1].id);

  await page.reload(); // já agendado: não repete
  await expect(page.getByTestId('reminders')).toContainText('saída das 17:06');
  expect(requests).toHaveLength(2);

  // A chegada era 07:30 (saída 16:54, já passou): os avisos das 17:06 deixam de valer.
  await consult(page, '07:30');
  await expect.poll(async () => (await state()).id).not.toBe(requests[1].id);
  expect(requests).toHaveLength(2);
  await expect(page.getByTestId('reminders')).not.toContainText('17:06');
});

test('relógio do ponto adiantado: relógio, "Cheguei agora", contagem, lembretes e painel usam a hora do ponto', async ({ page }) => {
  const errors = trackErrors(page);
  await fakePush(page);
  /** @type {any[]} */
  const requests = [];
  await page.route('**/api/reminders', async (route) => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ status: 201, json: {} });
  });
  const d = new Date();
  d.setHours(7, 39, 0, 0);
  await page.clock.setFixedTime(d);
  const realExit = (h, m) => new Date(new Date(d).setHours(h, m, 0, 0)).toISOString();

  await openApp(page, '/configuracoes');
  await page.locator('#clock-offset').fill('3');
  await expect(page.getByTestId('clock-preview')).toContainText('Hora do ponto: 07:42:00');
  await expect(page.getByTestId('clock-preview')).toContainText('Neste aparelho: 07:39:00');
  await page.getByRole('button', { name: 'Salvar minutos' }).click();
  await expect(page.locator('.toast').last()).toContainText('adiantado em 3 min');
  for (const invalid of ['61', '-1', '2.5', '']) {
    await page.locator('#clock-offset').fill(invalid);
    await page.getByRole('button', { name: 'Salvar minutos' }).click();
    await expect(page.locator('.toast').last()).toContainText('de 0 a 60 minutos');
  }

  await openApp(page);
  await expect(page.getByTestId('home-clock')).toHaveText('07:42');
  await expect(page.getByTestId('weather')).toContainText('Hora do ponto (+3 min)');
  await page.getByTestId('now-button').click();
  await expect(page.getByTestId('entry-input')).toHaveValue('07:42');
  await expect(page.getByTestId('result-exit')).toHaveText('17:06');
  await expect(page.getByTestId('countdown')).toContainText('09:24:00');
  await expect(page.locator('.recent__item')).toHaveCount(1);
  await page.getByRole('button', { name: 'Avisar na saída' }).click();
  await expect.poll(() => requests.length).toBe(1);
  // 17:06 no ponto = 17:03 no relógio real.
  expect(requests[0]).toMatchObject({ exitLabel: '17:06', exitAt: realExit(17, 3) });

  // Mudar os minutos reagenda os avisos de hoje.
  await openApp(page, '/configuracoes');
  await expect(page.locator('#clock-offset')).toHaveValue('3');
  await page.locator('#clock-offset').fill('5');
  await page.getByRole('button', { name: 'Salvar minutos' }).click();
  await expect.poll(() => requests.at(-1).exitAt).toBe(realExit(17, 1));

  await openApp(page, '/painel');
  await expect(page.getByTestId('display-clock')).toHaveText('07:44');
  await expect(page.getByTestId('display-value')).toHaveText('07:44');
  expect(errors).toEqual([]);
});

test('timer: ao entrar na última hora, o círculo recomeça cheio e conta só minutos', async ({ page }) => {
  const d = new Date();
  d.setHours(16, 5, 58, 0);
  await page.clock.install({ time: d });
  await page.clock.pauseAt(new Date(d.getTime() + 1000)); // 16:05:59, saída às 17:06
  await page.goto('/#/dashboard');
  await page.clock.runFor(100);
  await consult(page, '07:42');
  const time = page.getByTestId('countdown').locator('strong');
  const offset = () => page.locator('.ring__arc').evaluate((el) => Number(el.style.strokeDashoffset));
  await expect(time).toHaveText('01:00:01');
  expect(await offset()).toBeGreaterThan(85);
  await page.clock.runFor(3_000);
  await expect(time).toHaveText(/^59:5\d$/);
  expect(await offset()).toBeLessThan(1);
  await expect(page.locator('.ring__note')).toHaveText('89% do turno');
});
