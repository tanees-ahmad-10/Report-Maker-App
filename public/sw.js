const CACHE_NAME = 'hr-daily-report-manager-v6';
const APP_SHELL = ['./', './index.html', './manifest.webmanifest', './app-icon.svg', './fonts/NotoNaskhArabic.ttf'];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    const response = await fetch('./index.html');
    const html = await response.text();
    const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(match => match[1]);
    await Promise.all(assets.map(asset => cache.add(asset)));
  })());
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('hr-daily-report-manager-') && key !== CACHE_NAME)
    .map(key => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    try {
      const response = await fetch(event.request);
      if (response.ok) {
        caches.open(CACHE_NAME)
          .then(cache => cache.put(event.request, response.clone()))
          .catch(error => console.error('Could not cache offline response.', error));
      }
      return response;
    } catch (error) {
      if (event.request.mode === 'navigate') {
        const shell = await caches.match('./index.html');
        if (shell) return shell;
      }
      throw error;
    }
  })());
});
