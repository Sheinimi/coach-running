import * as src from './intervals.js';
import { analyze, buildPlan, GOALS, DAY_NAMES, ymd, isRun, sportLabel, WEEK_MODES, PROGRESSION, startOfWeek, pauseOn, REHAB_LEVELS, REHAB_MINUTES, REHAB_RUNS_PER_STEP } from './plan.js';
import { openGuide } from './guide.js';
import { LADDERS, ladderStep } from './upper.js';
import { COUNTED, EXCUSES, UPPER, shortDose, painExcuse, ledger, newDebts } from './discipline.js';
import { newTopic, desiredSchedule, syncSchedule, sendTest } from './push.js';
import { STEPS, renderWizard, otherRow } from './wizard.js';
import { sessionFeedback, FEELINGS } from './feedback.js';
import { sessionDetail } from './details.js';
import { EXERCISES, ROUTINES, routineEx, SCIATIQUE_AVOID, variant, LEVELS } from './exercises.js';
import { fmtPace, fmtTime, predictTime } from './vdot.js';
import { planToIcs, downloadIcs } from './ics.js';

// ---------- État ----------
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

const DEFAULT_PROFILE = {
  goal: '10k', raceDate: '', days: [1, 3, 6], longDay: 6,
  itb: true, sciatique: true, vdotOverride: '', records: {}, otherSports: [],
  priority: 'equilibre', maxQuality: 'auto', weekModes: {}, onboarded: false,
  reminderTime: '07:30', notifications: false,
};
let profile = { ...DEFAULT_PROFILE, ...load('profile', {}) };
// Date de départ du plan : la progression se compte à partir d'elle (posée au 1er lancement de cette version).
if (!profile.planStart) { profile.planStart = ymd(startOfWeek(new Date())); save('profile', profile); }
// Demande au navigateur de ne pas effacer les données de l'appli quand l'espace manque.
if (navigator.storage?.persist) navigator.storage.persisted().then((p) => p || navigator.storage.persist()).catch(() => {});
let checkins = load('checkins', {});
let done = load('done', {});
let feelings = load('feelings', {});
let exLevels = load('exLevels', {}); // niveau choisi par exercice : -1 facile, 0 normal, 1 plus dur
let planSnap = load('planSnap', {}); // séance prévue, figée le jour même, pour juger après coup
let moves = load('moves', {}); // séance déplacée : { [jour d'origine]: { to } }
let skips = load('skips', {}); // séance sautée ou remplacée : { [jour]: { mode, reason } }
let vdotHist = load('vdotHist', {}); // forme (VDOT) relevée chaque semaine
let daySnap = load('daySnap', {}); // ce qui était prévu chaque jour (course, renfos), pour le compteur des séances séchées
let debts = load('debts', {}); // haut du corps séché à rattraper : { [jour séché]: { rid, to } }
// Le compteur ne juge que les jours à partir de cette version (pas de rétroactif).
if (!profile.disciplineSince) { profile.disciplineSince = ymd(new Date()); save('profile', profile); }
let selDay = null; // jour affiché dans « Aujourd'hui » (bande de la semaine)
let sheet = null; // panneau « déplacer / sauter » ouvert : { date, reason }
let syncing = false;
let statWeek = null; // barre sélectionnée dans les stats
let tab = location.hash.slice(1) || 'today';
let plan, metrics, acts;
let wiz = null; // { step, draft } pendant le questionnaire
const $ = (s) => document.querySelector(s);
const h = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function toast(msg, isError = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show' + (isError ? ' error' : '');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.className = 'toast'), 4000);
}

function recompute() {
  acts = src.getCachedActivities();
  metrics = analyze(acts.items);
  plan = buildPlan({ ...profile, _feelings: feelings }, metrics, checkins);
  applyOverrides();
  applyDebts();
  snapDays();
  // Fige la séance prévue des jours écoulés de la semaine (tant qu'aucune course n'a été faite ce jour-là).
  const today = ymd(new Date());
  let changed = false;
  for (const d of plan.weeks[0].days) {
    if (d.ymd > today) break;
    if (runsOn(d.ymd).length && planSnap[d.ymd]) continue;
    if (d.ymd < today && planSnap[d.ymd]) continue;
    const { type, title, km, pace, work } = d.session;
    const snap = { type, title, km, pace, work };
    if (JSON.stringify(planSnap[d.ymd]) !== JSON.stringify(snap)) { planSnap[d.ymd] = snap; changed = true; }
  }
  if (changed) {
    const limit = ymd(new Date(Date.now() - 60 * 864e5));
    for (const k of Object.keys(planSnap)) if (k < limit) delete planSnap[k];
    save('planSnap', planSnap);
  }
  // Courbe de forme : une valeur par semaine, seulement avec de vraies données.
  if (acts.items.length && !acts.demo) {
    const wk = ymd(startOfWeek(new Date()));
    const v = Math.round(plan.vdot * 10) / 10;
    if (vdotHist[wk] !== v) {
      vdotHist[wk] = v;
      const keys = Object.keys(vdotHist).sort();
      keys.slice(0, Math.max(0, keys.length - 52)).forEach((k) => delete vdotHist[k]);
      save('vdotHist', vdotHist);
    }
  }
}

// ---------- Pas de zéro : relevé des jours, dettes, compteur ----------
const ranKm = () => { const o = {}; for (const r of metrics.runs || []) { const k = ymd(r.date); o[k] = (o[k] || 0) + r.distance / 1000; } return o; };
const discCtx = () => ({ done, ranKm: ranKm(), checkins, skips });

/** Relève ce qui est prévu chaque jour (course, renfos comptés) ; figé une fois le jour passé, même sans ouvrir l'appli ce jour-là. */
function snapDays() {
  const today = ymd(new Date());
  let changed = false;
  for (const d of allDays()) {
    if (d.ymd < today && daySnap[d.ymd]) continue;
    const r = {};
    for (const rid of d.routines) if (COUNTED.includes(rid)) r[rid] = routineEx(rid, profile);
    const snap = { km: d.session.km || 0, r, debt: d.debt || [], paused: !!d.session.paused };
    if (JSON.stringify(daySnap[d.ymd]) !== JSON.stringify(snap)) { daySnap[d.ymd] = snap; changed = true; }
  }
  if (changed) {
    const limit = ymd(new Date(Date.now() - 70 * 864e5));
    for (const k of Object.keys(daySnap)) if (k < limit) delete daySnap[k];
    save('daySnap', daySnap);
  }
}

/** Un haut du corps séché revient une fois, le premier jour libre ; il apparaît dans la journée avec « Rattrapage ». */
function applyDebts() {
  const today = ymd(new Date());
  const days = allDays();
  const fresh = newDebts(daySnap, debts, days, discCtx(), today, profile.disciplineSince);
  if (Object.keys(fresh).length) { Object.assign(debts, fresh); toast('Haut du corps séché : il revient au programme, une seule fois.'); }
  const limit = ymd(new Date(Date.now() - 30 * 864e5));
  for (const k of Object.keys(debts)) if (k < limit) delete debts[k];
  save('debts', debts);
  for (const [from, x] of Object.entries(debts)) {
    const d = days.find((y) => y.ymd === x.to);
    if (!d || d.session.paused || d.session.off) continue;
    if (!d.routines.includes(x.rid)) d.routines.push(x.rid);
    d.debt = [...(d.debt || []), x.rid];
    d.debtFrom = { ...(d.debtFrom || {}), [x.rid]: from };
  }
}

// ---------- Séances déplacées / sautées ----------
const HARD = ['quality', 'long', 'race'];
const RENFO = ['itb', 'core', 'sciatique_renfo', 'haut_a', 'haut_b'];
const SESSION_R = ['activation', 'post_run'];
const REASONS = { temps: 'Pas le temps', fatigue: 'Fatigué', douleur: 'Douleur', malade: 'Malade' };
const dayLabel = (d) => `${DAY_NAMES[(d.date.getDay() + 6) % 7].toLowerCase()} ${d.date.getDate()}`;

function swapDays(a, b) {
  const sa = a.session, sb = b.session;
  const ra = a.routines.filter((r) => SESSION_R.includes(r)), rb = b.routines.filter((r) => SESSION_R.includes(r));
  a.session = { ...sb, movedFrom: sb.type !== 'rest' ? dayLabel(b) : undefined };
  b.session = { ...sa, movedFrom: dayLabel(a) };
  a.routines = [...a.routines.filter((r) => !SESSION_R.includes(r)), ...rb];
  b.routines = [...b.routines.filter((r) => !SESSION_R.includes(r)), ...ra];
  // Jamais de vrai renfo le jour d'une séance exigeante : il part sur l'autre jour s'il est léger.
  for (const [x, y] of [[a, b], [b, a]]) {
    if (!HARD.includes(x.session.type)) continue;
    const renfo = x.routines.filter((r) => RENFO.includes(r));
    x.routines = x.routines.filter((r) => !renfo.includes(r));
    if (!HARD.includes(y.session.type)) renfo.forEach((r) => { if (!y.routines.includes(r)) y.routines.push(r); });
  }
}

function applyOverrides() {
  const limit = ymd(new Date(Date.now() - 21 * 864e5));
  let dirty = false;
  for (const k of Object.keys(moves)) if (k < limit) { delete moves[k]; dirty = true; }
  for (const k of Object.keys(skips)) if (k < limit) { delete skips[k]; dirty = true; }
  if (dirty) { save('moves', moves); save('skips', skips); }
  const by = Object.fromEntries(allDays().map((d) => [d.ymd, d]));
  for (const [from, mv] of Object.entries(moves)) if (by[from] && by[mv.to]) swapDays(by[from], by[mv.to]);
  const days = allDays();
  for (const [date, sk] of Object.entries(skips)) {
    const d = by[date];
    if (!d) continue;
    if (sk.mode === 'off') { dayOff(d, days, sk); continue; }
    if (d.session.type === 'rest') continue;
    const orig = d.session;
    d.routines = d.routines.filter((r) => !SESSION_R.includes(r));
    if (sk.mode === 'short') {
      // Pas de zéro : une version courte plutôt que rien.
      const min = orig.rehab ? 10 : 15;
      const km = Math.max(1.5, Math.round(((min * 60) / plan.paces.Eslow) * 2) / 2);
      d.session = { type: 'easy', recovery: true, short: true, replaced: true, title: `Version courte : ${min} min faciles`, km, pace: plan.paces.Eslow,
        desc: `À la place de « ${orig.title} » : ${min} min très faciles (${fmtPace(plan.paces.Eslow)}/km ou plus lent). Pas envie, mais pas zéro : c'est ça qui construit.` };
      d.routines.push('post_run');
    } else if (sk.mode === 'replace') {
      const km = Math.max(3, Math.round(1800 / plan.paces.E));
      d.session = { type: 'easy', replaced: true, title: 'Footing facile 30 min', km, pace: plan.paces.E,
        desc: `À la place de « ${orig.title} » : 30 min faciles (${fmtPace(plan.paces.E)}/km ou plus lent), sans rien forcer.` };
      d.routines.push('post_run');
    } else {
      d.session = { type: 'rest', skipped: true, title: 'Séance sautée', km: 0,
        desc: `« ${orig.title} » est sautée${sk.reason ? ` (${REASONS[sk.reason].toLowerCase()})` : ''}. Pas de rattrapage : le plan continue normalement.` };
    }
  }
  for (const w of plan.weeks) w.targetKm = Math.round(w.days.reduce((s, x) => s + (x.session.km || 0), 0));
}

