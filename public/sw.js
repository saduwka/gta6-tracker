// Offline support: app shell is precached, map tiles and fonts are cached as you view them.
const VERSION = 'v2';
const SHELL = `shell-${VERSION}`;
const TILES = 'tiles';
const FONTS = 'fonts';
const MAX_TILES = 600;
const SHELL_FILES = [
  './', 'index.html', 'app.js', 'style.css', 'manifest.webmanifest',
  'data/locations.min.json', 'data/districts.min.json',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'icons/icon-192.png', 'icons/favicon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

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

// Serve the shell from cache at once and refresh it in the background, so new versions land on the next launch.
async function staleWhileRevalidate(e) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(e.request, { ignoreSearch: true });
  const fresh = fetch(e.request).then(res => { if (res.ok) cache.put(e.request, res.clone()); return res; });
  if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
  return fresh;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.includes('/api/')) return;
  if (url.hostname === 'fbritoferreira.github.io') return e.respondWith(cacheFirst(req, TILES, MAX_TILES));
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return e.respondWith(cacheFirst(req, FONTS));
  if (url.origin === location.origin) e.respondWith(staleWhileRevalidate(e));
});
