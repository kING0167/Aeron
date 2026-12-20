/* AERON Admin PWA Push Service Worker */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'AERON Admin',
    body: 'You have a new store alert.',
    url: '/orders',
    tag: 'aeron-admin-alert',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    data: {},
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text() || payload.body;
    }
  }

  const targetUrl = (payload.data && payload.data.url) || payload.url || '/orders';

  const notifyPromise = self.registration.showNotification(payload.title || 'AERON Admin', {
    body: payload.body || '',
    icon: payload.icon || '/icon-192.png',
    badge: payload.badge || '/icon-192.png',
    tag: payload.tag || 'aeron-admin-alert',
    renotify: true,
    vibrate: [200, 100, 200],
    data: {
      ...(payload.data || {}),
      url: targetUrl,
    },
  });

  event.waitUntil(
    Promise.allSettled([
      notifyPromise,
      typeof self.navigator?.setAppBadge === 'function' ? self.navigator.setAppBadge() : Promise.resolve(),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl = (event.notification.data && event.notification.data.url) || '/orders';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    (async () => {
      try {
        if (typeof self.navigator?.clearAppBadge === 'function') {
          await self.navigator.clearAppBadge();
        }
      } catch {
        // ignore badge clear failures
      }

      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin)) {
          if ('focus' in client) {
            await client.focus();
          }
          if ('navigate' in client && client.url !== targetUrl) {
            await client.navigate(targetUrl);
          }
          return;
        }
      }

      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })(),
  );
});