/** Journée off : ni course, ni renfo, ni étirements. Le renfo part sur le prochain jour léger s'il y en a un. */
function dayOff(d, days, sk) {
  const orig = d.session;
  const renfo = d.routines.filter((r) => RENFO.includes(r));
  d.routines = [];
  const moved = [];
  const i = days.indexOf(d);
  const wkEnd = ymd(new Date(startOfWeek(d.date).getTime() + 7 * 864e5));
  for (const r of renfo) {
    const t = days.slice(i + 1).find((x, k) => {
      const next = days[i + 2 + k];
      return x.ymd < wkEnd && ['rest', 'easy'].includes(x.session.type) && !skips[x.ymd]
        && !x.routines.some((y) => RENFO.includes(y))
        && !(next && HARD.includes(next.session.type)) && !x.others?.some((o) => o.intensity === 'dur');
    });
    if (t) { t.routines.push(r); moved.push(`${ROUTINES[r].name.toLowerCase()} → ${dayLabel(t)}`); }
  }
  d.session = { type: 'rest', off: true, skipped: orig.type !== 'rest', title: 'Journée off', km: 0,
    desc: `Rien de prévu aujourd'hui : ni course, ni renfo, ni étirements${orig.type !== 'rest' ? ` (« ${orig.title} » n'est pas rattrapée)` : ''}${sk.reason ? `, ${REASONS[sk.reason].toLowerCase()}` : ''}.${moved.length ? ` Reporté : ${moved.join(', ')}.` : renfo.length ? ' Le renfo n\'est pas reporté : pas de jour léger libre d\'ici la fin de la semaine.' : ''}` };
}

/** Intérêt de déplacer la séance du jour `from` au jour `to`. */
function rateMove(from, to) {
  const days = allDays();
  const i = days.indexOf(to);
  const t = to.session;
  const hardS = HARD.includes(from.session.type);
  const nb = [days[i - 1], days[i + 1]].filter((x) => x && x !== from);
  const nbHard = nb.some((x) => HARD.includes(x.session.type) || x.others?.some((o) => o.intensity === 'dur'));
  const sameHard = to.others?.some((o) => o.intensity === 'dur');
  if (HARD.includes(t.type)) return { lvl: 'no', tag: 'Déconseillé', note: `Déjà « ${t.title} » ce jour-là` };
  if (runsOn(to.ymd).length) return { lvl: 'no', tag: 'Déconseillé', note: 'Tu as déjà couru ce jour-là' };
  if (hardS && sameHard) return { lvl: 'meh', tag: 'Possible', note: 'Même jour qu\'un autre sport intense' };
  if (hardS && nbHard) return { lvl: 'meh', tag: 'Possible', note: 'Collée à une autre séance exigeante' };
  if (t.type === 'rest') return { lvl: 'ok', tag: 'Idéal', note: to.others?.length ? 'Pas de course ce jour-là (autre sport facile)' : 'Pas de course ce jour-là, rien de dur autour' };
  return { lvl: 'meh', tag: 'Possible', note: `Échangée avec « ${t.title} »` };
}

function feedbackFor(date, fallback) {
  const runs = runsOn(date);
  if (!runs.length) return null;
  const main = runs.reduce((a, b) => (b.distance > a.distance ? b : a));
  const detail = src.getDetails()[main.id] || null;
  return sessionFeedback(planSnap[date] || fallback, runs, detail, plan.paces, profile, feelings[date] || null);
}

function feedbackCard(date, fallback, title = 'Retour sur ta séance') {
  const fb = feedbackFor(date, fallback);
  if (!fb) return '';
  const lvl = fb.score >= 8 ? 'good' : fb.score >= 5 ? 'mid' : 'low';
  return `<section class="card feedback">
    <div class="fb-head">
      <div class="ring ${lvl}" style="--pct:${fb.score * 10}%"><span><b>${fb.score}</b></span></div>
      <div><span class="eyebrow">${h(title)}</span><b class="fb-verdict">${h(fb.verdict)}</b></div>
    </div>
    <details class="fb-more" data-k="fbd:${date}"><summary>Voir le détail${fb.warn.length ? ` · ${fb.warn.length} point${fb.warn.length > 1 ? 's' : ''} à surveiller` : ''}</summary>
    <ul class="fb">${fb.good.map((x) => `<li class="ok">✔ ${h(x)}</li>`).join('')}${fb.warn.map((x) => `<li class="ko">⚠️ ${h(x)}</li>`).join('')}</ul>
    ${fb.advice.length ? `<div class="advice">${fb.advice.map((x) => `<p>💡 ${h(x)}</p>`).join('')}</div>` : ''}
    ${fb.raw?.length ? `<details class="raw" data-k="raw:${date}"><summary>Données des tours (${fb.raw.length})</summary>
      <table><tr><th></th><th>Durée</th><th>Dist.</th><th>Allure</th><th>D+</th><th>FC</th><th>Type</th></tr>
      ${fb.raw.map((x) => `<tr class="${fb.used.includes(x) ? 'used' : ''}"><td>${fb.used.includes(x) ? '🔥' : ''}</td><td>${Math.round(x.time)} s</td><td>${Math.round(x.dist)} m</td><td>${x.speed ? fmtPace(1000 / x.speed) : '–'}</td><td>${Math.round(x.elev || 0)}</td><td>${x.hr ? Math.round(x.hr) : '–'}</td><td>${h(x.type || '–')}</td></tr>`).join('')}
      </table><p class="small muted">🔥 = tours comptés comme efforts.</p></details>` : ''}
    </details>
    <p class="feel-q"><b>Comment tu l'as sentie ?</b>${feelings[date] ? '' : ' <span class="muted small">(ça ajuste la suite du plan)</span>'}</p>
    <div class="feel">${Object.entries(FEELINGS).map(([n, l]) => `<button class="fbtn ${feelings[date] === Number(n) ? 'on' : ''}" data-feel="${date}|${n}" aria-pressed="${feelings[date] === Number(n)}"><span class="fbars" aria-hidden="true">${[1, 2, 3, 4].map((j) => `<i class="${j <= n ? 'f' : ''}"></i>`).join('')}</span>${h(l.replace(/^\S+\s/, ''))}</button>`).join('')}</div>
  </section>`;
}

const runsOn = (date) => metrics.runs.filter((r) => ymd(r.date) === date);
const othersDoneOn = (date) => metrics.others.filter((a) => ymd(a.date) === date);
const INT_TXT = { facile: 'facile', modere: 'modéré', dur: 'intense' };
const allDays = () => plan.weeks.flatMap((w) => w.days);

// ---------- Rendu ----------
const TYPE_CLASS = { quality: 'q', long: 'l', easy: 'e', rest: 'r', race: 'race' };
const PHASE_TXT = {
  foncier: 'Foncier : construire l\'endurance et la régularité',
  développement: 'Développement : seuil et VMA',
  spécifique: 'Spécifique : travail à l\'allure de course',
  affûtage: 'Affûtage : on réduit le volume pour arriver frais',
};

function sessionCard(day, big = false) {
  const s = day.session;
  const runs = runsOn(day.ymd);
  const doneKm = runs.reduce((t, r) => t + r.distance / 1000, 0);
  return `
    <div class="session ${TYPE_CLASS[s.type]} ${big ? 'big' : ''}">
      <div class="session-head">
        <span class="badge">${h(s.title)}</span>
        ${s.km ? `<span class="km">${s.km} km</span>` : ''}
      </div>
      ${s.movedFrom ? `<div class="small moved">↔ Déplacée depuis ${h(s.movedFrom)}</div>` : ''}
      ${big ? `<p>${h(s.desc)}</p>${detailBlock(s, 'today:' + day.ymd)}` : ''}
      ${day.others?.length ? `<div class="others">${day.others.map((o) => `<span class="other ${o.intensity}">${h(o.sport)} · ${INT_TXT[o.intensity] || ''}</span>`).join('')}</div>` : ''}
      ${othersDoneOn(day.ymd).length ? `<div class="strava-done">✔ ${othersDoneOn(day.ymd).map((a) => `${h(sportLabel(a.type))} ${Math.round((a.moving_time || 0) / 60)} min`).join(', ')}</div>` : ''}
      ${runs.length ? `<div class="strava-done">${(() => { const fb = feedbackFor(day.ymd, s); return fb ? `<span class="score small ${fb.score >= 8 ? 'good' : fb.score >= 5 ? 'mid' : 'low'}">${fb.score}/10</span> ` : ''; })()}✔ Fait : ${doneKm.toFixed(1)} km · ${runs.map((r) => `${h(r.name)} (${fmtPace(r.moving_time / (r.distance / 1000))}/km)`).join(', ')}</div>` : ''}
    </div>`;
}

const hrMax = () => Number(profile.hrMax) || src.getConfig().hrMax || null;

function detailBlock(s, key = '') {
  const d = sessionDetail(s, plan.paces, hrMax(), profile);
  if (!d) return '';
  return `<details class="fiche" data-k="f:${key}"><summary>📋 Fiche détaillée · ≈ ${d.total} min</summary>
    <div class="steps-list">${d.steps.map((x) => `
      <div class="st">
        <div class="st-head"><b>${h(x.name)}</b><span>${h(x.what)}</span></div>
        ${x.pace ? `<div>🏃 ${h(x.pace)}</div>` : ''}
        ${x.hr && x.hr !== '–' ? `<div>❤️ ${h(x.hr)}</div>` : ''}
        ${x.rpe ? `<div>💬 Effort ${h(x.rpe)} · ${h(x.feel)}</div>` : ''}
        ${x.note ? `<div class="muted">${h(x.note)}</div>` : ''}
      </div>`).join('')}</div>
    ${d.terrain.length ? `<p><b>⛰️ Terrain</b><br>${d.terrain.map(h).join('<br>')}</p>` : ''}
    ${d.watch.length ? `<p><b>⌚ Montre</b><br>${d.watch.map(h).join('<br>')}</p>` : ''}
    ${!hrMax() ? '<p class="small muted">Indique ta FC max dans le questionnaire pour avoir les zones en bpm.</p>' : ''}
  </details>`;
}

const exLevel = (e) => (e in exLevels ? exLevels[e] : profile.strengthLevel === 'intermediaire' ? 0 : -1);
const exVar = (e) => variant(e, exLevel(e));

/** Contenu détaillé d'un exercice : étapes, sensations, erreurs, vidéo, réglage du niveau. */
function exoBody(e) {
  const x = exVar(e);
  const lvl = x.level;
  const canEasier = lvl > -1 && (lvl === 1 || x.easy);
  const canHarder = lvl < 1 && (lvl === -1 || x.hard);
  return `
    ${x.easy || x.hard ? `<p class="lvl">${LEVELS[lvl]}${lvl === -1 ? ' : on construit la base, c\'est très bien comme ça.' : ''}</p>` : ''}
    ${x.baseHow && lvl !== 0 ? `<p class="small"><b>Le mouvement de base${x.baseName && x.baseName !== x.name ? ` (${h(x.baseName)})` : ''} :</b> ${h(x.baseHow)}</p><p><b>Dans ta version ${lvl < 0 ? 'facile' : 'plus dure'} :</b> ${h(x.how)}</p>` : `<p>${h(x.how)}</p>`}
    ${x.steps && lvl >= 0 ? `<ol class="small">${x.steps.map((st) => `<li>${h(st)}</li>`).join('')}</ol>` : ''}
    ${x.feel ? `<p class="small">🎯 <b>Tu dois sentir :</b> ${h(x.feel)}</p>` : ''}
    ${x.notFeel ? `<p class="small">🚫 <b>Si tu sens plutôt :</b> ${h(x.notFeel)}</p>` : ''}
    ${x.mistakes?.length ? `<p class="small"><b>Erreurs fréquentes :</b></p><ul class="small">${x.mistakes.map((m) => `<li>${h(m)}</li>`).join('')}</ul>` : ''}
    ${x.tip ? `<p class="tip">💡 ${h(x.tip)}</p>` : ''}
    ${x.video ? `<p class="small"><a href="https://www.youtube.com/results?search_query=${encodeURIComponent(x.video)}" target="_blank" rel="noopener noreferrer">🎥 Voir des vidéos de démonstration</a> <span class="muted">(recherche YouTube)</span></p>` : ''}
    ${canEasier || canHarder ? `<div class="row">
      ${canEasier ? `<button class="ghost small" data-lvl="${e}|-1">😣 Trop dur / mal placé</button>` : ''}
      ${canHarder ? `<button class="ghost small" data-lvl="${e}|1">😴 Trop facile</button>` : ''}
    </div>` : ''}`;
}

// ---------- Haut du corps : progression par étapes ----------
const ladderState = (k) => profile.upper?.steps?.[k] || { i: 0, hits: 0, last: null };
/** Où tu en es sur un mouvement : étape, prochaine étape, séances réussies. */
function ladderInfo(k) {
  const L = LADDERS[k], i = ladderStep(profile, k), st = ladderState(k);
  return { L, i, n: L.steps.length, hits: i === ladderState(k).i ? st.hits || 0 : 0, next: L.steps[i + 1] || null, doneToday: st.last === ymd(new Date()) };
}
function ladderRow(e) {
  const x = EXERCISES[e];
  if (!x?.ladder) return '';
  const q = ladderInfo(x.ladder);
  return `<div class="ladder small">
    <span class="muted">${h(q.L.name)} · étape ${q.i + 1}/${q.n}${q.next ? ` · ${q.hits}/2 séance${q.hits > 1 ? 's' : ''} réussie${q.hits > 1 ? 's' : ''} avant l'étape suivante : ${h(q.next.name)}` : ' · dernière étape'}</span>
    <div class="row">
      <button class="chipbtn ${q.doneToday ? 'on' : ''}" data-ladder="${x.ladder}|ok" aria-pressed="${q.doneToday}">✅ Réussi (toutes les reps)</button>
      ${q.next ? `<button class="chipbtn" data-ladder="${x.ladder}|easy">😴 Trop facile</button>` : ''}
      <button class="chipbtn" data-ladder="${x.ladder}|hard">😣 Trop dur</button>
    </div></div>`;
}

function ladderAction(arg) {
  const [k, a] = arg.split('|');
  if (!LADDERS[k]) return;
  const today = ymd(new Date());
  const U = (profile.upper ||= { on: false, steps: {} });
  U.steps ||= {};
  const st = (U.steps[k] ||= { i: 0, hits: 0, last: null });
  st.i = ladderStep(profile, k);
  const L = LADDERS[k], max = L.steps.length - 1;
  if (a === 'ok') {
    if (st.last === today) return toast('Déjà noté aujourd\'hui : une séance réussie compte une fois.');
    st.last = today;
    st.hits = (st.hits || 0) + 1;
    if (st.hits >= 2 && st.i < max) { st.i++; st.hits = 0; toast(`Bravo ! Étape suivante : ${L.steps[st.i].name}. Recommence à 8 répétitions.`); }
    else toast(st.i >= max ? 'Bien joué : continue d\'ajouter des répétitions ou un peu de charge.' : 'Noté ! Encore 1 séance réussie et tu passes à l\'étape suivante.');
  } else if (a === 'easy' && st.i < max) {
    st.i++; st.hits = 0; st.last = null;
    toast(`Étape suivante : ${L.steps[st.i].name}.`);
  } else if (a === 'hard') {
    st.hits = 0; st.last = null;
    if (st.i > 0) { st.i--; toast(`Retour à : ${L.steps[st.i].name}. C'est comme ça qu'on progresse.`); }
    else toast('Fais 2 séries de 5 seulement, et ajoute 1 répétition par séance : la force vient vite au début.');
  } else return;
  save('profile', profile);
  render();
}

function routineBlock(day, rid) {
  const r = ROUTINES[rid];
  const exs = routineEx(rid, profile);
  const state = done[day.ymd]?.[rid] || {};
  const n = exs.filter((e) => state[e]).length;
  const complete = n === exs.length;
  return `
    <details class="routine ${complete ? 'complete' : ''}" data-k="r:${day.ymd}:${rid}">
      <summary>
        <span>${r.icon} ${h(r.name)} <small>${r.duration}</small></span>
        <span class="progress">${n}/${exs.length}</span>
      </summary>
      ${day.debt?.includes(rid) ? `<p class="small debt">↩ Rattrapage : séchée le ${h(fmtDay(day.debtFrom[rid]))}. Si tu la sèches encore, elle ne reviendra pas, mais elle comptera.</p>` : ''}
      <p class="when">🕒 ${h(r.when)}</p>
      <div class="row"><button class="small guide-btn" data-guide="${day.ymd}|${rid}">▶ Mode guidé (minuteur)</button>
      ${COUNTED.includes(rid) && !complete ? `<button class="ghost small" data-guide="${day.ymd}|${rid}|short">⏱ Version courte (≈ 8 min)</button>` : ''}</div>
      ${state._short && complete ? '<p class="small muted">✔ Faite en version courte.</p>' : ''}
      <ul class="exlist">
        ${exs.map((e) => {
          const x = exVar(e);
          return `<li>
            <label class="check">
              <input type="checkbox" data-day="${day.ymd}" data-routine="${rid}" data-ex="${e}" ${state[e] ? 'checked' : ''}>
              <span><b>${h(x.name)}</b> <em>${h(x.dose)}</em></span>
            </label>
            <details class="howto" data-k="h:${day.ymd}:${rid}:${e}"><summary>Comment faire</summary>${exoBody(e)}</details>
            ${ROUTINES[rid].ladders && day.ymd === ymd(new Date()) ? ladderRow(e) : ''}
          </li>`;
        }).join('')}
      </ul>
      <button class="ghost small" data-all="${day.ymd}|${rid}">${complete ? 'Tout décocher' : 'Tout cocher'}</button>
    </details>`;
}

function statusBanner() {
  const st = plan.status;
  if (!st.reasons.length && !plan.warnings.length) return '';
  const cls = st.level === 'protection' ? 'danger' : st.level === 'prudence' ? 'warn' : 'info';
  return `<div class="banner ${cls}">
    ${st.level !== 'ok' ? `<b>${st.level === 'protection' ? '🛑 Mode protection' : '⚠️ Mode prudence'}</b>` : ''}
    <ul>${[...st.reasons, ...plan.warnings].map((r) => `<li>${h(r)}</li>`).join('')}</ul>
    ${st.maxPain >= 5 || st.irr ? '<p class="small">Si la douleur irradie sous le genou, s\'accompagne d\'engourdissement, de perte de force ou ne diminue pas en quelques jours, consulte un médecin ou un kiné.</p>' : ''}
  </div>`;
}

const PAIN = [[0, 'Aucune'], [2, 'Légère'], [4, 'Gênante'], [6, 'Forte'], [8, 'Très forte']];
const IRR = [[0, 'Non'], [1, 'Fesse ou cuisse'], [2, 'Sous le genou']];
const FATIGUE = [[1, 'En forme'], [2, 'Normal'], [3, 'Fatigué'], [4, 'Très fatigué'], [5, 'Épuisé']];

function checkinCard(date) {
  const c = checkins[date] || {};
  const scale = (key, label, opts) => {
    const v = c[key];
    const sel = v == null ? null : opts.filter(([n]) => n <= v).pop()?.[0];
    return `<div class="ck"><span class="ck-l">${label}</span>
      <div class="seg wrap" role="group" aria-label="${label}">${opts.map(([n, l]) => `<button class="${sel === n ? 'on' : ''}" aria-pressed="${sel === n}" data-ck="${key}|${n}">${l}</button>`).join('')}</div></div>`;
  };
  return `<section class="card" id="checkin">
    <h3>Comment tu te sens aujourd'hui ?</h3>
    ${profile.itb ? scale('itb', 'Genou externe (essuie-glace)', PAIN) : ''}
    ${profile.sciatique ? scale('sciatique', 'Sciatique', PAIN) : ''}
    ${profile.sciatique ? scale('irr', 'Ça descend dans la jambe ?', IRR) : ''}
    ${scale('fatigue', 'Fatigue', FATIGUE)}
    <p class="small muted">${plan.rehab
      ? 'La reprise sciatique avance avec ces réponses : « Aucune » ou « Légère » le lendemain d\'un footing → il compte pour le palier suivant ; « Gênante » → un palier en dessous ; « Forte » ou une gêne qui descend sous le genou → retour au niveau 1 pour quelques jours.'
      : 'Le plan s\'adapte : douleur « Gênante » → moins d\'intensité ; « Forte » ou gêne sous le genou → mode protection ; « Très fatigué » → semaine allégée.'}</p>
  </section>`;
}

const STEP_OF = { activation: 0, post_run: 2, itb: 3, core: 3, sciatique_renfo: 3, haut_a: 3, haut_b: 3, sciatique: 4, sciatique_doux: 4 };
const STEP_TXT = ['Avant la séance', 'Séance', 'Juste après', 'Dans la journée', 'Quand tu veux'];
const routineDone = (d, r) => routineEx(r, profile).every((x) => done[d]?.[r]?.[x]);

/** La journée dans l'ordre : activation, séance, étirements, renfo, routine dos. */
function timeline(day, today) {
  const items = [{ k: 1 }, ...day.routines.map((r) => ({ k: STEP_OF[r] ?? 3, r }))].sort((a, b) => a.k - b.k);
  const s = day.session;
  const ran = runsOn(day.ymd).length > 0;
  const touched = moves[day.ymd] || skips[day.ymd] || Object.values(moves).some((m) => m.to === day.ymd);
  const canMove = day.ymd >= today && !ran && (s.type !== 'rest' || touched || day.routines.length > 0);
  return `<div class="tl">${items.map((it) => it.k === 1 ? `
    <div class="tl-step ${ran ? 'done' : ''}">
      <div class="tl-lbl"><span>${STEP_TXT[1]}${s.km ? ` · ${s.km} km` : ''}</span>${canMove ? `<button class="icon" data-more="${day.ymd}" aria-label="Déplacer, sauter la séance ou poser une journée off">⋯</button>` : ''}</div>
      ${sessionCard(day, s.type !== 'rest' || s.off || s.skipped || s.rehab)}
      ${s.pace && s.type !== 'rest' ? `<p class="small muted">Allure cible : <b>${fmtPace(s.pace)}/km</b></p>` : ''}
    </div>` : `
    <div class="tl-step ${routineDone(day.ymd, it.r) ? 'done' : ''}">
      <div class="tl-lbl"><span>${STEP_TXT[it.k]} · ${ROUTINES[it.r].duration}</span></div>
      ${routineBlock(day, it.r)}
    </div>`).join('')}</div>`;
}

function weekStrip(sel, today) {
  return `<div class="strip" role="group" aria-label="Semaine en cours">${plan.weeks[0].days.map((d) => {
    const name = DAY_NAMES[(d.date.getDay() + 6) % 7];
    const ran = runsOn(d.ymd).length > 0;
    return `<button class="sday ${d.ymd === sel ? 'sel' : ''} ${d.ymd === today ? 'today' : ''}" data-sel="${d.ymd}" aria-pressed="${d.ymd === sel}" aria-label="${name} ${d.date.getDate()} : ${h(d.session.title)}${ran ? ', fait' : ''}">
      <span>${name.slice(0, 1)}</span><b>${d.date.getDate()}</b><i class="dot ${TYPE_CLASS[d.session.type]} ${ran ? 'ran' : ''}"></i></button>`;
  }).join('')}</div>`;
}

const addD = (d, n) => ymd(new Date(new Date(d + 'T12:00').getTime() + n * 864e5));
const fmtDay = (d, long = true) => new Date(d + 'T12:00').toLocaleDateString('fr-FR', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long' });
/** Pause en cours ou à venir. */
const currentPause = (today) => (profile.pauses || []).find((p) => !p.kind && (!p.to || p.to >= today)) || null;
/** Reprise sciatique en cours (elle commence toujours le jour où on la lance). */
const currentRehab = (today) => (profile.pauses || []).find((p) => p.kind === 'rehab' && p.from <= today && (!p.to || p.to >= today)) || null;

const LVL_TXT = { 1: 'niveau 1 · Apaiser', 2: 'niveau 2 · Renforcer et recourir' };
function rehabBanner(today, compact = false) {
  const r = plan.rehab;
  if (!r) return '';
  const auto = r.level !== r.nominal;
  const lines = [];
  if (auto) lines.push('Gêne forte ou qui descend sous le genou ces 3 derniers jours : retour automatique au niveau 1, sans course. Le niveau 2 reprendra à 20 min quand ce sera passé 3 jours de suite.');
  else if (r.orange) lines.push('Gêne « Gênante » ces derniers jours : on reste un cran en dessous, le temps que ça se calme.');
  if (r.level === 1) lines.push('Pas de course. Chaque jour : 20-30 min de marche et la routine « Dos apaisé ». Note ta gêne chaque jour : dès qu\'elle reste « Légère » ou « Aucune » quelques jours, tu pourras passer au niveau 2.');
  else {
    const max = r.k >= REHAB_MINUTES.length - 1;
    lines.push(`Footings de ${r.minutes} min très lents en ce moment. ${max ? 'C\'est le palier le plus long de la reprise.' : `Palier suivant (${REHAB_MINUTES[r.k + 1]} min) après ${REHAB_RUNS_PER_STEP} footings bien tolérés : ${r.pending}/${REHAB_RUNS_PER_STEP} pour l'instant.`} Bien toléré = au moins 15 min courues, puis ta gêne notée « Aucune » ou « Légère » le lendemain. Sans relevé, le footing ne compte pas.`);
    lines.push('Routine dos chaque jour, renfo de reprise 3 fois par semaine.');
  }
  const btns = [];
  const last = r.entry.to === today;
  if (last) lines.unshift('Dernier jour de reprise aujourd\'hui : le plan normal reprend demain, en douceur.');
  if (r.suggestUp && !last) btns.push('<button class="small" data-rehab="lvl2">Passer au niveau 2</button>');
  if (r.suggestNormal && !last) btns.push('<button class="small" data-rehab="end">Reprendre le plan normal demain</button>');
  return `<div class="banner ${r.consult ? 'warn' : 'info'} rehab-banner">
    <b>🩹 Reprise sciatique · ${LVL_TXT[r.level]}</b>
    ${r.needCheckin ? '<p class="small"><b>👉 Tu as couru hier : note ta gêne ci-dessous pour que ce footing compte.</b></p>' : ''}
    ${compact ? '' : lines.map((x) => `<p class="small">${h(x)}</p>`).join('')}
    ${!compact && r.suggestUp ? '<p class="small"><b>✔ Ta gêne reste légère depuis plusieurs jours : tu peux passer au niveau 2 (footings courts).</b></p>' : ''}
    ${!compact && r.suggestNormal ? '<p class="small"><b>✔ Footings de 35 min et plus, sans gêne depuis une semaine : tu peux reprendre le plan normal (70 % de ton volume d\'avant, puis 85 %).</b></p>' : ''}
    ${!compact && r.level === 2 ? '<p class="small muted">Règle de la gêne pendant la course : « Légère » acceptée, « Gênante » ou qui descend dans la jambe → marche et rentre. Le lendemain matin, pas pire qu\'avant.</p>' : ''}
    ${r.consult ? `<p class="small"><b>${r.irr2 ? 'Gêne qui descend sous le genou' : 'Gêne forte'} :</b> si ça ne se calme pas en quelques jours, fais le point avec ton médecin ou ton kiné.</p>` : ''}
    ${compact ? '' : '<p class="small muted">Consulte sans attendre en cas de perte de force dans la jambe, d\'engourdissement entre les jambes ou de troubles urinaires.</p>'}
    ${btns.length && !compact ? `<div class="row">${btns.join('')}</div>` : ''}
  </div>`;
}

function rehabCard() {
  const today = ymd(new Date());
  const r = currentRehab(today);
  if (r) {
    const st = plan.rehab;
    const lvl = st?.nominal ?? 1;
    return `<section class="card" id="rehabCard"><h3>🩹 Reprise sciatique</h3>
      <p>En cours depuis le ${fmtDay(r.from, false)}, ${LVL_TXT[lvl]}${st && st.level !== lvl ? ' (niveau 1 automatique en ce moment : gêne récente)' : ''}.</p>
      ${r.to === today ? '<p class="small"><b>Dernier jour aujourd\'hui : plan normal dès demain.</b></p><div class="row"><button class="ghost small" data-rehab="continue">Finalement, continuer la reprise</button></div>' : `<div class="row">
        ${lvl === 1 ? '<button class="small" data-rehab="lvl2">Passer au niveau 2</button>' : '<button class="ghost small" data-rehab="lvl1">Revenir au niveau 1</button>'}
        <button class="${st?.suggestNormal ? 'small' : 'ghost small'}" data-rehab="end">Reprendre le plan normal demain</button>
        ${r.from === today ? '<button class="ghost small" data-rehab="cancel">Annuler</button>' : ''}
      </div>`}
      <p class="small muted">Le plan normal reprend ensuite progressivement : après une semaine d'arrêt ou plus, 70 % de ton volume d'avant la 1re semaine (que de l'endurance), puis 85 %.</p>
    </section>`;
  }
  const pz = currentPause(today);
  return `<section class="card" id="rehabCard"><h3>🩹 Reprise sciatique</h3>
    <p class="small">Met le renfo dos / sciatique au premier plan et reprend la course au rythme de ta gêne, que tu notes chaque jour dans « Aujourd'hui ».</p>
    <div class="choices">
      <label class="choice"><input type="radio" name="rehabLvl" value="1" ${pz ? 'checked' : ''}><span><b>Niveau 1 · Apaiser</b><br><small>La gêne est encore là (assis, au réveil, en marchant). Pas de course : marche 20-30 min et routine « Dos apaisé » (10 min) chaque jour.</small></span></label>
      <label class="choice"><input type="radio" name="rehabLvl" value="2" ${pz ? '' : 'checked'}><span><b>Niveau 2 · Renforcer et recourir</b><br><small>Gêne légère ou absente au quotidien. Footings très lents de 20 min, +5 min tous les 2 footings bien tolérés jusqu'à 40 min, routine dos chaque jour et renfo de reprise 3 fois par semaine.</small></span></label>
    </div>
    ${pz ? '<p class="small muted">Ta pause en cours s\'arrête et la reprise sciatique prend le relais dès aujourd\'hui.</p>' : ''}
    <p class="small muted">Le niveau s'ajuste tout seul : gêne forte ou qui descend sous le genou → niveau 1 automatique ; gêne « Gênante » → le palier de course attend.</p>
    <button data-rehab="start">Commencer la reprise sciatique</button>
  </section>`;
}


function pauseBanner(today) {
  const p = currentPause(today);
  if (!p) return '';
  if (p.from > today) return `<div class="banner info"><b>⏸ Pause prévue à partir du ${fmtDay(p.from)}</b><div class="row"><button class="ghost small" data-pause="cancel">Annuler la pause</button></div></div>`;
  const left = p.to ? Math.round((new Date(p.to + 'T12:00') - new Date(today + 'T12:00')) / 864e5) + 1 : null;
  return `<div class="banner info pause-banner">
    <b>⏸ Pause ${p.to ? `jusqu'au ${fmtDay(p.to)}` : 'en cours, sans date de fin'}</b>
    <p class="small">${left ? `Encore ${left} jour${left > 1 ? 's' : ''}. ` : ''}Pas de course ni de renfo${p.keepBack ? ', seulement ta routine dos douce si elle te fait du bien' : ''}. Marcher ou bouger tranquillement reste une bonne idée, toujours sans douleur.</p>
    <p class="small muted">Ensuite, reprise progressive : ${p.to && Math.round((new Date(p.to + 'T12:00') - new Date(p.from + 'T12:00')) / 864e5) + 1 >= 8 ? '70 % de ton volume la 1re semaine (que de l\'endurance), 85 % la 2e,' : '85 % de ton volume la 1re semaine,'} puis le plan normal.</p>
    <div class="row"><button class="small" data-pause="resume">Je vais mieux, je reprends demain</button>${p.to ? '<button class="ghost small" data-pause="extend">Prolonger d\'une semaine</button>' : ''}</div>
  </div>`;
}

/** Compteur du mois : séances séchées et semaines complètes d'affilée. */
function disciplineLine(today) {
  const { monthMissed, streak } = ledger(daySnap, discCtx(), today, profile.disciplineSince);
  const month = new Date(today + 'T12:00').toLocaleDateString('fr-FR', { month: 'long' });
  return `<p class="small disc ${monthMissed ? 'bad' : ''}">${monthMissed
    ? `📉 <b>${monthMissed} séance${monthMissed > 1 ? 's' : ''} séchée${monthMissed > 1 ? 's' : ''}</b> en ${month}`
    : `💪 Aucune séance séchée en ${month}`}${streak ? ` · 🔥 ${streak} semaine${streak > 1 ? 's' : ''} complète${streak > 1 ? 's' : ''} d'affilée` : ''}</p>`;
}

function renderToday() {
  const today = ymd(new Date());
  const days = allDays();
  const sel = selDay && days.some((d) => d.ymd === selDay) ? selDay : today;
  const idx = days.findIndex((d) => d.ymd === sel);
  const day = days[idx];
  const week = plan.weeks.find((w) => w.days.includes(day));
  const isToday = sel === today;
  const tomorrow = isToday ? days[idx + 1] : null;
  const fb = sel > today ? '' : runsOn(sel).length ? feedbackCard(sel, day.session, isToday ? 'Retour sur ta séance' : 'Retour sur la séance') : '';
  const order = [...day.routines].sort((a, b) => (STEP_OF[a] ?? 3) - (STEP_OF[b] ?? 3));
  const nextR = sel >= today ? order.find((r) => !routineDone(day.ymd, r)) : null;
  return `
    ${!profile.onboarded ? '<div class="banner info"><b>Personnalise ton plan</b><p class="small">Réponds à quelques questions (volume habituel, vrais records, autres sports…) pour un plan à ta mesure.</p><button id="openWizard">Répondre au questionnaire</button></div>' : ''}
    ${pauseBanner(today)}
    ${plan.rehab ? rehabBanner(today) : statusBanner()}
    ${backupBanner()}
    ${weekStrip(sel, today)}
    ${fb}
    ${isToday && plan.rehab ? checkinCard(today) : ''}
    <section class="card">
      <div class="row between"><h2>${isToday ? 'Aujourd\'hui' : DAY_NAMES[(day.date.getDay() + 6) % 7]} <small class="muted">${day.date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</small></h2>
      <span class="pill">${day.rehab ? `Reprise · niv. ${day.rehab.level}` : `${h(week.phase)}${week.deload ? ' · allègement' : ''}`}</span></div>
      ${!isToday ? `<button class="ghost small" data-sel="${today}">← Revenir à aujourd'hui</button>` : ''}
      ${timeline(day, today)}
      ${nextR ? `<button class="cta" data-guide="${day.ymd}|${nextR}">▶ Démarrer : ${h(ROUTINES[nextR].name)}</button>` : ''}
      ${isToday ? disciplineLine(today) : ''}
    </section>
    ${isToday && !plan.rehab ? checkinCard(today) : ''}
    ${week.rehab ? '' : `<section class="card">${weekModeSelect(week)}</section>`}
    ${tomorrow ? `<section class="card"><h3>Demain</h3>${sessionCard(tomorrow)}<p class="small muted">${tomorrow.routines.map((r) => ROUTINES[r].icon + ' ' + ROUTINES[r].name).join(' · ')}</p></section>` : ''}
  `;
}

function renderWeek() {
  const today = ymd(new Date());
  return `${plan.rehab ? rehabBanner(today, true) : statusBanner()}` + plan.weeks.map((w, i) => {
    const doneKm = w.days.reduce((s, d) => s + runsOn(d.ymd).reduce((t, r) => t + r.distance / 1000, 0), 0);
    return `
    <details class="card week" data-k="wk:${ymd(w.start)}" ${i < 2 ? 'open' : ''}>
      <summary>
        <div><b>Semaine du ${w.start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</b>
        <div class="small muted">${w.rehab ? `🩹 Reprise sciatique · ${LVL_TXT[w.rehab.level]}${w.rehab.days < 7 ? ` (${w.rehab.days} j)` : ''}` : `${h(PHASE_TXT[w.phase])}${w.deload ? ' · semaine d\'allègement' : ''}`}</div></div>
        <span class="km">${i === 0 ? `${doneKm.toFixed(0)} / ` : ''}${w.targetKm} km</span>
      </summary>
      ${w.rehab ? '' : weekModeSelect(w)}
      ${w.days.map((d) => `
        <div class="dayrow ${d.ymd === today ? 'today' : ''} ${d.ymd < today ? 'past' : ''}">
          <div class="dname">${DAY_NAMES[(d.date.getDay() + 6) % 7].slice(0, 3)} ${d.date.getDate()}</div>
          <div class="dbody">
            <details data-k="d:${d.ymd}"><summary>${sessionCard(d)}</summary><p class="small">${h(d.session.desc)}</p>${detailBlock(d.session, 'plan:' + d.ymd)}${d.ymd <= today ? feedbackCard(d.ymd, d.session) : ''}</details>
            <div class="small muted">${d.routines.map((r) => `${ROUTINES[r].icon} ${ROUTINES[r].name}`).join(' · ')}</div>
          </div>
        </div>`).join('')}
    </details>`;
  }).join('');
}

const MODE_HELP = { normale: '', allegee: 'Volume −25 %, une séance dure au maximum.', chargee: 'Volume −50 %, uniquement de l\'endurance.' };
function weekModeSelect(w) {
  const cur = w === plan.weeks[0];
  return `<div class="weekmode"><span>${cur ? 'Ma semaine' : 'Cette semaine'} (travail, autres sports, fatigue)</span>
    <div class="seg" role="group" aria-label="Charge de la semaine">${Object.entries(WEEK_MODES).map(([k, m]) => `<button class="${w.mode === k ? 'on' : ''}" aria-pressed="${w.mode === k}" data-wmode="${ymd(w.start)}|${k}">${m.label}</button>`).join('')}</div>
    ${MODE_HELP[w.mode] ? `<small>${MODE_HELP[w.mode]}</small>` : ''}</div>`;
}

/** Onglet Exercices : les 2 séances du haut du corps et chaque progression, étape en cours mise en avant. */
function upperExercises(list) {
  const today = ymd(new Date());
  return `<section class="card" id="upperEx"><h3>🏋️ Haut du corps</h3>
    <p class="small">2 séances qui alternent : <b>A</b> pousser, tirer, épaules, haut du dos · <b>B</b> pousser, tirer, biceps, triceps. Chaque mouvement avance par étapes : 2 séances réussies (3 séries complètes, propres) font passer à l'étape suivante.</p>
    ${profile.upper?.on ? '' : '<p class="small muted">Pas encore dans ton plan : active-le dans Réglages → Haut du corps.</p>'}
    <div class="row"><button class="small" data-guide="${today}|haut_a">▶ Séance A maintenant</button><button class="small" data-guide="${today}|haut_b">▶ Séance B maintenant</button></div>
    ${Object.entries(LADDERS).map(([k, L]) => {
      const cur = ladderStep(profile, k);
      return `<details class="exo ladder-card" data-k="lad:${k}"><summary><b>${L.icon} ${h(L.name)}</b> <em>étape ${cur + 1}/${L.steps.length} : ${h(L.steps[cur].name)}</em></summary>
        <p class="small muted">${h(L.muscles)}</p>
        <ol class="small steps-ladder">${L.steps.map((st, i) => `<li class="${i === cur ? 'cur' : i < cur ? 'past' : ''}">${i < cur ? '✓ ' : i === cur ? '👉 ' : ''}${h(st.name)}</li>`).join('')}</ol>
        ${list([L.steps[cur].id])}
        ${ladderRow(L.steps[cur].id)}
      </details>`;
    }).join('')}
  </section>`;
}

function renderExercises() {
  const used = new Set(Object.values(ROUTINES).filter((r) => !r.ladders).flatMap((r) => r.ex));
  const extra = Object.keys(EXERCISES).filter((e) => !used.has(e) && !EXERCISES[e].ladder);
  const list = (ids) => ids.map((e) => {
    const x = exVar(e);
    const avoided = (x.avoid || []).some((k) => profile[k]);
    return `<details class="exo ${avoided ? 'avoided' : ''}" data-k="x:${e}"><summary><b>${h(x.name)}</b> <em>${h(x.dose)}</em>${avoided ? ' ⛔' : x.caution ? ' ⚠️' : ''}</summary>
      ${avoided ? `<p class="ko">⛔ ${h(x.avoidWhy)}</p>` : ''}${exoBody(e)}</details>`;
  }).join('');
  return `
    <div class="banner info small">Exercices de prévention classiques, à faire sans douleur. ⚠️ = à adapter selon tes symptômes. En cas de douleur qui descend dans la jambe, d'engourdissement ou de faiblesse, fais valider le programme par un kiné.</div>
    ${profile.sciatique ? `<section class="card"><h3>⛔ À éviter avec une sciatique</h3><ul class="small">${SCIATIQUE_AVOID.map((x) => `<li>${h(x)}</li>`).join('')}</ul></section>` : ''}
    <section class="card"><h3>🕒 Renfo avant ou après la course ?</h3>
      <ul class="small">
        <li><b>Avant une séance</b> : seulement 5 min d'activation légère (⚡). Un vrai renfo avant de courir fatigue les fessiers, qui stabilisent le genou, et augmente le risque pour l'essuie-glace.</li>
        <li><b>Après un footing</b> : idéal pour le renfo hanches ou coureur, tout de suite ou plus tard dans la journée.</li>
        <li><b>Après une séance dure ou une sortie longue</b> : juste des étirements doux. Le plan ne met pas de renfo ces jours-là.</li>
        <li><b>La veille d'une séance dure</b> : pas de renfo lourd, le plan l'évite.</li>
      </ul></section>
    ${Object.entries(ROUTINES).filter(([, r]) => !r.ladders).map(([id, r]) => `<section class="card"><h3>${r.icon} ${h(r.name)} <small class="muted">${r.duration}</small></h3><p class="when">🕒 ${h(r.when)}</p><button class="small" data-guide="${ymd(new Date())}|${id}">▶ Faire maintenant (mode guidé)</button>${list(r.ex)}</section>`).join('')}
    ${upperExercises(list)}
    ${extra.length ? `<section class="card"><h3>Optionnel</h3>${list(extra)}</section>` : ''}`;
}

function renderStats() {
  const w = metrics.weeks;
  const max = Math.max(...w.map((x) => x.km), 1);
  const P = plan.paces;
  const preds = [['5 km', 5000], ['10 km', 10000], ['Semi', 21097], ['Marathon', 42195]];
  const useLoad = metrics.loadChronic > 20;
  const acwr = useLoad ? metrics.loadAcwr : metrics.acwr;
  const acwrTxt = acwr == null ? '–' : `${Math.round(acwr * 100)} %`;
  const acwrState = acwr == null ? '' : acwr > 1.5 ? '⚠️ trop rapide' : acwr > 1.3 ? '↗ en hausse' : acwr < 0.8 ? '↘ en baisse' : '✔ stable';
  return `
    ${acts.demo ? '<div class="banner warn">Données de démonstration : connecte intervals.icu dans les réglages pour utiliser tes vraies courses.</div>' : ''}
    ${progressCard()}
    ${painCard()}
    <section class="card">
      <h3>Volume hebdomadaire (km)</h3>
      <div class="bars" role="group" aria-label="Kilomètres par semaine sur 12 semaines">
        ${w.map((x, i) => `<button class="bar ${x.current ? 'current' : ''} ${statWeek === i ? 'sel' : ''}" data-wk="${i}" aria-pressed="${statWeek === i}" aria-label="Semaine du ${x.start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} : ${x.km.toFixed(1)} km, ${x.count} sorties">
          <span class="val">${x.km >= 1 ? Math.round(x.km) : ''}</span>
          <span class="fill" style="height:${(x.km / max) * 100}%"></span>
          <span class="lbl">${x.start.getDate()}/${x.start.getMonth() + 1}</span></button>`).join('')}
      </div>
      ${statWeek != null && w[statWeek] ? weekDetail(w[statWeek]) : '<p class="small muted">Touche une barre pour voir le détail de la semaine. La dernière est la semaine en cours.</p>'}
    </section>
    <section class="card grid2">
      <div class="stat"><span>Moyenne 4 sem.</span><b>${metrics.avg4.toFixed(1)} km</b></div>
      <div class="stat"><span>Sorties / sem.</span><b>${metrics.runsPerWeek.toFixed(1)}</b></div>
      <div class="stat"><span>Plus longue (28 j)</span><b>${metrics.longest.toFixed(1)} km</b></div>
      <div class="stat"><span>Autres sports (28 j)</span><b>${metrics.otherHours28.toFixed(1)} h</b></div>
      <div class="stat"><span>${useLoad ? 'Charge totale' : 'Volume'} 7 j vs moyenne</span><b>${acwrTxt}</b><small>${acwrState}</small></div>
    </section>
    ${vdotCard()}
    <section class="card">
      <h3>Pourquoi ce plan ?</h3>
      <ul class="small">${plan.explain.map((x) => `<li>${h(x)}</li>`).join('')}</ul>
      <button class="ghost small" id="openWizard">Modifier mes réponses</button>
    </section>
    <section class="card">
      <h3>Forme estimée : VDOT ${plan.vdot.toFixed(1)}</h3>
      <p class="small muted">${h(plan.vdotSource)}</p>
      <table>
        <tr><th>Allure</th><th>min/km</th><th>Usage</th></tr>
        <tr><td>Récupération</td><td>${fmtPace(P.Eslow)}</td><td>footings de récup</td></tr>
        <tr><td>Endurance (E)</td><td>${fmtPace(P.Efast)} – ${fmtPace(P.E)}</td><td>footings, sortie longue</td></tr>
        <tr><td>Marathon (M)</td><td>${fmtPace(P.M)}</td><td>allure spécifique</td></tr>
        <tr><td>Seuil (T)</td><td>${fmtPace(P.T)}</td><td>blocs de 10-20'</td></tr>
        <tr><td>VMA (I)</td><td>${fmtPace(P.I)}</td><td>800 m – 1000 m</td></tr>
        <tr><td>Vitesse (R)</td><td>${fmtPace(P.R)}</td><td>200 – 400 m</td></tr>
      </table>
      <h3>Temps possibles selon ta forme actuelle</h3>
      <p class="small muted">Ce sont des estimations calculées, pas tes records. Elles supposent une préparation spécifique à chaque distance.</p>
      <div class="grid2">${preds.map(([l, d]) => `<div class="stat"><span>${l}</span><b>${fmtTime(predictTime(plan.vdot, d))}</b></div>`).join('')}</div>
    </section>`;
}

function weekDetail(x) {
  const from = ymd(x.start), to = ymd(new Date(x.start.getTime() + 7 * 864e5));
  const inWeek = (a) => { const d = ymd(a.date); return d >= from && d < to; };
  const runs = metrics.runs.filter(inWeek).sort((a, b) => a.date - b.date);
  const others = metrics.others.filter(inWeek);
  const pw = plan.weeks.find((p) => ymd(p.start) === from);
  const end = new Date(x.start.getTime() + 6 * 864e5);
  const fmtD = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const longest = runs.reduce((m, r) => Math.max(m, r.distance / 1000), 0);
  return `<div class="wk-detail">
    <div class="row between"><b>Du ${fmtD(x.start)} au ${fmtD(end)}</b><button class="icon" data-wk="close" aria-label="Fermer le détail">✕</button></div>
    <div class="grid2">
      <div class="stat"><span>Distance</span><b>${x.km.toFixed(1).replace('.', ',')} km</b>${pw ? `<small>objectif ${pw.targetKm} km</small>` : ''}</div>
      <div class="stat"><span>Sorties</span><b>${runs.length}</b>${longest ? `<small>plus longue ${longest.toFixed(1).replace('.', ',')} km</small>` : ''}</div>
    </div>
    ${runs.length ? `<ul class="wk-runs">${runs.map((r) => {
      const d = ymd(r.date);
      const fb = planSnap[d] ? feedbackFor(d) : null;
      return `<li><span class="wk-day">${DAY_NAMES[(r.date.getDay() + 6) % 7].slice(0, 3)} ${r.date.getDate()}</span>
        <span class="wk-name">${h(r.name)}<small>${(r.distance / 1000).toFixed(1).replace('.', ',')} km · ${fmtPace(r.moving_time / (r.distance / 1000))}/km · ${Math.round(r.moving_time / 60)} min</small></span>
        ${fb ? `<span class="score small ${fb.score >= 8 ? 'good' : fb.score >= 5 ? 'mid' : 'low'}">${fb.score}</span>` : ''}</li>`;
    }).join('')}</ul>` : '<p class="small muted">Aucune course cette semaine.</p>'}
    ${others.length ? `<p class="small muted">Autres sports : ${others.map((a) => `${h(sportLabel(a.type))} ${Math.round((a.moving_time || 0) / 60)} min`).join(' · ')}</p>` : ''}
  </div>`;
}

function progressCard() {
  const today = ymd(new Date());
  const w = plan.weeks[0];
  const doneKm = w.days.reduce((s, d) => s + runsOn(d.ymd).reduce((t, r) => t + r.distance / 1000, 0), 0);
  const pct = w.targetKm ? Math.min(100, Math.round((doneKm / w.targetKm) * 100)) : 0;
  const planned = w.days.filter((d) => d.session.km > 0).length;
  const ran = w.days.filter((d) => runsOn(d.ymd).length).length;
  const rTot = w.days.reduce((s, d) => s + d.routines.length, 0);
  const rDone = w.days.reduce((s, d) => s + d.routines.filter((r) => routineDone(d.ymd, r)).length, 0);
  const next = w.days.find((d) => d.ymd >= today && d.session.km > 0 && !runsOn(d.ymd).length);
  return `<section class="card prog">
    <div class="ring big" style="--pct:${pct}%"><span><b>${doneKm.toFixed(1).replace('.', ',')}</b><small>/ ${w.targetKm} km</small></span></div>
    <div class="prog-txt">
      <b>Cette semaine</b>
      <span>${ran} / ${planned} sortie${planned > 1 ? 's' : ''}</span>
      <span>Renfo et mobilité : ${rDone} / ${rTot}</span>
      <span class="accent">${next ? `Reste : ${h(next.session.title.toLowerCase())} ${next.ymd === today ? 'aujourd\'hui' : DAY_NAMES[(next.date.getDay() + 6) % 7].toLowerCase()}` : 'Semaine de course bouclée ✔'}</span>
    </div>
  </section>`;
}

// ---------- Courbe de gêne ----------
let painRange = 28; // jours affichés
let painData = null; // jours de la courbe, pour l'infobulle
const PAIN_TXT = { 0: 'Aucune', 2: 'Légère', 4: 'Gênante', 6: 'Forte', 8: 'Très forte' };
const IRR_TXT = { 0: 'non', 1: 'fesse ou cuisse', 2: 'sous le genou' };
const painWord = (v) => PAIN_TXT[Math.min(8, Math.round(v / 2 + 1e-9) * 2)]; // niveau le plus proche (à égalité : le plus haut)

/** Séries suivies : sciatique et/ou genou, selon le profil. */
const painSeries = () => [
  profile.sciatique && { key: 'sciatique', name: 'Sciatique', cls: 's1' },
  profile.itb && { key: 'itb', name: 'Genou', cls: 's2' },
].filter(Boolean);

function painDays(n) {
  const today = ymd(new Date());
  return Array.from({ length: n }, (_, i) => {
    const d = addD(today, i - n + 1);
    const c = checkins[d] || {};
    const p = pauseOn(profile.pauses, d);
    return { d, c, km: runsOn(d).reduce((t, r) => t + r.distance / 1000, 0), pause: p ? (p.kind === 'rehab' ? 'Reprise' : 'Pause') : null };
  });
}

function painSummary(days, key) {
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const vals = (a) => a.map((x) => x.c[key]).filter((v) => v != null);
  const last = vals(days.slice(-7)), prev = vals(days.slice(-14, -7));
  const a1 = avg(last), a0 = avg(prev);
  const zero = last.filter((v) => v === 0).length;
  let trend = '';
  if (last.length >= 2 && prev.length >= 2) trend = a1 - a0 <= -1 ? 'en baisse ↘ par rapport à la semaine d\'avant' : a1 - a0 >= 1 ? 'en hausse ↗ par rapport à la semaine d\'avant' : 'stable par rapport à la semaine d\'avant';
  return { n: last.length, a1, zero, trend };
}

function painCard() {
  const series = painSeries();
  if (!series.length) return '';
  const days = painDays(Math.max(painRange, 14));
  const shown = days.slice(-painRange);
  painData = shown;
  const count = shown.filter((x) => series.some((s) => x.c[s.key] != null)).length;
  const head = `<div class="row between"><h3>Ta gêne dans le temps</h3>
    <div class="seg" role="group" aria-label="Période">${[[28, '4 sem.'], [84, '12 sem.']].map(([n, l]) => `<button class="${painRange === n ? 'on' : ''}" aria-pressed="${painRange === n}" data-prange="${n}">${l}</button>`).join('')}</div></div>`;
  if (count < 2) return `<section class="card">${head}<p class="small muted">La courbe se remplit avec tes réponses à « Comment tu te sens aujourd'hui ? ». Note ta gêne chaque jour, même quand elle est à « Aucune » : c'est ce qui montre les progrès.</p></section>`;

  const W = 340, L = 58, R = 64, T = 8, PH = 112, N = shown.length;
  const PW = W - L - R;
  const X = (i) => +(L + (N === 1 ? PW / 2 : (i * PW) / (N - 1))).toFixed(1);
  const Y = (v) => +(T + ((8 - v) / 8) * PH).toFixed(1);
  const yIrr = T + PH + 16, yRun = yIrr + 15, yAx = yRun + 17, H = yAx + 4;
  const step = PW / Math.max(1, N - 1);
  // Périodes de pause / reprise en fond
  const bands = [];
  shown.forEach((x, i) => {
    if (!x.pause) return;
    const last = bands[bands.length - 1];
    if (last && last.kind === x.pause && last.to === i - 1) last.to = i; else bands.push({ kind: x.pause, from: i, to: i });
  });
  const bandSvg = bands.map((b) => {
    const x0 = Math.max(L, X(b.from) - step / 2), x1 = Math.min(L + PW, X(b.to) + step / 2);
    return `<rect class="pc-band ${b.kind === 'Reprise' ? 'rehab' : ''}" x="${x0}" y="${T}" width="${(x1 - x0).toFixed(1)}" height="${PH}" rx="3"/>${x1 - x0 > 44 ? `<text class="pc-bandlbl" x="${(x0 + 4).toFixed(1)}" y="${T + 11}">${b.kind}</text>` : ''}`;
  }).join('');
  const grid = [0, 2, 4, 6, 8].map((v) => `<line class="pc-grid" x1="${L}" x2="${L + PW}" y1="${Y(v)}" y2="${Y(v)}"/><text class="pc-ylbl" x="${L - 6}" y="${Y(v) + 3.5}">${PAIN_TXT[v]}</text>`).join('');
  // Courbes : un trait entre deux jours consécutifs notés, un point par relevé.
  const ends = [];
  const lines = series.map((s, si) => {
    let path = '', prev = null, lastI = null;
    shown.forEach((x, i) => {
      const v = x.c[s.key];
      if (v == null) { prev = null; return; }
      path += `${prev === i - 1 ? 'L' : 'M'}${X(i)},${Y(v)}`;
      prev = i; lastI = i;
    });
    if (lastI != null) ends.push({ s, y: Y(shown[lastI].c[s.key]), x: X(lastI) });
    const marks = shown.map((x, i) => {
      const v = x.c[s.key];
      if (v == null) return '';
      return si === 0 ? `<circle class="pc-pt ${s.cls}" cx="${X(i)}" cy="${Y(v)}" r="4"/>` : `<rect class="pc-pt ${s.cls}" x="${X(i) - 3.5}" y="${Y(v) - 3.5}" width="7" height="7" rx="1.5"/>`;
    }).join('');
    return `<path class="pc-line ${s.cls}" d="${path}"/>${marks}`;
  }).join('');
  // Étiquettes au bout des courbes (écartées si elles se touchent)
  if (ends.length === 2 && Math.abs(ends[0].y - ends[1].y) < 12) { const up = ends[0].y <= ends[1].y ? 0 : 1; ends[up].y -= 6; ends[1 - up].y += 6; }
  const endLbl = ends.map((e) => `<text class="pc-end" x="${L + PW + 8}" y="${e.y + 3.5}">${e.s.name}</text>`).join('');
  // Bandes du bas : gêne qui descend dans la jambe, jours de course
  const irr = profile.sciatique ? shown.map((x, i) => x.c.irr ? `<path class="pc-irr ${x.c.irr === 2 ? 'knee' : ''}" d="M${X(i) - 4},${yIrr - 4}h8l-4,7z"/>` : '').join('') : '';
  const runs = shown.map((x, i) => x.km ? `<rect class="pc-run" x="${X(i) - 1.5}" y="${yRun - 5}" width="3" height="9" rx="1.5"/>` : '').join('');
  const fmtD = (d) => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const ticks = [0, Math.round((N - 1) / 2), N - 1].map((i, k) => `<text class="pc-xlbl" x="${X(i)}" y="${yAx}" text-anchor="${['start', 'middle', 'end'][k]}">${i === N - 1 ? 'auj.' : fmtD(shown[i].d)}</text>`).join('');

  const sm = series.map((s) => ({ s, ...painSummary(days, s.key) })).filter((x) => x.n);
  const table = shown.filter((x) => series.some((s) => x.c[s.key] != null) || x.c.irr != null).reverse();
  return `<section class="card painchart">${head}
    ${sm.map((x) => `<p class="small"><b>${x.s.name}, 7 derniers jours :</b> ${x.n} relevé${x.n > 1 ? 's' : ''}, en moyenne « ${painWord(x.a1)} »${x.zero ? `, ${x.zero} jour${x.zero > 1 ? 's' : ''} sans gêne` : ''}${x.trend ? `, ${x.trend}` : ''}.</p>`).join('')}
    <div class="pc-wrap">
      <svg class="pc-svg" viewBox="0 0 ${W} ${H}" tabindex="0" role="img" aria-label="Courbe de gêne sur ${painRange} jours. Détail dans le tableau des relevés.">
        ${bandSvg}${grid}
        <text class="pc-ylbl" x="${L - 6}" y="${yIrr + 1}">Jambe</text><text class="pc-ylbl" x="${L - 6}" y="${yRun + 3}">Course</text>
        ${lines}${endLbl}${irr}${runs}${ticks}
        <line class="pc-cross" x1="0" x2="0" y1="${T}" y2="${yRun + 5}" visibility="hidden"/>
      </svg>
      <div class="pc-tip" hidden></div>
    </div>
    <div class="pc-legend small">${series.map((s, i) => `<span><i class="pc-key ${s.cls} ${i ? 'sq' : ''}" aria-hidden="true"></i>${s.name}</span>`).join('')}${profile.sciatique ? '<span><i class="pc-key tri" aria-hidden="true"></i>Descend dans la jambe <small class="muted">(plein = sous le genou)</small></span>' : ''}<span><i class="pc-key run" aria-hidden="true"></i>Course</span></div>
    <details class="pc-table" data-k="painTable"><summary>Voir les relevés (${table.length})</summary>
      <table><tr><th>Jour</th>${series.map((s) => `<th>${s.name}</th>`).join('')}${profile.sciatique ? '<th>Jambe</th>' : ''}<th>Course</th></tr>
      ${table.map((x) => `<tr><td>${fmtD(x.d)}</td>${series.map((s) => `<td>${x.c[s.key] != null ? PAIN_TXT[x.c[s.key]] ?? x.c[s.key] : '–'}</td>`).join('')}${profile.sciatique ? `<td>${x.c.irr != null ? IRR_TXT[x.c.irr] : '–'}</td>` : ''}<td>${x.km ? `${x.km.toFixed(1)} km` : ''}</td></tr>`).join('')}
      </table></details>
    <button class="ghost small" data-painshare="1">📤 Envoyer le résumé (kiné, ostéo…)</button>
  </section>`;
}

/** Infobulle de la courbe : suit le doigt ou la souris, ou les flèches du clavier. */
function painHover(svg, i) {
  const card = svg.closest('.painchart');
  const tip = card.querySelector('.pc-tip');
  const cross = svg.querySelector('.pc-cross');
  if (i == null || !painData?.[i]) { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); return; }
  const vb = svg.viewBox.baseVal, N = painData.length;
  const L = 58, PW = vb.width - 58 - 64;
  const x = N === 1 ? L + PW / 2 : L + (i * PW) / (N - 1);
  cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
  const day = painData[i];
  tip.replaceChildren();
  const add = (tag, txt, cls) => { const e = document.createElement(tag); e.textContent = txt; if (cls) e.className = cls; tip.appendChild(e); return e; };
  add('div', new Date(day.d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), 'pc-tipdate');
  for (const s of painSeries()) {
    const row = add('div', '');
    const k = document.createElement('i'); k.className = `pc-tkey ${s.cls}`; row.appendChild(k);
    const b = document.createElement('b'); b.textContent = day.c[s.key] != null ? PAIN_TXT[day.c[s.key]] ?? String(day.c[s.key]) : 'non noté'; row.appendChild(b);
    row.appendChild(document.createTextNode(' ' + s.name.toLowerCase()));
  }
  if (profile.sciatique && day.c.irr) add('div', `Descend : ${IRR_TXT[day.c.irr]}`);
  if (day.km) add('div', `Course : ${day.km.toFixed(1)} km`);
  if (day.pause) add('div', day.pause, 'muted');
  tip.hidden = false;
  const r = svg.getBoundingClientRect();
  const px = (x / vb.width) * r.width;
  tip.style.left = `${Math.max(0, Math.min(r.width - tip.offsetWidth, px - tip.offsetWidth / 2))}px`;
  svg.dataset.i = i;
}

function painShareText() {
  const series = painSeries();
  const days = painDays(28);
  const lines = [`Suivi de gêne, 4 dernières semaines (${new Date(days[0].d + 'T12:00').toLocaleDateString('fr-FR')} → aujourd'hui)`];
  for (const s of series) {
    const sm = painSummary(days, s.key);
    if (sm.n) lines.push(`${s.name} : ${sm.n} relevés sur 7 jours, moyenne « ${painWord(sm.a1)} »${sm.trend ? `, ${sm.trend}` : ''}.`);
  }
  lines.push('', 'Détail (jour : ' + series.map((s) => s.name.toLowerCase()).join(' / ') + (profile.sciatique ? ' / descend dans la jambe' : '') + ' / course) :');
  for (const x of days) {
    if (!series.some((s) => x.c[s.key] != null) && !x.km) continue;
    lines.push(`${new Date(x.d + 'T12:00').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} : ${series.map((s) => (x.c[s.key] != null ? PAIN_TXT[x.c[s.key]] : '–')).join(' / ')}${profile.sciatique ? ` / ${x.c.irr != null ? IRR_TXT[x.c.irr] : '–'}` : ''} / ${x.km ? x.km.toFixed(1) + ' km' : '–'}${x.pause ? ` (${x.pause.toLowerCase()})` : ''}`);
  }
  return lines.join('\n');
}

async function sharePain() {
  const text = painShareText();
  try {
    if (navigator.share) await navigator.share({ title: 'Mon suivi de gêne', text });
    else { await navigator.clipboard.writeText(text); toast('Résumé copié : colle-le dans un message.'); }
  } catch (err) { if (err?.name !== 'AbortError') toast('Partage impossible : ' + err.message, true); }
}

function vdotCard() {
  const pts = Object.entries(vdotHist).sort(([a], [b]) => (a < b ? -1 : 1));
  if (pts.length < 2) return `<section class="card"><h3>Ta forme dans le temps</h3><p class="small muted">La courbe de ta forme (VDOT) se remplit d'une valeur par semaine. Reviens dans quelques semaines pour voir ta progression.</p></section>`;
  const vs = pts.map(([, v]) => v);
  const lo = Math.min(...vs) - 0.5, hi = Math.max(...vs) + 0.5;
  const W = 320, H = 80;
  const xy = vs.map((v, i) => [Math.round((i / (vs.length - 1)) * (W - 12) + 6), Math.round(H - 6 - ((v - lo) / (hi - lo)) * (H - 12))]);
  const first = pts[0], last = pts[pts.length - 1];
  const dt = (k) => new Date(k + 'T00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const t10 = (v) => fmtTime(predictTime(v, 10000));
  return `<section class="card">
    <h3>Ta forme dans le temps</h3>
    <svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="VDOT de ${first[1]} à ${last[1]}">
      <polyline points="${xy.map((p) => p.join(',')).join(' ')}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${xy[xy.length - 1][0]}" cy="${xy[xy.length - 1][1]}" r="5" fill="currentColor"/>
    </svg>
    <div class="row between small"><span class="muted">${dt(first[0])} : ${String(first[1]).replace('.', ',')}</span><b class="accent">Maintenant : ${String(last[1]).replace('.', ',')}</b></div>
    <p class="small hint">10 km possible : ${t10(first[1])} → ${t10(last[1])}</p>
  </section>`;
}

function pauseCard() {
  const today = ymd(new Date());
  const p = currentPause(today);
  if (p) return `<section class="card" id="pauseCard"><h3>⏸ Pause</h3>
    <p>${p.from > today ? `Prévue du ${fmtDay(p.from, false)}` : `En cours depuis le ${fmtDay(p.from, false)}`}${p.to ? ` au ${fmtDay(p.to, false)}` : ', sans date de fin'}.</p>
    <div class="row">${p.from > today ? '<button class="ghost small" data-pause="cancel">Annuler la pause</button>' : `<button class="small" data-pause="resume">Je reprends demain</button>${p.to ? '<button class="ghost small" data-pause="extend">Prolonger d\'une semaine</button>' : ''}`}</div>
  </section>`;
  if (currentRehab(today)) return `<section class="card" id="pauseCard"><h3>⏸ Faire une pause</h3>
    <p class="small muted">Pendant la reprise sciatique, pas besoin de pause : si la gêne revient, repasse au niveau 1 (plus de course, seulement marche et routine douce).</p></section>`;
  return `<section class="card" id="pauseCard"><h3>⏸ Faire une pause</h3>
    <p class="small muted">Pour laisser ton corps se reposer (gêne, fatigue, coupure) : plus de course ni de renfo pendant la pause, puis une reprise progressive. Les semaines de pause ne comptent pas comme des semaines ratées.</p>
    <label>À partir du <input type="date" id="pauseFrom" value="${today}" min="${today}"></label>
    <fieldset><legend>Durée</legend><div class="choices">
      ${[['7', '1 semaine'], ['14', '2 semaines'], ['21', '3 semaines'], ['0', 'Jusqu\'à nouvel ordre']].map(([v, l], i) => `<label class="choice"><input type="radio" name="pauseLen" value="${v}" ${i === 2 ? 'checked' : ''}><span>${l}</span></label>`).join('')}
    </div></fieldset>
    ${profile.sciatique ? '<label class="check"><input type="checkbox" id="pauseBack" checked> Garder la routine dos / sciatique douce (12 min, optionnelle, seulement si elle ne réveille pas de douleur)</label>' : ''}
    <button data-pause="start">Commencer la pause</button>
  </section>`;
}

function renderSettings() {
  const cfg = src.getConfig();
  return `
    <section class="card">
      <h3>Données Garmin (via intervals.icu)</h3>
      ${src.isConnected()
        ? `<p>Connecté${cfg.athleteName ? ` en tant que <b>${h(cfg.athleteName)}</b>` : ''}. Dernière synchro : ${acts.syncedAt && !acts.demo ? new Date(acts.syncedAt).toLocaleString('fr-FR') : 'jamais'}.</p>
           <div class="row"><button id="sync">Synchroniser</button><button class="ghost" id="disconnect">Déconnecter</button></div>`
        : `<ol class="small">
             <li>Crée un compte gratuit sur <a href="https://intervals.icu" target="_blank" rel="noopener noreferrer">intervals.icu</a> et relie Garmin Connect (Settings → Connections → Garmin).</li>
             <li>Dans intervals.icu : Settings → Developer Settings → génère une clé API.</li>
             <li>Colle la clé ci-dessous et clique sur « Tester et connecter ».</li>
           </ol>
           <label>Clé API intervals.icu <input id="apiKey" type="password" autocomplete="off" spellcheck="false"></label>
           <div class="row"><button id="connect">Tester et connecter</button><button class="ghost" id="demo">Essayer avec des données de démo</button></div>
           <p class="small muted">🔒 La clé reste uniquement sur cet appareil et n'est envoyée qu'à intervals.icu. Elle donne accès à ton compte intervals.icu : ne la partage pas, et régénère-la si tu perds ton téléphone.</p>`}
    </section>
    <section class="card">
      <h3>Mon profil</h3>
      <ul class="small">
        <li>Objectif : <b>${h(GOALS[profile.goal]?.label)}</b>${profile.raceDate ? ` le ${new Date(profile.raceDate + 'T00:00').toLocaleDateString('fr-FR')}` : ''}</li>
        <li>Course : ${profile.days.map((d) => DAY_NAMES[d].slice(0, 3)).join(', ')} · sortie longue le ${DAY_NAMES[profile.longDay]?.toLowerCase()}</li>
        <li>Volume habituel : ${profile.currentWeeklyKm ? h(profile.currentWeeklyKm) + ' km' : 'non renseigné'} · plus grosse semaine : ${profile.maxWeeklyKmEver ? h(profile.maxWeeklyKmEver) + ' km' : 'non renseignée'}</li>
        <li>Autres sports : ${profile.otherSports.length ? profile.otherSports.map((o) => `${h(o.sport)} (${o.days.map((d) => DAY_NAMES[d].slice(0, 3)).join(', ')})`).join(' · ') : 'aucun'}</li>
        <li>Progression : ${h(PROGRESSION[profile.progression]?.label || 'automatique')}</li>
      </ul>
      <button id="openWizard">📝 Refaire le questionnaire</button>
    </section>
    ${rehabCard()}
    ${pauseCard()}
    ${upperCard()}
    ${backupCard()}
    <section class="card">
      <h3>Réglage avancé</h3>
      <label>VDOT manuel (prioritaire sur tes records et tes entraînements) <input id="vdotOverride" type="number" step="0.5" min="25" max="85" value="${h(profile.vdotOverride)}"></label>
    </section>
    <section class="card">
      <h3>Rappels</h3>
      <label>Heure du rappel du matin <input type="time" id="reminderTime" value="${h(profile.reminderTime)}"></label>
      ${ntfyBlock()}
      ${profile.ntfy?.on ? '' : `<label class="check"><input type="checkbox" id="notifications" ${profile.notifications ? 'checked' : ''}> Notification de l'appli (moins fiable : Chrome choisit le moment)</label>
      ${profile.notifications ? `<p class="small muted" id="bgState">${h(BG_TXT[bgState] || '')}</p>` : ''}`}
      <button id="ics">📅 Exporter le plan vers mon agenda (.ics)</button>
      <p class="small muted">Le plus fiable : importe le fichier .ics dans Google Agenda ou Apple Calendrier, chaque jour aura un rappel à l'heure choisie. Ré-exporte après un changement de plan (les anciens événements sont remplacés).</p>
    </section>`;
}

// ---------- Réglages du haut du corps ----------
function upperCard() {
  const U = profile.upper || {};
  const today = ymd(new Date());
  const defStart = new Date().getMonth() === 11 ? `${new Date().getFullYear() + 1}-01-01` : today;
  return `<section class="card" id="upperCard"><h3>🏋️ Haut du corps</h3>
    <p class="small">Renfo / musculation à la maison, sans matériel à acheter (mur, table, chaise, cadre de porte, bouteilles, sac à dos). On part de pompes au mur et chaque mouvement avance par étapes selon tes séances, vers un haut du corps équilibré : pousser, tirer, épaules, posture, bras.</p>
    ${U.on ? `<p class="small"><b>Actif</b> depuis le ${fmtDay(U.start, false)} · ${Number(U.freq) === 3 ? 3 : 2} séances par semaine.</p>
      <ul class="small">${Object.entries(LADDERS).map(([k, L]) => `<li>${L.icon} ${h(L.name)} : étape ${ladderStep(profile, k) + 1}/${L.steps.length}, ${h(L.steps[ladderStep(profile, k)].name)}</li>`).join('')}</ul>` : ''}
    <label>Commencer le <input type="date" id="upperStart" value="${h(U.start || defStart)}"></label>
    <div class="seg" role="group" aria-label="Séances par semaine">${[2, 3].map((n) => `<button class="${(Number(U.freq) === 3 ? 3 : 2) === n ? 'on' : ''}" aria-pressed="${(Number(U.freq) === 3 ? 3 : 2) === n}" data-upper="freq|${n}">${n} séances / semaine</button>`).join('')}</div>
    <p class="small muted">2 séances suffisent pour progresser au début. Elles se placent de préférence les jours sans course ni autre renfo, jamais deux jours de suite, et pas pendant une pause. Compatible avec ta sciatique : pas d'étirement du nerf, charges au-dessus de la tête uniquement assis.</p>
    <div class="row">${U.on ? '<button class="ghost small" data-upper="off">Retirer du plan</button>' : '<button data-upper="on">Ajouter au plan</button>'}
      ${U.steps && Object.keys(U.steps).length ? '<button class="ghost small" data-upper="reset">Recommencer à la 1re étape</button>' : ''}</div>
  </section>`;
}

function upperAction(arg) {
  const [a, v] = arg.split('|');
  const U = (profile.upper ||= { on: false, freq: 2, steps: {} });
  const start = $('#upperStart')?.value;
  if (a === 'on') { U.on = true; U.start = start || ymd(new Date()); U.freq ||= 2; toast(`Haut du corps ajouté au plan à partir du ${fmtDay(U.start, false)}.`); }
  else if (a === 'off') { U.on = false; toast('Haut du corps retiré du plan. Ta progression est gardée.'); }
  else if (a === 'freq') { U.freq = Number(v); if (start) U.start = start; toast(`${v} séances par semaine.`); }
  else if (a === 'reset') { if (!confirm('Revenir à la 1re étape de chaque mouvement ?')) return; U.steps = {}; toast('Progression remise à zéro.'); }
  else return;
  save('profile', profile);
  render();
}

// ---------- Sauvegarde ----------
// Tout ce qui fait ton historique. La clé intervals.icu n'y est jamais : le fichier peut se perdre ou se partager.
const BACKUP_KEYS = ['profile', 'checkins', 'done', 'feelings', 'exLevels', 'planSnap', 'daySnap', 'debts', 'moves', 'skips', 'vdotHist', 'uiOpen', 'activities', 'activity_details'];
const daysSince = (d) => Math.round((new Date(ymd(new Date()) + 'T12:00') - new Date(d + 'T12:00')) / 864e5);

async function exportData() {
  const data = {};
  for (const k of BACKUP_KEYS) { const v = localStorage.getItem(k); if (v != null) { try { data[k] = JSON.parse(v); } catch { /* valeur illisible : ignorée */ } } }
  const today = ymd(new Date());
  const json = JSON.stringify({ app: 'coach-running', version: 1, exportedAt: new Date().toISOString(), data });
  const name = `coach-running-sauvegarde-${today}.json`;
  const file = typeof File === 'function' ? new File([json], name, { type: 'application/json' }) : null;
  try {
    // Sur téléphone : feuille de partage (Fichiers, Drive, mail…). Sinon : téléchargement.
    if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'Sauvegarde Coach Running' });
    else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  } catch (err) {
    if (err?.name === 'AbortError') return toast('Sauvegarde annulée.');
    return toast('Impossible de créer la sauvegarde : ' + err.message, true);
  }
  profile.lastBackup = today;
  delete profile.backupSnooze;
  save('profile', profile);
  toast('Sauvegarde créée. Range le fichier en lieu sûr (Drive, mail, ordinateur).');
  render();
}

async function importData(file) {
  if (!file) return;
  if (file.size > 20e6) return toast('Fichier trop gros pour être une sauvegarde de l\'appli.', true);
  let obj;
  try { obj = JSON.parse(await file.text()); } catch { return toast('Ce fichier n\'est pas une sauvegarde lisible.', true); }
  const data = obj?.data;
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (obj?.app !== 'coach-running' || !isObj(data) || !isObj(data.profile)) return toast('Ce fichier n\'est pas une sauvegarde Coach Running.', true);
  const keys = BACKUP_KEYS.filter((k) => k in data && isObj(data[k]));
  const when = obj.exportedAt ? new Date(obj.exportedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : 'date inconnue';
  if (!confirm(`Remplacer les données de cet appareil par la sauvegarde du ${when} ?\n\nTon plan, tes relevés et tes exercices cochés actuels seront remplacés.`)) return;
  for (const k of BACKUP_KEYS) localStorage.removeItem(k);
  for (const k of keys) localStorage.setItem(k, JSON.stringify(data[k]));
  location.hash = 'today';
  location.reload();
}

function backupCard() {
  const last = profile.lastBackup;
  return `<section class="card" id="backupCard"><h3>💾 Sauvegarde</h3>
    <p class="small">Tes données (plan, relevés de gêne, exercices cochés, pauses, historique) sont seulement sur cet appareil. Changer de téléphone ou vider le navigateur les efface : garde une sauvegarde.</p>
    <p class="small"><b>Dernière sauvegarde :</b> ${last ? `${fmtDay(last, false)} (${daysSince(last) === 0 ? 'aujourd\'hui' : `il y a ${daysSince(last)} jour${daysSince(last) > 1 ? 's' : ''}`})` : 'jamais'}</p>
    <div class="row"><button id="exportData">💾 Sauvegarder mes données</button>
      <label class="btn ghost filebtn">📂 Restaurer une sauvegarde<input type="file" id="importFile" accept="application/json,.json"></label></div>
    <p class="small muted">🔒 La clé intervals.icu n'est pas dans le fichier : sur un nouvel appareil, restaure la sauvegarde puis recolle ta clé.</p>
  </section>`;
}

/** Rappel discret quand il y a de l'historique à perdre et pas de sauvegarde récente. */
function backupBanner() {
  const today = ymd(new Date());
  if (profile.backupSnooze && profile.backupSnooze > today) return '';
  if (profile.lastBackup && daysSince(profile.lastBackup) < 30) return '';
  const history = Object.keys(checkins).length + Object.keys(done).length;
  if (history < 7 && !(profile.planStart && daysSince(profile.planStart) >= 14)) return '';
  return `<div class="banner info small backup-banner"><b>💾 ${profile.lastBackup ? `Dernière sauvegarde il y a ${daysSince(profile.lastBackup)} jours` : 'Tes données ne sont pas encore sauvegardées'}</b>
    <p class="small">Elles ne sont que sur ce téléphone. 10 secondes pour les mettre à l'abri.</p>
    <div class="row"><button class="small" data-backup="export">Sauvegarder</button><button class="ghost small" data-backup="later">Plus tard</button></div></div>`;
}

function renderSheet() {
  let el = $('#sheet');
  if (!el) { el = document.createElement('div'); el.id = 'sheet'; document.body.appendChild(el); }
  const days = allDays();
  const d = sheet && days.find((x) => x.ymd === sheet.date);
  if (!d) { sheet = null; el.hidden = true; el.innerHTML = ''; document.body.classList.remove('sheet-open'); return; }
  const today = ymd(new Date());
  const moveKey = moves[d.ymd] ? d.ymd : Object.keys(moves).find((k) => moves[k].to === d.ymd);
  const overridden = moveKey || skips[d.ymd];
  const s = d.session;
  const busy = (x) => moves[x.ymd] || skips[x.ymd] || Object.values(moves).some((m) => m.to === x.ymd);
  const i = days.indexOf(d);
  const cands = days.filter((x, k) => x !== d && x.ymd >= today && Math.abs(k - i) <= 3 && !busy(x))
    .map((x) => ({ x, r: rateMove(d, x) }))
    .sort((a, b) => ['ok', 'meh', 'no'].indexOf(a.r.lvl) - ['ok', 'meh', 'no'].indexOf(b.r.lvl) || (a.x.ymd < b.x.ymd ? -1 : 1));
  el.hidden = false;
  document.body.classList.add('sheet-open');
  el.innerHTML = `<button class="sheet-bg" data-sheet="close" aria-label="Fermer"></button>
  <div class="sheet" role="dialog" aria-modal="true" aria-label="Déplacer ou sauter la séance">
    <span class="grip" aria-hidden="true"></span>
    <h2>${h(s.title)}</h2>
    <p class="small muted">Prévue ${d.ymd === today ? 'aujourd\'hui' : 'le ' + dayLabel(d)}${s.km ? ` · ${s.km} km` : ''}</p>
    ${sheet.gate ? gateHtml(d) : overridden ? `<p class="small">Cette journée a déjà été modifiée.</p><button class="wide" data-sheet="undo">↩ Revenir au plan prévu</button>` : s.type === 'rest' ? `
    <h4>Pas de séance ce jour-là</h4>
    <button class="opt wide" data-sheet="off"><b>Journée off</b><small>Ni renfo, ni routine ce jour-là (rendez-vous, voyage…). Le renfo est reporté si possible.</small></button>` : `
    <h4>Déplacer à…</h4>
    ${cands.length ? cands.map(({ x, r }) => `<button class="mv ${r.lvl}" data-sheet="move|${x.ymd}">
      <i class="dot ${TYPE_CLASS[x.session.type]}" aria-hidden="true"></i>
      <span><b>${h(dayLabel(x).replace(/^./, (c) => c.toUpperCase()))}</b><small>${h(r.note)}</small></span>
      <em>${r.tag}</em></button>`).join('') : '<p class="small muted">Aucun autre jour libre dans les 3 jours autour.</p>'}
    <h4>Je ne peux pas ${d.ymd === today ? 'aujourd\'hui' : 'ce jour-là'}</h4>
    <div class="grid2">
      ${!s.rehab && (s.type !== 'easy' || s.km > 6) ? '<button class="opt" data-sheet="replace"><b>Remplacer</b><small>par 30 min faciles</small></button>' : ''}
      <button class="opt" data-sheet="skip"><b>Sauter la séance</b><small>renfo et routines gardés</small></button>
    </div>
    <button class="opt wide off" data-sheet="off"><b>Journée off</b><small>Rien du tout ce jour-là : ni course, ni renfo, ni étirements (rendez-vous, voyage…). Le renfo est reporté si possible.</small></button>
    <div class="row reasons"><span class="small muted">Pourquoi ?</span>${Object.entries(REASONS).map(([k, l]) => `<button class="chipbtn ${sheet.reason === k ? 'on' : ''}" aria-pressed="${sheet.reason === k}" data-sheet="reason|${k}">${l}</button>`).join('')}</div>
    <p class="small hint">« Fatigué » ou « Malade » allègent les jours suivants. « Douleur » : indique laquelle dans « Comment tu te sens » pour que le plan s'adapte.</p>`}
    <button class="ghost wide" data-sheet="pause">⏸ Faire une pause de plusieurs jours</button>
    <button class="ghost wide" data-sheet="close">Fermer</button>
  </div>`;
}

/** Sauter sans raison valable (douleur, maladie, gêne notée) passe d'abord par « pas de zéro ». */
function needsGate(date) {
  const d = allDays().find((x) => x.ymd === date);
  if (!d || EXCUSES.includes(sheet.reason) || painExcuse(checkins, date)) return false;
  return d.session.km > 0 || d.routines.some((r) => COUNTED.includes(r));
}

function gateHtml(d) {
  const s = d.session;
  const renfo = d.routines.filter((r) => COUNTED.includes(r) && !routineDone(d.ymd, r));
  const min = s.rehab ? 10 : 15;
  return `<h3>🚫 Pas de zéro</h3>
    <p class="small">Pas envie, ça arrive. Une version courte vaut bien mieux que rien : c'est la régularité qui construit, pas la séance parfaite.</p>
    ${s.km > 0 ? `<button class="opt wide" data-sheet="short"><b>Version courte : ${min} min très faciles</b><small>à la place de « ${h(s.title)} »</small></button>` : ''}
    ${renfo.map((r) => `<button class="opt wide" data-guide="${d.ymd}|${r}|short"><b>▶ ${h(ROUTINES[r].name)} en version courte</b><small>1 série de chaque exercice, environ 8 min</small></button>`).join('')}
    <label class="small sechee">Ou écris « je sèche » pour sauter quand même. Ça comptera dans ton compteur du mois${d.routines.some((r) => UPPER.includes(r)) ? ', et le haut du corps reviendra une fois' : ''}.
      <input id="secheInput" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="je sèche"></label>
    <button class="ghost wide" data-sheet="sechee">Sauter quand même</button>
    <p class="small hint">Douleur ou maladie : dis-le, et rien ne compte contre toi. Le repos fait alors partie du plan.</p>
    <div class="row"><button class="ghost small" data-sheet="excuse|douleur">🤕 J'ai mal</button><button class="ghost small" data-sheet="excuse|malade">🤒 Je suis malade</button></div>
    <button class="ghost wide" data-sheet="ungate">← Retour</button>`;
}

function sheetAction(a) {
  const [act, arg] = a.split('|');
  const date = sheet.date;
  const today = ymd(new Date());
  if (act === 'close') { sheet = null; return renderSheet(); }
  if (act === 'pause') { sheet = null; renderSheet(); tab = 'settings'; location.hash = tab; render(); $('#pauseCard')?.scrollIntoView(); return; }
  if (act === 'reason') { sheet.reason = sheet.reason === arg ? null : arg; return renderSheet(); }
  if (act === 'undo') {
    delete skips[date];
    for (const k of Object.keys(moves)) if (k === date || moves[k].to === date) delete moves[k];
    toast('Retour au plan prévu.');
  } else if (act === 'move') {
    moves[date] = { to: arg };
    const d = allDays().find((x) => x.ymd === arg);
    toast(`Séance déplacée au ${dayLabel(d)}.`);
  } else if (act === 'ungate') { sheet.gate = null; return renderSheet(); }
  else if ((act === 'skip' || act === 'off') && needsGate(date)) { sheet.gate = act; return renderSheet(); }
  else if (act === 'excuse' && sheet.gate) {
    skips[date] = { mode: sheet.gate, reason: arg };
    toast(arg === 'malade' ? 'Repos : soigne-toi, rien ne compte contre toi.' : 'Repos : rien ne compte contre toi. Note ta gêne pour que le plan s\'adapte.');
  } else if (act === 'sechee' && sheet.gate) {
    const typed = ($('#secheInput')?.value || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (typed !== 'je seche') { toast('Écris « je sèche » pour confirmer.', true); $('#secheInput')?.focus(); return; }
    skips[date] = { mode: sheet.gate, reason: sheet.reason || null, sechee: true };
    toast('Séchée : elle compte dans ton compteur du mois.');
  } else if (act === 'short') {
    skips[date] = { mode: 'short', reason: sheet.reason || null };
    toast('Version courte : pas zéro, c\'est ce qui compte 💪');
  } else if (act === 'skip' || act === 'replace' || act === 'off') {
    skips[date] = { mode: act, reason: sheet.reason || null };
    if (['fatigue', 'malade'].includes(sheet.reason)) {
      const c = (checkins[today] ||= {});
      c.fatigue = Math.max(c.fatigue || 0, 4);
      save('checkins', checkins);
    }
    toast(act === 'skip' ? 'Séance sautée, pas de rattrapage.' : act === 'off' ? 'Journée off posée.' : 'Remplacée par 30 min faciles.');
    if (sheet.reason === 'douleur') { tab = 'today'; selDay = null; sheet = null; save('moves', moves); save('skips', skips); renderSheet(); render(); $('#checkin')?.scrollIntoView({ behavior: 'smooth' }); return; }
  }
  save('moves', moves); save('skips', skips);
  sheet = null;
  renderSheet();
  render();
}

function pauseAction(a) {
  const today = ymd(new Date());
  const pauses = [...(profile.pauses || [])]; // jamais purgées : elles expliquent l'historique de progression
  const p = pauses.find((x) => !x.kind && (!x.to || x.to >= today));
  if (a === 'start') {
    const from = $('#pauseFrom')?.value || today;
    if (from < today) return toast('Choisis une date à partir d\'aujourd\'hui.', true);
    if (currentRehab(today)) return toast('Reprise sciatique en cours : repasse plutôt au niveau 1.', true);
    const len = Number(document.querySelector('input[name=pauseLen]:checked')?.value || 21);
    pauses.push({ from, to: len ? addD(from, len - 1) : null, keepBack: !!$('#pauseBack')?.checked });
    toast(len ? `Pause jusqu'au ${fmtDay(addD(from, len - 1), false)}. Repose-toi bien !` : 'Pause commencée. Repose-toi bien !');
    tab = 'today'; location.hash = tab;
  } else if (p && a === 'resume') {
    if (p.from > today) pauses.splice(pauses.indexOf(p), 1); // pause pas encore commencée
    else p.to = today;
    toast('Reprise demain, en douceur.');
  } else if (p && a === 'extend') {
    p.to = addD(p.to, 7);
    toast(`Pause prolongée jusqu'au ${fmtDay(p.to, false)}.`);
  } else if (p && a === 'cancel') {
    pauses.splice(pauses.indexOf(p), 1);
    toast('Pause annulée.');
  }
  profile.pauses = pauses;
  save('profile', profile);
  render();
  window.scrollTo(0, 0);
}

function rehabAction(a) {
  const today = ymd(new Date());
  const pauses = [...(profile.pauses || [])];
  const r = pauses.find((x) => x.kind === 'rehab' && x.from <= today && (!x.to || x.to >= today));
  if (a === 'start' && !r) {
    const level = Number(document.querySelector('input[name=rehabLvl]:checked')?.value || 1);
    const restore = [];
    // Les pauses en cours ou prévues laissent la place : la reprise commence aujourd'hui.
    for (const p of [...pauses]) {
      if (p.kind || (p.to && p.to < today)) continue;
      restore.push({ ...p });
      if (p.from >= today) pauses.splice(pauses.indexOf(p), 1);
      else p.to = addD(today, -1);
    }
    pauses.push({ kind: 'rehab', from: today, to: null, levels: [{ from: today, level }], restore });
    toast(`Reprise sciatique lancée, niveau ${level}. Note ta gêne chaque jour.`);
    tab = 'today'; location.hash = tab; selDay = null;
  } else if (r && (a === 'lvl1' || a === 'lvl2')) {
    const level = a === 'lvl1' ? 1 : 2;
    const lv = (r.levels ||= [{ from: r.from, level: r.level || 1 }]);
    if (lv[lv.length - 1].from === today) lv.pop();
    if (!lv.length || lv[lv.length - 1].level !== level) lv.push({ from: today, level });
    toast(level === 2 ? 'Niveau 2 : footings de 20 min pour commencer.' : 'Niveau 1 : pas de course, on apaise.');
  } else if (r && a === 'end') {
    r.to = today; // aujourd'hui reste un jour de reprise
    toast('Plan normal dès demain, avec une reprise progressive.');
  } else if (r && a === 'continue') {
    r.to = null;
    toast('La reprise sciatique continue.');
  } else if (r && a === 'cancel' && r.from === today) {
    pauses.splice(pauses.indexOf(r), 1);
    // On remet les pauses telles qu'elles étaient avant.
    for (const old of r.restore || []) {
      const cur = pauses.find((p) => !p.kind && p.from === old.from);
      if (cur) Object.assign(cur, old); else pauses.push(old);
    }
    toast('Reprise sciatique annulée.');
  } else return;
  profile.pauses = pauses;
  save('profile', profile);
  render();
  window.scrollTo(0, 0);
}

function syncLabel() {
  const b = $('#syncBtn');
  if (!b) return;
  b.hidden = !src.isConnected();
  if (syncing) { b.innerHTML = '<span class="spin" aria-hidden="true">↻</span> Synchro…'; return; }
  const { syncedAt, demo } = src.getCachedActivities();
  const min = syncedAt && !demo ? Math.floor((Date.now() - syncedAt) / 60000) : null;
  const txt = min == null ? 'Synchroniser' : min < 1 ? 'à l\'instant' : min < 60 ? `il y a ${min} min` : min < 1440 ? `il y a ${Math.floor(min / 60)} h` : `il y a ${Math.floor(min / 1440)} j`;
  b.innerHTML = `<span aria-hidden="true">↻</span> ${txt}`;
  b.setAttribute('aria-label', `Synchroniser (dernière synchro : ${txt})`);
}

// Mémorise les blocs ouverts/fermés pour les retrouver après un rafraîchissement ou un retour dans l'appli.
let uiOpen = load('uiOpen', {});
document.addEventListener('toggle', (e) => {
  const k = e.target.dataset?.k;
  if (!k) return;
  uiOpen[k] = e.target.open;
  const keys = Object.keys(uiOpen);
  if (keys.length > 300) keys.slice(0, keys.length - 300).forEach((x) => delete uiOpen[x]);
  save('uiOpen', uiOpen);
}, true);

function render() {
  const keepScroll = render.sameTab === tab ? window.scrollY : null;
  render.sameTab = tab;
  _render();
  document.querySelectorAll('details[data-k]').forEach((d) => { if (d.dataset.k in uiOpen) d.open = uiOpen[d.dataset.k]; });
  if (keepScroll !== null) window.scrollTo(0, keepScroll);
}

function _render() {
  recompute();
  syncLabel();
  writeReminderData();
  scheduleNtfy();
  document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  if (wiz) { $('#main').innerHTML = renderWizard(wiz.draft, wiz.step, acts.items.length && !acts.demo ? metrics : null); return; }
  const views = { today: renderToday, week: renderWeek, exercises: renderExercises, stats: renderStats, settings: renderSettings };
  $('#main').innerHTML = !acts.items.length && tab !== 'settings' && tab !== 'exercises'
    ? `<section class="card"><h2>Bienvenue 👋</h2><p>Connecte ta montre Garmin (via intervals.icu) pour que le plan s'appuie sur tes vraies données, ou essaie avec des données de démo.</p><button data-go="settings">Configurer</button></section>`
    : views[tab]();
}

/** Met à jour le compteur et l'état d'une routine après une coche, sans la refermer. */
function refreshRoutine(box, day, rid) {
  if (!box) return;
  const exs = routineEx(rid, profile);
  const st = done[day]?.[rid] || {};
  const n = exs.filter((e) => st[e]).length;
  const complete = n === exs.length;
  box.querySelector('.progress').textContent = `${n}/${exs.length}`;
  box.classList.toggle('complete', complete);
  const btn = box.querySelector('[data-all]');
  if (btn) btn.textContent = complete ? 'Tout décocher' : 'Tout cocher';
}

// ---------- Événements ----------
const painIndex = (svg, clientX) => {
  const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, N = painData?.length || 0;
  const x = ((clientX - r.left) / r.width) * vb.width;
  const L = 58, PW = vb.width - 58 - 64;
  return N ? Math.max(0, Math.min(N - 1, Math.round(((x - L) / PW) * (N - 1)))) : null;
};
document.addEventListener('pointermove', (e) => { const svg = e.target.closest?.('.pc-svg'); if (svg) painHover(svg, painIndex(svg, e.clientX)); });
document.addEventListener('pointerdown', (e) => { const svg = e.target.closest?.('.pc-svg'); if (svg) painHover(svg, painIndex(svg, e.clientX)); });
document.addEventListener('pointerout', (e) => { const svg = e.target.closest?.('.pc-svg'); if (svg && !svg.contains(e.relatedTarget) && e.pointerType === 'mouse') painHover(svg, null); });
document.addEventListener('keydown', (e) => {
  const svg = e.target.closest?.('.pc-svg');
  if (!svg || !['ArrowLeft', 'ArrowRight', 'Escape'].includes(e.key)) return;
  e.preventDefault();
  if (e.key === 'Escape') return painHover(svg, null);
  const cur = svg.dataset.i != null ? Number(svg.dataset.i) : painData.length;
  painHover(svg, Math.max(0, Math.min(painData.length - 1, cur + (e.key === 'ArrowLeft' ? -1 : 1))));
});
document.addEventListener('focusout', (e) => { if (e.target.classList?.contains('pc-svg')) painHover(e.target, null); });

document.addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.sheet) return sheetAction(t.dataset.sheet);
  if (t.dataset.pause) return pauseAction(t.dataset.pause);
  if (t.dataset.rehab) return rehabAction(t.dataset.rehab);
  if (t.dataset.ntfy) return ntfyAction(t.dataset.ntfy);
  if (t.dataset.ladder) return ladderAction(t.dataset.ladder);
  if (t.dataset.upper) return upperAction(t.dataset.upper);
  if (t.dataset.prange) { painRange = Number(t.dataset.prange); render(); return; }
  if (t.dataset.painshare) return sharePain();
  if (t.dataset.backup === 'export') return exportData();
  if (t.dataset.backup === 'later') { profile.backupSnooze = addD(ymd(new Date()), 7); save('profile', profile); render(); return; }
  if (t.dataset.wk) { const i = t.dataset.wk === 'close' ? null : Number(t.dataset.wk); statWeek = statWeek === i ? null : i; render(); return; }
  if (t.dataset.tab || t.dataset.go) { tab = t.dataset.tab || t.dataset.go; location.hash = tab; if (tab === 'today') selDay = null; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.sel) { selDay = t.dataset.sel === ymd(new Date()) ? null : t.dataset.sel; render(); return; }
  if (t.dataset.more) { sheet = { date: t.dataset.more, reason: null }; renderSheet(); return; }
  if (t.dataset.wmode) {
    const [wk, mode] = t.dataset.wmode.split('|');
    profile.weekModes = { ...(profile.weekModes || {}), [wk]: mode };
    save('profile', profile);
    toast(mode === 'normale' ? 'Semaine normale.' : `Semaine ${WEEK_MODES[mode].label.toLowerCase()} : le plan est recalculé.`);
    render(); return;
  }
  if (t.dataset.ck) {
    const [key, n] = t.dataset.ck.split('|');
    const c = (checkins[ymd(new Date())] ||= {});
    if (c[key] === Number(n)) delete c[key]; else c[key] = Number(n);
    save('checkins', checkins); render(); return;
  }
  if (t.dataset.guide) {
    const [day, rid, mode] = t.dataset.guide.split('|');
    const short = mode === 'short';
    if (sheet) { sheet = null; renderSheet(); }
    const exs = routineEx(rid, profile);
    const st = done[day]?.[rid] || {};
    const items = exs.map((e) => {
      const x = exVar(e);
      return { id: e, name: x.name, dose: short ? shortDose(x.dose) : x.dose, how: x.how, baseHow: x.level !== 0 ? x.baseHow : null, baseName: x.baseName,
        feel: x.feel, notFeel: x.notFeel, mistakes: x.mistakes, tip: x.tip, steps: x.level >= 0 ? x.steps : null, video: x.video,
        rest: x.rest,
        levelTxt: x.ladder ? `${LADDERS[x.ladder].name} · étape ${x.step + 1}/${LADDERS[x.ladder].steps.length}` : x.easy || x.hard ? LEVELS[x.level] : '', levelWord: x.level < 0 ? 'facile' : x.level > 0 ? 'plus dure' : '' };
    });
    openGuide({
      title: ROUTINES[rid].name + (short ? ' · version courte' : ''), items, startAt: Math.max(0, exs.findIndex((e) => !st[e])),
      onDone: (id) => { const r = ((done[day] ||= {})[rid] ||= {}); r[id] = true; if (short) r._short = true; save('done', done); scheduleNtfy(); },
      onClose: () => render(),
    });
    return;
  }
  if (t.dataset.all) {
    const [day, rid] = t.dataset.all.split('|');
    const st = (done[day] ||= {})[rid] ||= {};
    const exs = routineEx(rid, profile);
    const all = exs.every((x) => st[x]);
    exs.forEach((x) => (st[x] = !all));
    save('done', done);
    scheduleNtfy();
    const box = t.closest('.routine');
    box.querySelectorAll('input[data-ex]').forEach((i) => (i.checked = !all));
    refreshRoutine(box, day, rid);
    return;
  }
  if (t.dataset.feel) {
    const [date, n] = t.dataset.feel.split('|');
    feelings[date] = feelings[date] === Number(n) ? undefined : Number(n);
    if (!feelings[date]) delete feelings[date];
    save('feelings', feelings);
    render();
    return;
  }
  if (t.dataset.lvl) {
    const [e, d] = t.dataset.lvl.split('|');
    exLevels[e] = Math.max(-1, Math.min(1, exLevel(e) + Number(d)));
    save('exLevels', exLevels);
    render();
    toast(`${EXERCISES[e].name} : ${LEVELS[exLevels[e]].toLowerCase()}.`);
    return;
  }
  if (t.classList.contains('o-del')) { t.closest('.other-row').remove(); return; }
  switch (t.id) {
    case 'openWizard': wiz = { step: 0, draft: structuredClone(profile) }; render(); window.scrollTo(0, 0); return;
    case 'wizCancel': wiz = null; render(); return;
    case 'wizPrev': STEPS[wiz.step].read(wiz.draft); wiz.step--; render(); window.scrollTo(0, 0); return;
    case 'addOther': {
      const box = $('#others');
      box.insertAdjacentHTML('beforeend', otherRow({}, box.children.length + Date.now() % 1000));
      return;
    }
    case 'wizNext': {
      const err = STEPS[wiz.step].validate?.();
      if (err) return toast(err, true);
      STEPS[wiz.step].read(wiz.draft);
      if (wiz.step < STEPS.length - 1) { wiz.step++; render(); window.scrollTo(0, 0); return; }
      profile = { ...wiz.draft, onboarded: true, planStart: ymd(startOfWeek(new Date())) };
      save('profile', profile);
      wiz = null; tab = 'week'; location.hash = tab;
      render(); window.scrollTo(0, 0);
      toast('Plan recalculé selon tes réponses.');
      return;
    }
    case 'connect': {
      const apiKey = $('#apiKey').value.trim();
      if (!/^[A-Za-z0-9_-]{8,}$/.test(apiKey)) return toast('Clé API invalide : copie-la depuis intervals.icu.', true);
      t.disabled = true; t.textContent = 'Test en cours…';
      try {
        const { name: athleteName, hrMax } = await src.testKey(apiKey);
        src.setConfig({ apiKey, athleteName, hrMax });
        toast(`Connecté : ${athleteName}`);
        await doSync(true);
        if (!profile.onboarded) { wiz = { step: 0, draft: structuredClone(profile) }; render(); }
      } catch (err) { toast(err.message, true); render(); }
      break;
    }
    case 'demo': src.setCachedActivities(src.demoActivities()); tab = 'today'; render(); toast('Données de démo chargées.'); break;
    case 'sync': case 'syncBtn': await doSync(true); break;
    case 'disconnect': if (confirm('Déconnecter et effacer la clé de cet appareil ?')) { src.disconnect(); render(); } break;
    case 'ics': downloadIcs(planToIcs(plan, profile.reminderTime, hrMax(), profile)); break;
    case 'exportData': await exportData(); break;
  }
});

document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.id === 'ntfyEvening' && profile.ntfy && t.value) { profile.ntfy.evening = t.value; save('profile', profile); toast(`Rappel du soir à ${t.value}.`); scheduleNtfy(0); return; }
  if (t.id === 'importFile') { await importData(t.files?.[0]); t.value = ''; return; }
  if (t.id === 'upperStart') { if (profile.upper?.on && t.value) { profile.upper.start = t.value; save('profile', profile); toast(`Haut du corps à partir du ${fmtDay(t.value, false)}.`); render(); } return; }
  if (t.dataset.ex) {
    const st = (done[t.dataset.day] ||= {})[t.dataset.routine] ||= {};
    st[t.dataset.ex] = t.checked;
    save('done', done);
    refreshRoutine(t.closest('.routine'), t.dataset.day, t.dataset.routine); // mise à jour sur place, sans tout redessiner
    scheduleNtfy(); // rappel du soir annulé si la journée est faite
    return;
  }
  if (t.closest('#wizard')) return; // les réponses sont lues à la fin de chaque étape
  if (t.dataset.week) {
    profile.weekModes = { ...(profile.weekModes || {}), [t.dataset.week]: t.value };
    save('profile', profile);
    toast(t.value === 'normale' ? 'Semaine normale.' : 'Semaine allégée : le plan est recalculé.');
    render(); return;
  }
  if (t.dataset.checkin) {
    const day = ymd(new Date());
    (checkins[day] ||= {})[t.dataset.checkin] = Number(t.value);
    save('checkins', checkins); render(); return;
  }
  if (['vdotOverride', 'reminderTime'].includes(t.id)) {
    profile[t.id] = t.value;
  } else if (t.id === 'notifications') {
    if (t.checked) {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { t.checked = false; return toast('Notifications refusées par le navigateur.', true); }
    }
    profile.notifications = t.checked;
  } else return;
  save('profile', profile);
  if (t.id === 'notifications' || t.id === 'reminderTime') { writeReminderData(); setupBackgroundReminder(); }
  toast('Plan mis à jour.');
  render();
});

