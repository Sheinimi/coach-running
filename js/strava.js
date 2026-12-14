// Connexion à l'API Strava (OAuth 2) directement depuis le navigateur.
// Les identifiants de TON application Strava restent dans le stockage local de ton appareil.

const LS_CFG = 'strava_cfg';
const LS_TOK = 'strava_tokens';
const LS_ACTS = 'strava_activities';

const load = (k, d = null) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

export const getConfig = () => load(LS_CFG, { clientId: '', clientSecret: '' });
export const setConfig = (c) => save(LS_CFG, c);
export const getTokens = () => load(LS_TOK);
export const isConnected = () => !!getTokens()?.refresh_token;
export const getCachedActivities = () => load(LS_ACTS, { items: [], syncedAt: 0, demo: false });
export const setCachedActivities = (v) => save(LS_ACTS, v);

export function redirectUri() {
  return location.origin + location.pathname;
}

export function authorize() {
  const { clientId } = getConfig();
  const url = new URL('https://www.strava.com/oauth/authorize');
  url.search = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri(),
    approval_prompt: 'auto',
    scope: 'read,activity:read_all',
  });
  location.href = url.toString();
}

async function tokenRequest(params) {
  const { clientId, clientSecret } = getConfig();
  const res = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...params }),
  });
  if (!res.ok) throw new Error(`Strava a refusé l'authentification (${res.status}). Vérifie Client ID / Client Secret.`);
  const t = await res.json();
  const prev = getTokens() || {};
  save(LS_TOK, { ...prev, ...t, athlete: t.athlete || prev.athlete });
  return t;
}

/** À appeler au chargement : termine l'OAuth si Strava nous renvoie un ?code=. */
export async function handleCallback() {
  const q = new URLSearchParams(location.search);
  if (!q.has('code') && !q.has('error')) return false;
  history.replaceState(null, '', redirectUri());
  if (q.has('error')) throw new Error('Connexion Strava annulée.');
  await tokenRequest({ code: q.get('code'), grant_type: 'authorization_code' });
  return true;
}

async function accessToken() {
  const t = getTokens();
  if (!t) throw new Error('Strava non connecté.');
  if (t.expires_at - 120 > Date.now() / 1000) return t.access_token;
  const n = await tokenRequest({ refresh_token: t.refresh_token, grant_type: 'refresh_token' });
  return n.access_token;
}

export function disconnect() {
  localStorage.removeItem(LS_TOK);
  setCachedActivities({ items: [], syncedAt: 0, demo: false });
}

const slim = (a) => ({
  id: a.id, name: a.name, type: a.type, sport_type: a.sport_type,
  start_date_local: a.start_date_local, distance: a.distance,
  moving_time: a.moving_time, elapsed_time: a.elapsed_time,
  total_elevation_gain: a.total_elevation_gain,
  average_heartrate: a.average_heartrate, average_speed: a.average_speed,
});

/** Récupère les activités des 120 derniers jours. */
export async function sync() {
  const token = await accessToken();
  const after = Math.floor(Date.now() / 1000) - 120 * 86400;
  const items = [];
  for (let page = 1; page <= 5; page++) {
    const res = await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=200&page=${page}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 429) throw new Error('Limite de requêtes Strava atteinte, réessaie dans 15 min.');
    if (!res.ok) throw new Error(`Erreur Strava ${res.status}`);
    const batch = await res.json();
    items.push(...batch.map(slim));
    if (batch.length < 200) break;
  }
  const v = { items, syncedAt: Date.now(), demo: false };
  setCachedActivities(v);
  return v;
}

/** Données fictives pour essayer l'appli sans compte Strava. */
export function demoActivities() {
  const items = [];
  const now = new Date();
  let id = 1;
  for (let d = 90; d >= 1; d--) {
    const date = new Date(now);
    date.setDate(now.getDate() - d);
    const wd = (date.getDay() + 6) % 7;
    if (![1, 3, 5, 6].includes(wd)) continue;
    const prog = 1 + (90 - d) / 300;
    let km, pace;
    if (wd === 6) { km = 12 * prog; pace = 345; }
    else if (wd === 3) { km = 8 * prog; pace = d % 14 < 7 ? 290 : 320; }
    else { km = 7 * prog; pace = 340; }
    date.setHours(18, 30, 0, 0);
    items.push({
      id: id++, name: wd === 6 ? 'Sortie longue' : wd === 3 ? 'Fractionné' : 'Footing',
      type: 'Run', sport_type: 'Run',
      start_date_local: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T18:30:00Z`,
      distance: Math.round(km * 1000), moving_time: Math.round(km * pace), elapsed_time: Math.round(km * pace) + 60,
      total_elevation_gain: 40, average_heartrate: wd === 3 ? 162 : 142, average_speed: 1000 / pace,
    });
  }
  return { items, syncedAt: Date.now(), demo: true };
}
