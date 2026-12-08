// Offline support: app shell is precached per version, map tiles and fonts are cached as you view them.
// VERSION is replaced with the commit hash on deploy, so every deploy produces a new worker.
const VERSION = 'dev';
const SHELL = `shell-${VERSION}`;
const TILES = 'tiles';
const FONTS = 'fonts';
const MAX_TILES = 600;
const SHELL_FILES = [
  './', 'index.html', 'app.js', 'cloud.js', 'style.css', 'manifest.webmanifest',
  'data/locations.min.json', 'data/ru.json', 'data/districts.min.json',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'icons/icon-192.png', 'icons/favicon.png', 'version.json',
];

self.addEventListener('install', e => {
  // cache: 'reload' skips the HTTP cache so a new version never precaches stale files
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES.map(u => new Request(u, { cache: 'reload' })))));
});

// The page asks for this when the user taps "Обновить".
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function cacheFirst(req, name, max) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') { await cache.put(req, res.clone()); if (max) trim(cache, max); }
  return res;
}

// The shell comes from this version's cache, so a page never mixes files from two deploys.
async function shellFirst(req) {
  const hit = await caches.match(req, { cacheName: SHELL, ignoreSearch: true });
  return hit || fetch(req);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.includes('/api/')) return;
  if (url.hostname === 'fbritoferreira.github.io') return e.respondWith(cacheFirst(req, TILES, MAX_TILES));
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return e.respondWith(cacheFirst(req, FONTS));
  if (url.origin === location.origin) e.respondWith(shellFirst(req));
});
