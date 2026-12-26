const CACHE = 'krikbuzz-v11';
const SHELL = ['/', '/extras.js', '/board.js', '/theme.js', '/teams.js', '/scorecard.js', '/pro.js', '/pro.css', '/theme.css', '/manifest.json', '/icon.svg'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

// Network first, saved copy when offline
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !SHELL.includes(url.pathname)) return;
  e.respondWith(fetch(e.request).then((res) => {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match(e.request)));
});

self.addEventListener('push', (e) => e.waitUntil(
  self.registration.showNotification('Wicket!', { body: e.data.text(), icon: '/icon.svg', tag: 'wicket', renotify: true })));

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow('/'));
});