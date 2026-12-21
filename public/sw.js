self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    (async function () {
      try {
        if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
          var keys = await caches.keys();
          await Promise.all(
            keys.map(function (key) {
              return caches.delete(key).catch(function () {});
            })
          );
        }
      } catch (e) {}
      try {
        await self.registration.unregister();
      } catch (e) {}
    })()
  );
});
