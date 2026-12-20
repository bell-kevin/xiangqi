/*
 * The service worker that lets the game be installed and played offline.
 *
 * The build prepends two constants (see vite.config.ts): VERSION, which
 * changes whenever any built file does, and PRECACHE, every file the app
 * needs. Installing caches all of them up front, the bot's worker included,
 * so the game works offline from the first visit onwards, not just for the
 * files that happened to be loaded.
 */
/* global VERSION, PRECACHE */

const CACHE = `xiangqi-${VERSION}`;

// A new version takes over as soon as it has cached everything, rather than
// waiting for every tab of the old one to close; the page reloads itself onto
// it (see main.tsx), so an update shows on the next visit or reload.
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // `reload` skips the browser's HTTP cache, which GitHub Pages lets keep
      // files for ten minutes, so the new version never caches old files.
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

// On taking over, clear out the old version's cache.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('xiangqi-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** Stores a good response for next time, without holding up this one. */
const remember = (request, response) => {
  if (response.ok) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy));
  }
  return response;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    // The page itself: from the network when there is one, so a new release
    // shows up on the next visit, and from the cache when offline.
    // `no-cache` asks the server whether the page changed instead of trusting
    // the browser's ten-minute HTTP cache, so a new release is seen at once.
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((response) => remember('./', response))
        .catch(() =>
          caches.match('./', { ignoreVary: true }).then((cached) => cached ?? Response.error()),
        ),
    );
    return;
  }

  // Everything else has a content hash in its name or never changes, so the
  // cached copy is always the right one. `ignoreVary`, because a server that
  // sends `Vary: Origin` would otherwise make the module scripts, which are
  // requested with an Origin header, miss the copies cached without one.
  event.respondWith(
    caches
      .match(request, { ignoreVary: true })
      .then((cached) => cached ?? fetch(request).then((response) => remember(request, response))),
  );
});
