/* Service Worker PWA — Expediente Clínico Digital (IMSS Bienestar | HG San Felipe del Progreso)
 * Permite que la aplicación cargue sin conexión a internet sin recargar páginas ni perder capturas.
 * Las peticiones /api/* se gestionan en el cliente vía IndexedDB + cola de sincronización.
 */

const SHELL_CACHE = 'hospital-shell-v2';
const RUNTIME_CACHE = 'hospital-runtime-v2';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/favicon.png',
  '/imss-bienestar-logo.webp',
  '/imss-bienestar-logo.png',
  '/logo_edomex.webp',
  '/imss_eagle_emblem.webp',
  '/hospital_fachada-800w.webp',
  '/hospital_fachada-1600w.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([SHELL_CACHE, RUNTIME_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => !validCaches.has(k))
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Solo gestionar recursos del mismo origen
  if (url.origin !== self.location.origin) return;

  // Nunca interceptar llamadas API ni el propio Service Worker
  if (url.pathname.startsWith('/api/') || url.pathname === '/api' || url.pathname === '/sw.js') {
    return;
  }

  // 1. Navegaciones SPA: red primero (3s) -> fallback al App Shell en caché (/index.html)
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkRes = await fetchWithTimeout(req, 3500);
          if (networkRes && networkRes.ok) {
            const shell = await caches.open(SHELL_CACHE);
            shell.put('/index.html', networkRes.clone()).catch(() => {});
          }
          return networkRes;
        } catch {
          const shell = await caches.open(SHELL_CACHE);
          const cachedIndex = (await shell.match('/index.html')) || (await shell.match('/'));
          if (cachedIndex) return cachedIndex;
          return new Response(
            '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Modo Offline</title></head><body style="font-family:system-ui;padding:32px;text-align:center;"><h2>Sin conexión a internet</h2><p>Reconecta para cargar el Expediente Clínico por primera vez.</p></body></html>',
            { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
      })()
    );
    return;
  }

  // 2. Chunks JS/CSS con hash inmutable de Vite (/assets/*): caché primero, luego red
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      (async () => {
        const runtime = await caches.open(RUNTIME_CACHE);
        const cached = await runtime.match(req);
        if (cached) return cached;
        try {
          const networkRes = await fetch(req);
          if (networkRes && networkRes.ok) {
            runtime.put(req, networkRes.clone()).catch(() => {});
          }
          return networkRes;
        } catch {
          return new Response('', { status: 504, statusText: 'Offline' });
        }
      })()
    );
    return;
  }

  // 3. Imágenes y demás archivos estáticos: stale-while-revalidate
  event.respondWith(
    (async () => {
      const cached = await caches.match(req);
      const fetchPromise = fetch(req)
        .then(async (networkRes) => {
          if (networkRes && networkRes.ok) {
            const runtime = await caches.open(RUNTIME_CACHE);
            runtime.put(req, networkRes.clone()).catch(() => {});
          }
          return networkRes;
        })
        .catch(() => null);

      if (cached) return cached;
      const networkRes = await fetchPromise;
      return networkRes || new Response('', { status: 504, statusText: 'Offline' });
    })()
  );
});