document.addEventListener('submit', (e) => e.preventDefault());

document.addEventListener('input', (e) => {
  if (e.target.dataset.checkin) e.target.previousElementSibling.textContent = e.target.value;
});

const STALE = 10 * 60e3; // synchro automatique si la dernière date de plus de 10 min
const isStale = () => { const { syncedAt, demo } = src.getCachedActivities(); return demo || Date.now() - (syncedAt || 0) > STALE; };

async function doSync(manual = false) {
  if (!src.isConnected() || syncing) return;
  const { demo } = src.getCachedActivities();
  const before = new Set(demo ? [] : (metrics?.runs || []).map((r) => r.id));
  try {
    syncing = true; syncLabel();
    const v = await src.sync();
    await src.syncDetails(v.items, isRun);
    syncing = false;
    render();
    const fresh = before.size ? metrics.runs.filter((r) => !before.has(r.id)) : [];
    if (fresh.length) {
      toast(fresh.length > 1 ? `${fresh.length} nouvelles courses : ton retour est sur « Aujourd'hui ».` : 'Nouvelle course : ton retour est sur « Aujourd\'hui ».');
      if (tab === 'today') window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (manual) toast(`À jour : ${v.items.filter(isRun).length} courses récupérées.`);
  } catch (err) {
    toast(err.message, true);
  } finally {
    syncing = false;
    syncLabel();
  }
}

// ---------- Rappels ----------
// Les données du rappel sont aussi rangées dans le cache, que le service worker sait lire :
// il peut ainsi notifier en arrière-plan, appli fermée (synchronisation périodique de Chrome sur Android).
const DATA_CACHE = 'coach-data';
async function dataGet(k) { try { const r = await (await caches.open(DATA_CACHE)).match(`./__data/${k}`); return r ? r.json() : null; } catch { return null; } }
async function dataPut(k, v) { try { await (await caches.open(DATA_CACHE)).put(`./__data/${k}`, new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })); } catch { /* pas de cache */ } }

