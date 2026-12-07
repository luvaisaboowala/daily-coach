// Offline support: app files cached; news always tries the network first.
const CACHE = 'daily-coach-v4';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'content.js', 'learn-content.js', 'config.json', 'manifest.webmanifest', 'icons/icon-192.png', 'fonts/inter-tight-latin-wght-normal.woff2', 'fonts/jetbrains-mono-latin-500-normal.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
