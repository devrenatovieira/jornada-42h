// Opções de lançamento do Chromium: usa PW_CHROMIUM_PATH se definido; senão, o navegador padrão do Playwright.
import { existsSync } from 'node:fs';

export function chromiumLaunchOptions() {
  const path = process.env.PW_CHROMIUM_PATH;
  return path && existsSync(path) ? { executablePath: path } : {};
}
