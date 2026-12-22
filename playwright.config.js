// Testes E2E em navegador real (IndexedDB, Service Worker, offline).
// Use PW_CHROMIUM_PATH para apontar um Chromium já instalado, se necessário.
import { defineConfig, devices } from '@playwright/test';
import { chromiumLaunchOptions } from './scripts/browser.mjs';

const PORT = 4174;

// channel 'chromium': o Chromium completo; o "headless shell" padrão bloqueia notificações.
// Sem as notificações nativas, os avisos de teste não vão para o desktop (que pode fechá-los sozinho).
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
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions: { ...chromiumLaunchOptions(), args: ['--disable-features=NativeNotifications,SystemNotifications'] }, channel: 'chromium' } },
  ],
  webServer: {
    command: `node scripts/serve.mjs ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
  },
});
