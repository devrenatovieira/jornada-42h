// Servidor estático mínimo (sem dependências) para desenvolvimento e testes.
// Uso: node scripts/serve.mjs [porta]   → http://localhost:4173
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.argv[2] ?? process.env.PORT ?? 4173);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.apk': 'application/vnd.android.package-archive',
  '.webmanifest': 'application/manifest+json',
};
const BLOCKED = ['/node_modules', '/.git', '/tests', '/scripts', '/android', '/test-results', '/playwright-report'];

createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    // Sem funções no servidor local: o app fica sem o tempo, como quando a API está fora.
    if (pathname === '/api/weather') return void res.writeHead(204).end();
    if (BLOCKED.some((p) => pathname.startsWith(p))) throw Object.assign(new Error('blocked'), { code: 'ENOENT' });
    let file = normalize(join(ROOT, pathname));
    if (!file.startsWith(ROOT)) throw Object.assign(new Error('traversal'), { code: 'ENOENT' });
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      ...(file.endsWith('service-worker.js') ? { 'Service-Worker-Allowed': '/' } : {}),
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Não encontrado');
  }
}).listen(PORT, () => console.log(`Zire Timer em http://localhost:${PORT}`));
