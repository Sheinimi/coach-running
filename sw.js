// Service worker : fonctionnement hors ligne.
const CACHE = 'coach-v31';
const ASSETS = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/plan.js', 'js/vdot.js', 'js/intervals.js', 'js/wizard.js', 'js/feedback.js', 'js/details.js', 'js/guide.js', 'js/exercises.js', 'js/upper.js', 'js/discipline.js', 'js/ics.js', 'icon.svg', 'manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
// Réseau d'abord pour l'appli (mises à jour), cache en secours ; les appels à intervals.icu ne sont jamais mis en cache.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    // no-cache : toujours revalider auprès du serveur (sinon le cache HTTP du navigateur peut servir
    // une ancienne page pendant 10 min après une mise à jour, avec d'anciennes règles de sécurité).
    fetch(e.request.url, { cache: 'no-cache' })
      .then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