/** Texte du rappel d'un jour, ou null s'il n'y a rien à faire. */
function reminderText(day) {
  const pending = day.routines.filter((r) => !routineEx(r, profile).every((x) => done[day.ymd]?.[r]?.[x]));
  const parts = [];
  if (day.session.type !== 'rest' && !runsOn(day.ymd).length) parts.push(`${day.session.title}${day.session.km ? ` (${day.session.km} km)` : ''}`);
  parts.push(...pending.map((r) => ROUTINES[r].name));
  if (day.rehab && parts.length) parts.push('note ta gêne');
  return parts.length ? parts.join(' · ') : null;
}

// ---------- Notifications ntfy ----------
const appUrl = () => location.origin + location.pathname;
const NO_REMIND = ['activation', 'post_run'];
const dayPlanned = (x) => !x.session.paused && !x.session.off && (x.session.km > 0 || x.routines.some((r) => !NO_REMIND.includes(r)));
const dayComplete = (x) => (x.session.km > 0 ? runsOn(x.ymd).length > 0 : true) && x.routines.filter((r) => !NO_REMIND.includes(r)).every((r) => routineDone(x.ymd, r));
let ntfyTimer = null, ntfyBusy = false;

function scheduleNtfy(delay = 1500) {
  if (!profile.ntfy?.topic) return;
  clearTimeout(ntfyTimer);
  ntfyTimer = setTimeout(runNtfy, delay);
}

