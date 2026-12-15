// Gera os PNGs do PWA a partir de assets/icons/icon.svg usando o Chromium do Playwright.
// Uso: node scripts/generate-icons.mjs
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { chromiumLaunchOptions } from './browser.mjs';

const svg = readFileSync(new URL('../assets/icons/icon.svg', import.meta.url), 'utf8');
const outDir = new URL('../assets/icons/', import.meta.url);
const targets = [
  { file: 'icon-192.png', size: 192, padding: 0, bg: 'transparent' },
  { file: 'icon-512.png', size: 512, padding: 0, bg: 'transparent' },
  { file: 'apple-touch-icon.png', size: 180, padding: 0, bg: '#005B35' },
  // maskable: conteúdo dentro da "safe zone" (80%) com fundo sólido
  { file: 'icon-maskable-512.png', size: 512, padding: 0.1, bg: '#005B35' },
];

const browser = await chromium.launch(chromiumLaunchOptions());
const page = await browser.newPage();
for (const t of targets) {
  const inner = Math.round(t.size * (1 - t.padding * 2));
  await page.setViewportSize({ width: t.size, height: t.size });
  await page.setContent(`<html><body style="margin:0;background:${t.bg};display:grid;place-items:center;width:${t.size}px;height:${t.size}px">
    <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`);
  await page.screenshot({ path: new URL(t.file, outDir).pathname, omitBackground: t.bg === 'transparent' });
  console.log('gerado', t.file);
}
await browser.close();
