// Service worker : fonctionnement hors ligne et notifications.
const CACHE = 'coach-v30';
const DATA_CACHE = 'coach-data'; // données du rappel, écrites par l'appli
const ASSETS = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/plan.js', 'js/vdot.js', 'js/intervals.js', 'js/demo.js', 'js/wizard.js', 'js/feedback.js', 'js/details.js', 'js/guide.js', 'js/exercises.js', 'js/upper.js', 'js/discipline.js', 'js/push.js', 'js/ics.js', 'icon.svg', 'manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== DATA_CACHE).map((k) => caches.delete(k)))));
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
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('./'))));
});

// Rappel quotidien en arrière-plan : Chrome (Android, appli installée) réveille le service worker
// de temps en temps ; on notifie alors le programme du jour s'il ne l'a pas déjà été.
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
async function dataGet(k) { const r = await (await caches.open(DATA_CACHE)).match(`./__data/${k}`); return r ? r.json() : null; }
async function dataPut(k, v) { await (await caches.open(DATA_CACHE)).put(`./__data/${k}`, new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })); }

async function dailyReminder() {
  const d = await dataGet('reminders');
  if (!d?.enabled) return;
  const now = new Date();
  const today = ymd(now);
  const [hh, mm] = String(d.time || '07:30').split(':').map(Number);
  const min = now.getHours() * 60 + now.getMinutes();
  // Chrome choisit l'heure du réveil : on accepte à partir de 3 h avant l'heure du rappel, et jamais après 22 h.
  if (min < hh * 60 + mm - 180 || min >= 22 * 60) return;
  if ((await dataGet('notified')) === today) return;
  const body = d.days?.[today];
  if (!body) return;
  await self.registration.showNotification('Au programme aujourd\'hui', { body, icon: 'icon.svg', tag: 'daily' });
  await dataPut('notified', today);
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'daily-reminder') e.waitUntil(dailyReminder()); });
