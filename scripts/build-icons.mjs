// Gera src/ui/icon-data.js com apenas os ícones Lucide usados pela aplicação.
// Mantém o app 100% offline e evita carregar ~500 KB do pacote completo.
// Uso: node scripts/build-icons.mjs
import { writeFileSync } from 'node:fs';
import * as lucide from 'lucide';

const ICONS = [
  'LayoutDashboard', 'Table2', 'History', 'Settings', 'Minus', 'Plus', 'Copy', 'Trash2', 'Download',
  'Sun', 'Moon', 'Search', 'Lock', 'LogIn', 'LogOut', 'Coffee', 'Briefcase', 'CalendarDays',
  'CircleCheck', 'CircleX', 'Info', 'TriangleAlert', 'X', 'ArrowRight', 'ArrowLeft', 'Save', 'Clock',
  'Maximize', 'Minimize', 'Delete', 'Smartphone', 'Monitor', 'Bell', 'BellOff', 'BellRing',
];

const toKebab = (name) => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/([A-Za-z])(\d)/g, '$1-$2').toLowerCase();

const out = {};
for (const name of ICONS) {
  const node = lucide[name];
  if (!Array.isArray(node)) throw new Error(`Ícone inexistente no lucide: ${name}`);
  out[toKebab(name)] = node;
}

const banner = '// Arquivo gerado por scripts/build-icons.mjs — não editar à mão.\n// Ícones: Lucide (ISC License) — https://lucide.dev\n';
writeFileSync(new URL('../src/ui/icon-data.js', import.meta.url), `${banner}export const ICONS = ${JSON.stringify(out)};\n`);
console.log(`icon-data.js gerado com ${ICONS.length} ícones: ${Object.keys(out).join(', ')}`);
