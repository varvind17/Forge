// Offline cache: network-first for pages, cache-first for built assets.
const CACHE = 'forge-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('forge-v') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Built-in exercise photos (free-exercise-db on GitHub): cache-first, so ones you've seen work offline.
  if (e.request.method === 'GET' && url.hostname === 'raw.githubusercontent.com' && url.pathname.includes('/free-exercise-db/')) {
    e.respondWith(caches.open('forge-photos').then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // The version check must always reach the network.
  if (url.pathname.endsWith('/version.json')) return;
  const isPage = e.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  // Pages: always ask the network first, bypassing the browser's HTTP cache, so a new version shows up.
  if (isPage) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(url.origin + url.pathname, c)); return r; })
      .catch(() => caches.match(url.origin + url.pathname).then((r) => r || caches.match(new URL('./', self.location).href))));
  } else {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); }
      return r;
    })));
  }
});