async function runNtfy() {
  if (ntfyBusy) return scheduleNtfy(3000);
  const N = profile.ntfy;
  if (!N?.topic || !plan || !navigator.onLine) return;
  ntfyBusy = true;
  try {
    const now = new Date(), today = ymd(now);
    const days = allDays().filter((x) => x.ymd >= today).slice(0, 4).map((x) => ({ ymd: x.ymd, planned: dayPlanned(x), complete: dayComplete(x) }));
    const want = N.on ? desiredSchedule(days, now, profile.reminderTime || '07:30', N.evening || '19:00') : [];
    const res = await syncSchedule(N.topic, want, load('ntfySched', {}), now, appUrl());
    save('ntfySched', res.stored);
    N.lastSync = Date.now();
    N.lastError = res.error || null;
    save('profile', profile);
    const el = $('#ntfyState');
    if (el) el.textContent = ntfyStateTxt();
  } finally { ntfyBusy = false; }
}

function ntfyStateTxt() {
  const N = profile.ntfy;
  if (!N?.on) return '';
  if (N.lastError) return `⚠️ Dernier envoi raté (${N.lastError}). Nouvel essai à la prochaine ouverture, avec du réseau.`;
  const next = Object.entries(load('ntfySched', {})).filter(([seq, x]) => seq !== 'absent' && x.at > Date.now()).sort((a, b) => a[1].at - b[1].at)[0];
  if (!next) return N.lastSync ? 'Aucun rappel à programmer pour les 3 prochains jours.' : 'Programmation en cours…';
  const d = new Date(next[1].at);
  const k = Math.round((new Date(ymd(d) + 'T12:00') - new Date(ymd(new Date()) + 'T12:00')) / 864e5);
  const when = k === 0 ? 'aujourd\'hui' : k === 1 ? 'demain' : d.toLocaleDateString('fr-FR', { weekday: 'long' });
  return `✔ Prochain rappel : ${when} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.`;
}

