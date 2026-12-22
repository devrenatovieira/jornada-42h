// Testes E2E em navegador real (IndexedDB, Service Worker, offline).
// Use PW_CHROMIUM_PATH para apontar um Chromium já instalado, se necessário.
import { defineConfig, devices } from '@playwright/test';
import { chromiumLaunchOptions } from './scripts/browser.mjs';

const PORT = 4174;

// channel 'chromium': o Chromium completo; o "headless shell" padrão bloqueia notificações.
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    launchOptions: chromiumLaunchOptions(),
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions: chromiumLaunchOptions(), channel: 'chromium' } },
  ],
  webServer: {
    command: `node scripts/serve.mjs ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
  },
});
