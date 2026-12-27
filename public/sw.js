/*
 * Offline support. The build replaces both placeholders below with a content
 * hash and the full list of built files (see vite.config.ts). Every URL is
 * relative to this file, so it works under any GitHub Pages path.
 */
const VERSION = '__VERSION__';
const FILES = ['__PRECACHE__'];
const PREFIX = 'foundryos-';
const CACHE = PREFIX + VERSION;
const PAGE = new URL('./index.html', self.location).href;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // "reload" skips the HTTP cache, so a new version never stores old files.
      cache.addAll(FILES.map((file) => new Request(new URL(file, self.location).href, { cache: 'reload' }))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(PREFIX) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  // The page and its hashed files always come from the same cached version.
  // Updates arrive as a whole when a new worker takes over.
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then((cache) => cache.match(PAGE)).then((hit) => hit || fetch(request)));
    return;
  }
  event.respondWith(caches.open(CACHE).then((cache) => cache.match(request, { ignoreSearch: true })).then((hit) => hit || fetch(request)));
});
