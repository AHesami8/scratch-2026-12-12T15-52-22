/* نوایان service worker: network-first, auto-update, offline-capable */
var CACHE = 'noayan-v3';
var PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/audio.js',
  './js/storage.js',
  './js/ui.js',
  './js/engine.js',
  './js/game.js',
  './js/main.js',
  './js/builtin.js',
  './icons/icon.svg'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(PRECACHE.map(function (u) {
        return c.add(u).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
    .then(function () {
      // Force all open pages to reload once so they pick up the new assets
      return self.clients.matchAll({ type: 'window' }).then(function (clients) {
        clients.forEach(function (c) {
          try { c.postMessage({ type: 'SW_UPDATED', version: CACHE }); } catch (e) {}
        });
      });
    })
  );
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function stripQuery(url) {
  try { return url.split('?')[0].split('#')[0]; } catch (e) { return url; }
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = req.url;

  // Never cache the service worker itself
  if (url.indexOf('/sw.js') !== -1) {
    e.respondWith(fetch(req).catch(function () { return caches.match('./index.html'); }));
    return;
  }

  // Same-origin only for caching
  var sameOrigin = false;
  try { sameOrigin = new URL(url).origin === self.location.origin; } catch (err) {}

  // Network-first for everything (falls back to cache when offline)
  e.respondWith(
    fetch(req).then(function (res) {
      if (sameOrigin && res && res.status === 200 && (res.type === 'basic' || res.type === 'cors')) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function(){});
      }
      return res;
    }).catch(function () {
      // Offline: try exact match, then match ignoring query string
      return caches.match(req).then(function (cached) {
        if (cached) return cached;
        // Try without query string
        return caches.match(stripQuery(url)).then(function (alt) {
          if (alt) return alt;
          if (req.mode === 'navigate') return caches.match('./index.html');
        });
      });
    })
  );
});
