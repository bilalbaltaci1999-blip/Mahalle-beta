// Keep activation non-destructive. Cache cleanup belongs in a versioned
// migration, not in every service-worker activation.
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});
