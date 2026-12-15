import { expect } from '@playwright/test';

/** Abre uma rota e espera o app terminar de carregar. */
export async function openApp(page, route = '/dashboard') {
  await page.goto(`/#${route}`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
}

/** Coleta erros de console/página. */
export function trackErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

/** Consulta um horário no Dashboard e salva no histórico (Enter salva na hora). */
export async function consult(page, entry) {
  const input = page.getByTestId('entry-input');
  await input.fill(entry);
  await input.press('Enter');
}
