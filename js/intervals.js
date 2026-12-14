// Source de données : intervals.icu (synchronisé gratuitement avec Garmin Connect).
// La clé API est saisie par toi et reste dans le stockage local de cet appareil :
// elle n'est jamais écrite dans le code ni envoyée ailleurs qu'à intervals.icu.

const LS_CFG = 'intervals_cfg';
const LS_ACTS = 'activities';
const API = 'https://intervals.icu/api/v1';

const load = (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export const getConfig = () => load(LS_CFG, { apiKey: '', athleteName: '' });
export const setConfig = (c) => save(LS_CFG, c);
export const isConnected = () => !!getConfig().apiKey;
export const getCachedActivities = () => load(LS_ACTS, { items: [], syncedAt: 0, demo: false });
export const setCachedActivities = (v) => save(LS_ACTS, v);

export function disconnect() {
  localStorage.removeItem(LS_CFG);
  setCachedActivities({ items: [], syncedAt: 0, demo: false });
}

async function get(path, apiKey = getConfig().apiKey) {
  let res;
  try {
    res = await fetch(API + path, {
      headers: { Authorization: 'Basic ' + btoa('API_KEY:' + apiKey) },
      credentials: 'omit',
      cache: 'no-store',
    });
  } catch {
    throw new Error('Impossible de joindre intervals.icu (réseau, ou appel bloqué par le navigateur).');
  }
  if (res.status === 401 || res.status === 403) throw new Error('Clé API refusée par intervals.icu : vérifie-la dans Settings → Developer Settings.');
  if (res.status === 429) throw new Error('Trop de requêtes vers intervals.icu, réessaie dans quelques minutes.');
  if (!res.ok) throw new Error(`Erreur intervals.icu (${res.status}).`);
  return res.json();
}

/** Vérifie la clé et renvoie le nom de l'athlète. */
export async function testKey(apiKey) {
  const a = await get('/athlete/0', apiKey);
  return { name: [a.firstname, a.lastname].filter(Boolean).join(' ') || a.name || 'athlète', hrMax: runHrMax(a) };
}

/** FC max course renseignée dans intervals.icu (réglages du sport « Run »), si disponible. */
function runHrMax(a) {
  const ss = (a.sportSettings || []).find((x) => (x.types || []).includes('Run')) || (a.sportSettings || [])[0];
  const v = Number(ss?.max_hr || a.max_hr || a.icu_max_hr);
  return v > 120 && v < 230 ? v : null;
}

const day = (d) => d.toISOString().slice(0, 10);

const slim = (a) => ({
  id: a.id, name: a.name || 'Course', type: a.type, sport_type: a.type,
  start_date_local: a.start_date_local, distance: a.distance || 0,
  moving_time: a.moving_time || a.elapsed_time || 0, elapsed_time: a.elapsed_time,
  total_elevation_gain: a.total_elevation_gain, average_heartrate: a.average_heartrate,
  average_speed: a.average_speed, load: a.icu_training_load ?? null,
});

/** Récupère les activités des 120 derniers jours. */
export async function sync() {
  const newest = new Date();
  newest.setDate(newest.getDate() + 1);
  const oldest = new Date(Date.now() - 120 * 86400e3);
  const list = await get(`/athlete/0/activities?oldest=${day(oldest)}&newest=${day(newest)}`);
  const items = list.filter((a) => a.start_date_local && a.type && (a.moving_time || a.elapsed_time)).map(slim);
  try {
    const ath = await get('/athlete/0');
    setConfig({ ...getConfig(), hrMax: runHrMax(ath) });
  } catch { /* FC max facultative */ }
  const v = { items, syncedAt: Date.now(), demo: false };
  setCachedActivities(v);
  return v;
}

const LS_DET = 'activity_details';
export const getDetails = () => load(LS_DET, {});

/** Détail d'une activité : fractions (tours Garmin ou détection intervals.icu) et seuils cardiaques. */
export async function fetchDetail(id) {
  const a = await get(`/activity/${encodeURIComponent(id)}?intervals=true`);
  const ivs = (a.icu_intervals || []).map((x) => ({
    type: x.type || '',
    time: x.moving_time || x.elapsed_time || 0,
    dist: x.distance || 0,
    speed: x.average_speed || (x.distance && x.moving_time ? x.distance / x.moving_time : 0),
    hr: x.average_heartrate || null,
    elev: x.total_elevation_gain || 0,
  }));
  return {
    intervals: ivs,
    lthr: a.lthr || a.icu_lthr || null,
    maxHrAthlete: a.athlete_max_hr || null,
    avgHr: a.average_heartrate || null,
    elev: a.total_elevation_gain || 0,
  };
}

/** Récupère le détail des courses récentes qui n'en ont pas encore (10 max par synchro). */
export async function syncDetails(items, isRun) {
  const det = getDetails();
  const since = Date.now() - 21 * 86400e3;
  const todo = items.filter((a) => isRun(a) && !det[a.id] && new Date(a.start_date_local.replace('Z', '')) > since).slice(0, 10);
  for (const a of todo) {
    try { det[a.id] = await fetchDetail(a.id); } catch { /* on réessaiera à la prochaine synchro */ }
  }
  // On ne garde que les 60 derniers jours
  const keep = new Set(items.map((a) => String(a.id)));
  for (const k of Object.keys(det)) if (!keep.has(k)) delete det[k];
  save(LS_DET, det);
  return det;
}

export { demoActivities } from './demo.js';
