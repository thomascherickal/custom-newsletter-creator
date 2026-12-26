/* Custom Newsletter Creator - service worker.
   App shell is cached so the app opens and works offline. API calls (Kit, AI, Openverse)
   always go to the network and are never cached. */
const CACHE = 'cnc-v13';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/themes.css', './css/app.css',
  './js/data.js', './js/catalog.js', './js/render.js', './js/integrations.js', './js/appearance.js', './js/themestrip.js', './js/lists.js', './js/sponsors.js', './js/vault.js', './js/legacy.js', './js/persistence.js', './js/auth.js', './js/library.js', './js/quality.js', './js/planner.js', './js/account.js', './js/palette.js', './js/app.js',
  './fonts/chakra-petch-latin-400-normal.woff2', './fonts/chakra-petch-latin-600-normal.woff2', './fonts/fraunces-latin-400-normal.woff2', './fonts/fraunces-latin-600-italic.woff2', './fonts/fredoka-latin-600-normal.woff2', './fonts/ibm-plex-sans-latin-400-normal.woff2', './fonts/ibm-plex-sans-latin-600-normal.woff2', './fonts/open-sans-latin-400-normal.woff2', './fonts/open-sans-latin-600-normal.woff2', './fonts/open-sans-latin-700-normal.woff2',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/icon-180.png', './icons/df-logo.jpg', './icons/thumb.png', './data/openrouter-models.json'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('cnc-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // Stale-while-revalidate for the app's own files. Pages always use the plain shell address,
  // so text sent from the Share menu (?title=...) is never written to the cache.
  const key = req.mode === 'navigate' ? './index.html' : url.origin + url.pathname;
  e.respondWith(caches.match(key).then(hit => {
    const net = fetch(key).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
      return res;
    }).catch(() => hit || Response.error());
    if (hit) e.waitUntil(net);
    return hit || net;
  }));
});