function ntfyBlock() {
  const N = profile.ntfy;
  if (!N?.on) return `<div class="ntfy">
    <p class="small"><b>🔔 Notifications fiables avec ntfy</b> (appli Android gratuite) : ton rappel arrive à l'heure, appli fermée, et un 2e rappel le soir si ta journée n'est pas cochée.</p>
    <ol class="small"><li>Installe <b>ntfy</b> depuis le Play Store (ou F-Droid).</li><li>Touche « Activer » ci-dessous, puis « S'abonner dans ntfy ».</li><li>Envoie-toi un test.</li></ol>
    <button data-ntfy="on">Activer les notifications ntfy</button></div>`;
  const link = `ntfy://ntfy.sh/${encodeURIComponent(N.topic)}?display=Coach+Running`;
  return `<div class="ntfy">
    <p class="small"><b>🔔 Notifications ntfy activées</b> : le matin à l'heure ci-dessus, et le soir si ta journée n'est pas cochée (le rappel du soir est annulé dès que c'est fait).</p>
    <label>Rappel du soir <input type="time" id="ntfyEvening" value="${h(N.evening || '19:00')}"></label>
    <div class="row"><a class="btn" href="${h(link)}">📲 S'abonner dans ntfy</a><button class="ghost small" data-ntfy="test">Envoyer un test</button><button class="ghost small" data-ntfy="copy">Copier le sujet</button></div>
    <p class="small muted" id="ntfyState">${h(ntfyStateTxt())}</p>
    <p class="small muted">Dans ntfy, ouvre le sujet « Coach Running » et active la <b>livraison instantanée</b> : sinon Android peut retarder les rappels. Les textes ne disent rien de ta santé. Ton sujet (${h(N.topic)}) sert de mot de passe : ne le partage pas. Les rappels sont programmés 3 jours à l'avance au plus : ouvre l'appli au moins tous les 3 jours, sinon ntfy t'enverra un dernier rappel pour te le dire.</p>
    <button class="ghost small" data-ntfy="off">Désactiver</button></div>`;
}

