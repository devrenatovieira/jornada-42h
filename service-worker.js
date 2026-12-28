/**
 * Service Worker do Jornada 42h — funcionamento offline.
 * Estratégia: pré-cache do "app shell" na instalação + cache-first para arquivos da própria origem.
 * Nenhuma requisição para outros domínios é feita ou armazenada.
 *
 * Ao alterar qualquer arquivo da aplicação, incremente CACHE_VERSION.
 * O teste tests/unit/precache.test.js garante que todo arquivo da aplicação esteja nesta lista.
 */
const CACHE_VERSION = 'v2.17.0';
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
  './assets/rain.svg',
  './assets/stars.svg',
  './assets/manaus.svg',
  './assets/manaus-luzes.svg',
  './assets/boto.svg',
  './assets/fundos/aurora.svg',
  './assets/fundos/aurora-celular.svg',
  './assets/fundos/floresta.svg',
  './assets/fundos/floresta-celular.svg',
  './assets/fundos/encontro-das-aguas.svg',
  './assets/fundos/encontro-das-aguas-celular.svg',
  './assets/fundos/galaxia.svg',
  './assets/fundos/galaxia-celular.svg',
  './assets/fundos/por-do-sol.svg',
  './assets/fundos/por-do-sol-celular.svg',
  './assets/fundos/grafite.svg',
  './assets/fundos/grafite-celular.svg',
  './assets/brand/transire.png',
  './assets/brand/amazonas-inovare.png',
  './assets/brand/zire.mp4',
  './src/theme-boot.js',
  './src/app.js',
  './src/router.js',
  './src/core/backgrounds.js',
  './src/core/calculations.js',
  './src/core/day-colors.js',
  './src/core/moon.js',
  './src/core/sun.js',
  './src/core/validation.js',
  './src/database/backgroundsRepository.js',
  './src/database/db.js',
  './src/database/historyRepository.js',
  './src/database/settingsRepository.js',
  './src/database/usersRepository.js',
  './src/services/background.js',
  './src/services/backup.js',
  './src/services/theme.js',
  './src/services/reminders.js',
  './src/services/weather.js',
  './src/services/widget.js',
  './src/ui/background-picker.js',
  './src/ui/dialog.js',
  './src/ui/display-parts.js',
  './src/ui/dom.js',
  './src/ui/entry-picker.js',
  './src/ui/fullscreen.js',
  './src/ui/countdown-ring.js',
  './src/ui/icon-data.js',
  './src/ui/sky.js',
  './src/ui/sky-window.js',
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
  if (url.pathname.startsWith('/api/')) return; // API sempre na rede
  if (url.pathname.startsWith('/downloads/')) return; // APK: sempre o mais novo, nunca o do cache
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

// ---------- Lembretes de saída (Web Push) ----------
// O app grava em Cache Storage o lembrete vigente ({ id, exitAt }); avisos de um agendamento antigo
// (horário corrigido) chegam com outro id e são descartados. O navegador exige que todo push
// mostre uma notificação, então o descarte mostra uma silenciosa e a fecha em seguida.
const REMINDER_STATE = { cache: 'zire-reminder-state', url: '/__reminder-state.json' };

async function currentReminderId() {
  try {
    const response = await (await caches.open(REMINDER_STATE.cache)).match(REMINDER_STATE.url);
    return response ? (await response.json()).id : null;
  } catch {
    return null;
  }
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      /** @type {{ id?: string, title?: string, body?: string, minutesLeft?: number }} */
      let data = {};
      try {
        data = event.data ? event.data.json() : {};
      } catch {
        data = { body: event.data ? event.data.text() : '' };
      }
      const current = await currentReminderId();
      if (data.id && current && data.id !== current) {
        await self.registration.showNotification('Zire Timer', { tag: 'zire-stale', silent: true });
        (await self.registration.getNotifications({ tag: 'zire-stale' })).forEach((n) => n.close());
        return;
      }
      await self.registration.showNotification(data.title || 'Zire Timer', {
        body: data.body || 'Hora de bater o ponto de saída.',
        tag: 'zire-exit',
        renotify: true,
        requireInteraction: (data.minutesLeft ?? 10) <= 2,
        icon: './assets/icons/icon-192.png',
        badge: './assets/icons/icon-192.png',
        lang: 'pt-BR',
        data: { url: '/#/dashboard' },
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (open) return open.focus();
      return self.clients.openWindow(event.notification.data?.url || '/');
    })(),
  );
});
