/* BD-Pharm Service Worker: PWA install support + Web Push notifications */
const CACHE_NAME = 'bdpharm-shell-v1';
const APP_SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first fetch for navigation and assets (never cache API mutations)
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/')) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((cached) => {
          if (cached) return cached;
          return req.mode === 'navigate' ? caches.match('/') : Response.error();
        })
      )
  );
});

// Receive real Web Push notification outside the app
self.addEventListener('push', (event) => {
  let payload = {
    title: 'BD-Pharm',
    body: 'You have a new notification on BD-Pharm.',
    url: '/#feed',
    tag: 'bdpharm-general'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: payload.tag || 'bdpharm-general',
    renotify: true,
    data: {
      url: payload.url || '/#feed'
    }
  };

  const notifyClients = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && typeof client.postMessage === 'function') {
          client.postMessage({
            type: 'BDPHARM_PUSH_SYNC',
            url: payload.url || '/#feed',
            tag: payload.tag || 'bdpharm-general'
          });
        }
      }
    })
    .catch(() => {});

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title || 'BD-Pharm', options),
      notifyClients
    ])
  );
});

// Clicking a notification focuses an open BD-Pharm tab/window and navigates to the target URL
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data?.url || '/#feed';
  let targetUrl = '/#feed';
  try {
    const parsed = new URL(rawUrl, self.location.origin);
    if (parsed.origin === self.location.origin) {
      targetUrl = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    targetUrl = '/#feed';
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.focus();
          if (typeof client.postMessage === 'function') {
            client.postMessage({ type: 'BDPHARM_NAVIGATE', url: targetUrl });
            return undefined;
          }
          if ('navigate' in client) {
            return client.navigate(targetUrl).catch(() => {});
          }
          return undefined;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
