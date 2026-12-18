// Only the static offline page is cached. Never store authenticated pages,
// API data, uploads or queued form submissions in the service worker.
const cacheName = 'radhix-offline-v1';
const offline = '/offline.html';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.add(offline)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('radhix-offline-') && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /^\/(api|uploads)(\/|$)/.test(url.pathname)) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(offline)) || Response.error();
  }));
});

self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('CRM', {
    body: 'New activity. Open your workspace to review.',
    icon: '/radhix-icon.png',
    tag: 'workspace-activity',
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/notifications'));
});
