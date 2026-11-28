/* Global Market Pulse service worker: makes the app installable and handles notifications. */
const CACHE = 'gmp-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Network-first for page loads, so updates always arrive; cached shell when offline.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match('./index.html')),
  );
});

// Tapping a notification opens (or focuses) the app on the affected country.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const hash = data.iso3 ? `#country-${data.iso3}` : data.tab ? `#${data.tab}` : '';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = all.find((c) => c.url.startsWith(self.registration.scope));
    if (client) {
      client.postMessage({ type: 'open', iso3: data.iso3, tab: data.tab });
      return client.focus();
    }
    return self.clients.openWindow(`${self.registration.scope}${hash}`);
  })());
});

// Ready for a future backend: a Web Push payload {title, body, iso3, severity} is shown as-is.
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(payload.title || 'Global Market Pulse', {
    body: payload.body || 'New market alert',
    icon: 'icons/icon-192.png',
    badge: 'icons/badge-96.png',
    tag: payload.tag,
    data: { iso3: payload.iso3 },
  }));
});
