// Network first, so updates show up right away; the cache is only for being offline.
const CACHE = 'morsel-v1';
const SHELL = ['/', '/css/app.css', '/manifest.webmanifest', '/js/app.js', '/js/ui.js', '/js/store.js', '/js/api.js', '/js/editor.js', '/js/add.js', '/js/meal.js', '/js/voice.js', '/js/sleeptimer.js', '/js/chart.js', '/js/views/graphs.js', '/js/views/extras.js', '/js/views/workout.js', '/js/views/cooking.js', '/js/eating.js', '/js/shared/patterns.js', '/js/shared/workout.js', '/js/shared/exercises.js', '/js/shared/quality.js', '/js/shared/foodicons.js', '/js/shared/pushups.js', '/js/shared/sleep.js', '/js/keypad.js', '/js/habits.js', '/js/views/health.js', '/js/shared/health.js', '/js/calc.js', '/js/scan.js', '/js/shared/nutrition.js', '/js/views/today.js', '/js/views/calendar.js', '/js/views/chat.js', '/js/views/settings.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('/'))),
  );
});
