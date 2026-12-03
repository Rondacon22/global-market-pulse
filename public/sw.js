/* Global Market Pulse service worker: makes the app installable and handles notifications. */
const CACHE = 'gmp-shell-v5';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE && k !== 'gmp-config').map((k) => caches.delete(k)));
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
  // Owner notifications (new contact message) open a website page such as the inbox.
  if (data.url) {
    const target = `${self.registration.scope}${data.url}`;
    event.waitUntil((async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = all.find((c) => c.url.startsWith(target));
      if (open) return open.focus();
      return self.clients.openWindow(target);
    })());
    return;
  }
  const hash = data.iso3 ? `#country-${data.iso3}` : data.tab ? `#${data.tab}` : '';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = `${self.registration.scope}app/`;
    // An open dashboard handles the tap itself; an open website page is sent to the dashboard.
    const dash = all.find((c) => c.url.startsWith(app.slice(0, -1)));
    if (dash) {
      dash.postMessage({ type: 'open', iso3: data.iso3, tab: data.tab });
      return dash.focus();
    }
    const page = all.find((c) => c.url.startsWith(self.registration.scope));
    if (page && 'navigate' in page) {
      await page.focus();
      return page.navigate(`${app}${hash}`).catch(() => self.clients.openWindow(`${app}${hash}`));
    }
    return self.clients.openWindow(`${app}${hash}`);
  })());
});

// Safari may revoke push permission if a push shows nothing, so never skip the banner there.
const isSafari = /Safari/.test(self.navigator.userAgent) && !/Chrome|Chromium|Edg|Firefox/.test(self.navigator.userAgent);

// Push from the alert server (works while the app is closed).
// Payload: { title, body, tag, iso3, tab, severity, vibrate, time, url? } (url: owner notifications)
self.addEventListener('push', (event) => {
  let p = {};
  try { p = event.data ? event.data.json() : {}; } catch { p = { body: event.data && event.data.text() }; }
  event.waitUntil((async () => {
    // The open app already shows this alert as an in-app card; avoid a duplicate system banner.
    if (!isSafari && p.tag !== 'gmp-test' && !p.url) {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (all.some((c) => c.focused && c.visibilityState === 'visible')) return;
    }
    await self.registration.showNotification(p.title || 'Global Market Pulse', {
      body: p.body || 'New market alert',
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      tag: p.tag || undefined,
      renotify: Boolean(p.tag),
      requireInteraction: p.severity === 'critical',
      vibrate: p.vibrate ? [180, 80, 180] : undefined,
      timestamp: p.time || Date.now(),
      data: { iso3: p.iso3, tab: p.tab, url: p.url },
    });
  })());
});

// The browser renewed this device's push address: re-register it with the alert server.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open('gmp-config');
    const res = await cache.match('push-config');
    const config = res ? await res.json() : null;
    if (!config || !config.server) return;
    const b64 = config.vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/');
    const key = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
    const sub = event.newSubscription || await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const post = (path, body) => fetch(config.server + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (event.oldSubscription) await post('/api/unsubscribe', { endpoint: event.oldSubscription.endpoint }).catch(() => {});
    await post('/api/subscribe', { subscription: sub.toJSON(), prefs: config.prefs, watchlist: config.watchlist, rules: config.rules });
  })());
});
