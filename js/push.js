// Notifications fiables via ntfy (appli Android gratuite) : l'appli programme à l'avance, sur le serveur ntfy.sh,
// les rappels des 3 prochains jours. Ils arrivent à l'heure même appli fermée.
// Chaque rappel a un identifiant fixe (jour + moment) : le reprogrammer le remplace, et on peut l'annuler
// (rappel du soir supprimé quand la journée est faite). Les textes restent neutres : rien sur la santé.
// Requêtes « simples » (pas d'en-tête Content-Type, annulation par GET) : le navigateur n'a pas besoin
// de l'autorisation préalable du serveur (pré-requête CORS), une cause fréquente de « Failed to fetch ».

export const NTFY = 'https://ntfy.sh/';
const MAX_AHEAD = 3 * 864e5 - 15 * 60e3; // limite de ntfy.sh : 3 jours (marge de 15 min)
const MIN_AHEAD = 60e3;

/** Nom de sujet secret, difficile à deviner (le sujet sert de mot de passe sur ntfy.sh). */
export function newTopic(rand = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  return 'coach-' + Array.from(rand(22), (b) => abc[b % abc.length]).join('');
}

export const MSG = {
  m: { title: 'Coach Running', message: 'Ton programme du jour t\'attend.', tags: ['alarm_clock'], priority: 3 },
  s: { title: 'Pas encore fait ?', message: 'Ta journée n\'est pas cochée. Même la version courte compte : 8 minutes et c\'est fait.', tags: ['hourglass'], priority: 4 },
  absent: { title: 'Coach Running', message: 'Tu n\'as pas ouvert l\'appli depuis 3 jours : ouvre-la pour relancer tes rappels.', tags: ['wave'], priority: 3 },
};

const at = (day, hhmm) => { const [h, m] = String(hhmm || '07:30').split(':').map(Number); const d = new Date(day + 'T00:00'); d.setHours(h || 0, m || 0, 0, 0); return d.getTime(); };

/**
 * Rappels voulus. days : [{ ymd, planned, complete }] à partir d'aujourd'hui.
 * Matin : chaque jour où quelque chose est prévu. Soir : seulement si la journée n'est pas faite.
 * Plus un rappel « tu n'as pas ouvert l'appli » repoussé à chaque ouverture.
 */
export function desiredSchedule(days, now, morning, evening) {
  const t = now.getTime();
  const out = [];
  const keep = (x) => x.at - t >= MIN_AHEAD && x.at - t <= MAX_AHEAD;
  for (const d of days) {
    if (!d.planned) continue;
    const key = d.ymd.replace(/-/g, '');
    const m = { seq: `m-${key}`, at: at(d.ymd, morning), kind: 'm' };
    const s = { seq: `s-${key}`, at: at(d.ymd, evening), kind: 's' };
    if (keep(m)) out.push(m);
    if (!d.complete && s.at > m.at && keep(s)) out.push(s);
  }
  out.push({ seq: 'absent', at: t + MAX_AHEAD - 60e3, kind: 'absent' });
  return out;
}

/**
 * Met le serveur en accord avec les rappels voulus. stored : { seq: { at } } déjà programmés.
 * Ne republie que ce qui change. Renvoie { stored, sent, deleted, error }.
 */
export async function syncSchedule(topic, want, stored, now, click, fetchFn = fetch) {
  const t = now.getTime();
  const next = { ...stored };
  let sent = 0, deleted = 0, error = null;
  for (const [seq, s] of Object.entries(next)) if (s.at <= t) delete next[seq]; // déjà délivrés
  const wantBy = Object.fromEntries(want.map((w) => [w.seq, w]));
  for (const w of want) {
    const cur = next[w.seq];
    // Le rappel « absent » n'est repoussé que s'il a pris plus de 6 h de retard sur la dernière ouverture.
    if (cur && (w.kind === 'absent' ? w.at - cur.at < 6 * 3600e3 : cur.at === w.at)) continue;
    try {
      const r = await fetchFn(NTFY, { method: 'POST',
        body: JSON.stringify({ topic, ...MSG[w.kind], click, delay: String(Math.round(w.at / 1000)), sequence_id: w.seq }) });
      if (!r.ok) throw new Error(`ntfy ${r.status}`);
      next[w.seq] = { at: w.at };
      sent++;
    } catch (e) { error = e.message; }
  }
  for (const seq of Object.keys(next)) {
    if (wantBy[seq]) continue;
    try {
      const r = await fetchFn(`${NTFY}${encodeURIComponent(topic)}/${encodeURIComponent(seq)}/delete`, { method: 'GET', cache: 'no-store' });
      if (!r.ok && r.status !== 404) throw new Error(`ntfy ${r.status}`);
      delete next[seq];
      deleted++;
    } catch (e) { error = e.message; }
  }
  return { stored: next, sent, deleted, error };
}

/** Notification immédiate, pour vérifier que le téléphone la reçoit. */
export async function sendTest(topic, click, fetchFn = fetch) {
  const r = await fetchFn(NTFY, { method: 'POST',
    body: JSON.stringify({ topic, title: 'Coach Running', message: 'Ça marche ! Tes rappels arriveront ici.', tags: ['white_check_mark'], click }) });
  if (!r.ok) throw new Error(`ntfy ${r.status}`);
}