async function ntfyAction(a) {
  const N = profile.ntfy;
  if (a === 'on') {
    profile.ntfy = { evening: '19:00', ...(N || {}), on: true, topic: N?.topic || newTopic() };
    profile.notifications = false; // une seule source de rappels, pas de doublons
    save('profile', profile);
    writeReminderData(); setupBackgroundReminder();
    toast('Activé. Touche maintenant « S\'abonner dans ntfy ».');
    render(); scheduleNtfy(0);
  } else if (a === 'off' && N) {
    N.on = false; save('profile', profile);
    await runNtfy(); // annule les rappels déjà programmés
    toast('Notifications ntfy désactivées, rappels programmés annulés.');
    render();
  } else if (a === 'test' && N?.topic) {
    try { await sendTest(N.topic, appUrl()); toast('Test envoyé : il doit arriver dans ntfy d\'ici quelques secondes.'); }
    catch (e) { toast('Envoi impossible : ' + e.message + '. Vérifie ta connexion.', true); }
  } else if (a === 'copy' && N?.topic) {
    try { await navigator.clipboard.writeText(N.topic); toast('Sujet copié : dans ntfy, « + » puis colle-le.'); } catch { toast(N.topic); }
  }
}

let lastReminderData = '';
function writeReminderData() {
  if (!('caches' in window) || !plan) return;
  const today = ymd(new Date());
  const days = {};
  for (const d of allDays().filter((x) => x.ymd >= today).slice(0, 14)) { const t = reminderText(d); if (t) days[d.ymd] = t; }
  const data = { enabled: !!profile.notifications && !profile.ntfy?.on, time: profile.reminderTime || '07:30', days };
  const str = JSON.stringify(data);
  if (str === lastReminderData) return;
  lastReminderData = str;
  dataPut('reminders', data);
}

