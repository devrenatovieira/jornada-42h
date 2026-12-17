/**
 * Service Worker do Jornada 42h — funcionamento offline.
 * Estratégia: pré-cache do "app shell" na instalação + cache-first para arquivos da própria origem.
 * Nenhuma requisição para outros domínios é feita ou armazenada.
 *
 * Ao alterar qualquer arquivo da aplicação, incremente CACHE_VERSION.
 * O teste tests/unit/precache.test.js garante que todo arquivo da aplicação esteja nesta lista.
 */
const CACHE_VERSION = 'v2.3.0';
const CACHE_NAME = `jornada42h-${CACHE_VERSION}`;

const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './css/app.css',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/qrcode.svg',
  './assets/brand/transire.png',
  './assets/brand/amazonas-inovare.png',
  './assets/brand/zire.mp4',
  './src/theme-boot.js',
  './src/app.js',
  './src/router.js',
  './src/core/calculations.js',
  './src/core/validation.js',
  './src/database/db.js',
  './src/database/historyRepository.js',
  './src/database/settingsRepository.js',
  './src/database/usersRepository.js',
  './src/services/backup.js',
  './src/services/theme.js',
  './src/ui/dialog.js',
  './src/ui/dom.js',
  './src/ui/entry-picker.js',
  './src/ui/icon-data.js',
  './src/ui/toast.js',
  './src/pages/dashboard.js',
  './src/pages/table.js',
  './src/pages/history.js',
  './src/pages/settings.js',
  './src/pages/display.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('jornada42h-') && key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // nunca intercepta/armazena terceiros
  // Vídeo usa requisições parciais (Range): deixa o navegador buscar direto da rede.
  if (request.headers.has('range')) return;

  // Navegação: devolve o index.html do cache (roteamento é por hash).
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => cached || fetch(request)),
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    }),
  );
});
