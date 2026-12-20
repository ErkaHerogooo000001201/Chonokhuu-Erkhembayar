/* eslint-disable no-undef */
const CACHE_NAME = 'ub-air-pwa-v4';

const FIREBASE_CONFIG = {
  projectId: 'arboreal-advice-bxtlg',
  appId: '1:150849179155:web:5fa5653990e069d65079e6',
  apiKey: 'AIzaSyBRfpYWhCxHx-Q87SDjb_3kg8cokDmJU54',
  authDomain: 'arboreal-advice-bxtlg.firebaseapp.com',
  storageBucket: 'arboreal-advice-bxtlg.firebasestorage.app',
  messagingSenderId: '150849179155',
};

function sanitizeTargetUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '/';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin === self.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
  } catch {
    return '/';
  }
  return '/';
}

// Initialize Firebase Cloud Messaging (compat) inside existing /sw.js
try {
  importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');

  if (!firebase.apps.length) {
    firebase.initializeApp(FIREBASE_CONFIG);
  }

  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    // If Firebase already provided a notification object, FCM auto-displays it.
    // Returning early avoids showing a duplicate notification.
    if (
      payload &&
      payload.notification &&
      (payload.notification.title || payload.notification.body)
    ) {
      return;
    }

    const data = (payload && payload.data) || {};
    const title =
      (typeof data.title === 'string' && data.title.trim()) ||
      (payload && payload.notification && payload.notification.title) ||
      'Агаар';
    const body =
      (typeof data.body === 'string' && data.body.trim()) ||
      (payload && payload.notification && payload.notification.body) ||
      'Агаарын чанарын шинэ мэдэгдэл';
    const url = sanitizeTargetUrl(data.url);

    return self.registration.showNotification(title, {
      body,
      icon: '/icon-512.png',
      data: { url },
    });
  });
} catch {
  // Keep PWA caching & notificationclick operational if CDN importScripts fails offline
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(['/']))
      .catch(() => undefined)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Only handle same-origin requests; never cache /api/ so AQI is always fresh
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Navigation requests: network first, fall back to cached page or '/'
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || caches.match('/'))
        )
    );
    return;
  }

  // Same-origin static assets: network first with cache fallback when offline
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, copy))
            .catch(() => undefined);
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/';
  const targetUrl = sanitizeTargetUrl(rawUrl);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          if ('navigate' in client) {
            return client
              .navigate(targetUrl)
              .then((navigated) => (navigated ? navigated.focus() : undefined));
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