let bgState = '';
const BG_TXT = {
  on: '✔ Rappel en arrière-plan activé : il peut arriver même appli fermée. C\'est Chrome qui choisit le moment (au mieux toutes les 12 h environ), donc pas forcément à l\'heure pile, et certains jours il peut manquer.',
  denied: 'Rappel en arrière-plan non autorisé par Chrome. Il faut que l\'appli soit installée sur l\'écran d\'accueil et ouverte régulièrement ; Chrome l\'autorise ensuite de lui-même.',
  unsupported: 'Ce navigateur ne permet pas de réveiller l\'appli en arrière-plan (seul Chrome sur Android le fait) : le rappel n\'arrive que quand l\'appli est ouverte.',
};
async function setupBackgroundReminder() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (!reg) return;
    if (!('periodicSync' in reg)) bgState = 'unsupported';
    else if (!profile.notifications || Notification.permission !== 'granted') { await reg.periodicSync.unregister('daily-reminder').catch(() => {}); bgState = ''; }
    else {
      const st = await navigator.permissions?.query({ name: 'periodic-background-sync' }).catch(() => null);
      if (st && st.state !== 'granted') bgState = 'denied';
      else { await reg.periodicSync.register('daily-reminder', { minInterval: 4 * 3600e3 }); bgState = 'on'; }
    }
  } catch { bgState = 'denied'; }
  const el = $('#bgState');
  if (el) el.textContent = BG_TXT[bgState] || '';
}

async function checkReminder() {
  writeReminderData();
  if (profile.ntfy?.on || !profile.notifications || Notification.permission !== 'granted') return;
  const now = new Date();
  const today = ymd(now);
  const [hh, mm] = profile.reminderTime.split(':').map(Number);
  if (now.getHours() * 60 + now.getMinutes() < hh * 60 + mm) return;
  if (load('lastNotified') === today || (await dataGet('notified')) === today) return;
  const day = allDays().find((d) => d.ymd === today);
  const body = day && reminderText(day);
  if (!body) return;
  save('lastNotified', today);
  await dataPut('notified', today);
  const reg = await navigator.serviceWorker?.ready;
  const opts = { body, icon: 'icon.svg', tag: 'daily' };
  reg ? reg.showNotification('Au programme aujourd\'hui', opts) : new Notification('Au programme aujourd\'hui', opts);
}

// ---------- Démarrage ----------
(async function init() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  render();
  const { syncedAt, demo } = src.getCachedActivities();
  if (src.isConnected() && !demo && Date.now() - syncedAt > STALE) doSync();
  checkReminder();
  setupBackgroundReminder();
  setInterval(checkReminder, 60e3);
  setInterval(syncLabel, 30e3);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    render(); checkReminder();
    if (src.isConnected() && isStale()) doSync();
  });
})();
