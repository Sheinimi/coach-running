import * as src from './intervals.js';
import { analyze, buildPlan, GOALS, DAY_NAMES, ymd, isRun, sportLabel, WEEK_MODES, PROGRESSION } from './plan.js';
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
let checkins = load('checkins', {});
let done = load('done', {});
let feelings = load('feelings', {});
let exLevels = load('exLevels', {}); // niveau choisi par exercice : -1 facile, 0 normal, 1 plus dur
let planSnap = load('planSnap', {}); // séance prévue, figée le jour même, pour juger après coup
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
    <div class="row between"><h3>${title}</h3><span class="score ${lvl}">${fb.score}/10</span></div>
    <p><b>${h(fb.verdict)}</b></p>
    <ul class="fb">${fb.good.map((x) => `<li class="ok">✔ ${h(x)}</li>`).join('')}${fb.warn.map((x) => `<li class="ko">⚠️ ${h(x)}</li>`).join('')}</ul>
    ${fb.advice.length ? `<div class="advice">${fb.advice.map((x) => `<p>💡 ${h(x)}</p>`).join('')}</div>` : ''}
    ${fb.raw?.length ? `<details class="raw" data-k="raw:${date}"><summary>Données des tours (${fb.raw.length})</summary>
      <table><tr><th></th><th>Durée</th><th>Dist.</th><th>Allure</th><th>D+</th><th>FC</th><th>Type</th></tr>
      ${fb.raw.map((x) => `<tr class="${fb.used.includes(x) ? 'used' : ''}"><td>${fb.used.includes(x) ? '🔥' : ''}</td><td>${Math.round(x.time)} s</td><td>${Math.round(x.dist)} m</td><td>${x.speed ? fmtPace(1000 / x.speed) : '–'}</td><td>${Math.round(x.elev || 0)}</td><td>${x.hr ? Math.round(x.hr) : '–'}</td><td>${h(x.type || '–')}</td></tr>`).join('')}
      </table><p class="small muted">🔥 = tours comptés comme efforts.</p></details>` : ''}
    <p class="small muted">Ton ressenti :</p>
    <div class="feel">${Object.entries(FEELINGS).map(([n, l]) => `<button class="ghost small ${feelings[date] === Number(n) ? 'on' : ''}" data-feel="${date}|${n}">${l}</button>`).join('')}</div>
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
    <p>${h(x.how)}</p>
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
      <p class="when">🕒 ${h(r.when)}</p>
      <ul class="exlist">
        ${exs.map((e) => {
          const x = exVar(e);
          return `<li>
            <label class="check">
              <input type="checkbox" data-day="${day.ymd}" data-routine="${rid}" data-ex="${e}" ${state[e] ? 'checked' : ''}>
              <span><b>${h(x.name)}</b> <em>${h(x.dose)}</em></span>
            </label>
            <details class="howto" data-k="h:${day.ymd}:${rid}:${e}"><summary>Comment faire</summary>${exoBody(e)}</details>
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
    ${st.maxPain >= 5 ? '<p class="small">Si la douleur irradie sous le genou, s\'accompagne d\'engourdissement, de perte de force ou ne diminue pas en quelques jours, consulte un médecin ou un kiné.</p>' : ''}
  </div>`;
}

function checkinCard(date) {
  const c = checkins[date] || {};
  const slider = (key, label, max) => `
    <label class="slider">${label} <output>${c[key] ?? 0}</output>/${max}
      <input type="range" min="0" max="${max}" value="${c[key] ?? 0}" data-checkin="${key}">
    </label>`;
  return `<section class="card">
    <h3>Comment tu te sens aujourd'hui ?</h3>
    ${profile.itb ? slider('itb', 'Douleur genou externe (essuie-glace)', 10) : ''}
    ${profile.sciatique ? slider('sciatique', 'Douleur sciatique', 10) : ''}
    ${slider('fatigue', 'Fatigue', 5)}
    <p class="small muted">Le plan s'adapte : douleur ≥ 3 → moins d'intensité ; ≥ 5 → mode protection.</p>
  </section>`;
}

function renderToday() {
  const today = ymd(new Date());
  const days = allDays();
  const idx = days.findIndex((d) => d.ymd === today);
  const day = days[idx];
  const tomorrow = days[idx + 1];
  const week = plan.weeks[0];
  return `
    ${!profile.onboarded ? '<div class="banner info"><b>Personnalise ton plan</b><p class="small">Réponds à quelques questions (volume habituel, vrais records, autres sports…) pour un plan à ta mesure.</p><button id="openWizard">Répondre au questionnaire</button></div>' : ''}
    ${statusBanner()}
    <section class="card">
      <div class="row between"><h2>${DAY_NAMES[(new Date().getDay() + 6) % 7]} ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</h2>
      <span class="pill">${h(week.phase)}${week.deload ? ' · allègement' : ''}</span></div>
      ${sessionCard(day, true)}
      ${day.session.pace ? `<p class="small muted">Allure cible : <b>${fmtPace(day.session.pace)}/km</b></p>` : ''}
      ${weekModeSelect(week)}
    </section>
    ${runsOn(today).length ? feedbackCard(today, day.session) : lastFeedback(today)}
    <section class="card">
      <h3>Renfo & mobilité du jour</h3>
      ${day.routines.length ? day.routines.map((r) => routineBlock(day, r)).join('') : '<p class="muted">Rien de prévu aujourd\'hui.</p>'}
    </section>
    ${checkinCard(today)}
    ${tomorrow ? `<section class="card"><h3>Demain</h3>${sessionCard(tomorrow)}<p class="small muted">${tomorrow.routines.map((r) => ROUTINES[r].icon + ' ' + ROUTINES[r].name).join(' · ')}</p></section>` : ''}
  `;
}

function lastFeedback(today) {
  const y = ymd(new Date(Date.now() - 864e5));
  return runsOn(y).length ? feedbackCard(y, allDays().find((d) => d.ymd === y)?.session, 'Ta séance d\'hier') : '';
}

function renderWeek() {
  const today = ymd(new Date());
  return `${statusBanner()}` + plan.weeks.map((w, i) => {
    const doneKm = w.days.reduce((s, d) => s + runsOn(d.ymd).reduce((t, r) => t + r.distance / 1000, 0), 0);
    return `
    <details class="card week" data-k="wk:${ymd(w.start)}" ${i < 2 ? 'open' : ''}>
      <summary>
        <div><b>Semaine du ${w.start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</b>
        <div class="small muted">${h(PHASE_TXT[w.phase])}${w.deload ? ' · semaine d\'allègement' : ''}</div></div>
        <span class="km">${i === 0 ? `${doneKm.toFixed(0)} / ` : ''}${w.targetKm} km</span>
      </summary>
      ${weekModeSelect(w)}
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

function weekModeSelect(w) {
  return `<label class="weekmode">Semaine ${w === plan.weeks[0] ? 'en cours' : ''} chargée ailleurs (travail, autres sports, fatigue) ?
    <select data-week="${ymd(w.start)}">${Object.entries(WEEK_MODES).map(([k, m]) => `<option value="${k}" ${w.mode === k ? 'selected' : ''}>${m.label}${k === 'allegee' ? ' (−25 %, 1 séance dure max)' : k === 'chargee' ? ' (−50 %, que de l\'endurance)' : ''}</option>`).join('')}</select></label>`;
}

function renderExercises() {
  const used = new Set(Object.values(ROUTINES).flatMap((r) => r.ex));
  const extra = Object.keys(EXERCISES).filter((e) => !used.has(e));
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
    ${Object.entries(ROUTINES).map(([id, r]) => `<section class="card"><h3>${r.icon} ${h(r.name)} <small class="muted">${r.duration}</small></h3><p class="when">🕒 ${h(r.when)}</p>${list(r.ex)}</section>`).join('')}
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
    <section class="card">
      <h3>Volume hebdomadaire (km)</h3>
      <div class="bars" role="img" aria-label="Kilomètres par semaine sur 12 semaines">
        ${w.map((x) => `<div class="bar ${x.current ? 'current' : ''}" title="Semaine du ${x.start.toLocaleDateString('fr-FR')} : ${x.km.toFixed(1)} km, ${x.count} sorties">
          <span class="val">${x.km >= 1 ? Math.round(x.km) : ''}</span>
          <div class="fill" style="height:${(x.km / max) * 100}%"></div>
          <span class="lbl">${x.start.getDate()}/${x.start.getMonth() + 1}</span></div>`).join('')}
      </div>
      <p class="small muted">La dernière barre est la semaine en cours.</p>
    </section>
    <section class="card grid2">
      <div class="stat"><span>Moyenne 4 sem.</span><b>${metrics.avg4.toFixed(1)} km</b></div>
      <div class="stat"><span>Sorties / sem.</span><b>${metrics.runsPerWeek.toFixed(1)}</b></div>
      <div class="stat"><span>Plus longue (28 j)</span><b>${metrics.longest.toFixed(1)} km</b></div>
      <div class="stat"><span>Autres sports (28 j)</span><b>${metrics.otherHours28.toFixed(1)} h</b></div>
      <div class="stat"><span>${useLoad ? 'Charge totale' : 'Volume'} 7 j vs moyenne</span><b>${acwrTxt}</b><small>${acwrState}</small></div>
    </section>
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
    <section class="card">
      <h3>Réglage avancé</h3>
      <label>VDOT manuel (prioritaire sur tes records et tes entraînements) <input id="vdotOverride" type="number" step="0.5" min="25" max="85" value="${h(profile.vdotOverride)}"></label>
    </section>
    <section class="card">
      <h3>Rappels</h3>
      <label>Heure du rappel <input type="time" id="reminderTime" value="${h(profile.reminderTime)}"></label>
      <label class="check"><input type="checkbox" id="notifications" ${profile.notifications ? 'checked' : ''}> Notifications de l'appli (quand elle est ouverte ou installée)</label>
      <button id="ics">📅 Exporter le plan vers mon agenda (.ics)</button>
      <p class="small muted">Le plus fiable : importe le fichier .ics dans Google Agenda ou Apple Calendrier, chaque jour aura un rappel à l'heure choisie. Ré-exporte après un changement de plan (les anciens événements sont remplacés).</p>
    </section>`;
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
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.tab || t.dataset.go) { tab = t.dataset.tab || t.dataset.go; location.hash = tab; render(); window.scrollTo(0, 0); return; }
  if (t.dataset.all) {
    const [day, rid] = t.dataset.all.split('|');
    const st = (done[day] ||= {})[rid] ||= {};
    const exs = routineEx(rid, profile);
    const all = exs.every((x) => st[x]);
    exs.forEach((x) => (st[x] = !all));
    save('done', done);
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
    const open = [...document.querySelectorAll('details[open]')].map((d) => d.querySelector('summary')?.textContent);
    render();
    document.querySelectorAll('details').forEach((d) => { if (open.includes(d.querySelector('summary')?.textContent)) d.open = true; });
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
      profile = { ...wiz.draft, onboarded: true };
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
    case 'sync': await doSync(true); break;
    case 'disconnect': if (confirm('Déconnecter et effacer la clé de cet appareil ?')) { src.disconnect(); render(); } break;
    case 'ics': downloadIcs(planToIcs(plan, profile.reminderTime, hrMax(), profile)); break;
  }
});

document.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.ex) {
    const st = (done[t.dataset.day] ||= {})[t.dataset.routine] ||= {};
    st[t.dataset.ex] = t.checked;
    save('done', done);
    refreshRoutine(t.closest('.routine'), t.dataset.day, t.dataset.routine); // mise à jour sur place, sans tout redessiner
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
  toast('Plan mis à jour.');
  render();
});

document.addEventListener('submit', (e) => e.preventDefault());

document.addEventListener('input', (e) => {
  if (e.target.dataset.checkin) e.target.previousElementSibling.textContent = e.target.value;
});

async function doSync(manual = false) {
  if (!src.isConnected()) return;
  try {
    $('#syncing').hidden = false;
    const v = await src.sync();
    await src.syncDetails(v.items, isRun);
    if (manual) toast(`${v.items.filter(isRun).length} courses récupérées.`);
    render();
  } catch (err) {
    toast(err.message, true);
  } finally {
    $('#syncing').hidden = true;
  }
}

// ---------- Rappels ----------
async function checkReminder() {
  if (!profile.notifications || Notification.permission !== 'granted') return;
  const now = new Date();
  const today = ymd(now);
  const [hh, mm] = profile.reminderTime.split(':').map(Number);
  if (now.getHours() * 60 + now.getMinutes() < hh * 60 + mm) return;
  if (load('lastNotified') === today) return;
  const day = allDays().find((d) => d.ymd === today);
  if (!day) return;
  const pending = day.routines.filter((r) => !routineEx(r, profile).every((x) => done[today]?.[r]?.[x]));
  const ranToday = runsOn(today).length > 0;
  if (day.session.type === 'rest' && !pending.length) return;
  const parts = [];
  if (day.session.type !== 'rest' && !ranToday) parts.push(`${day.session.title}${day.session.km ? ` (${day.session.km} km)` : ''}`);
  parts.push(...pending.map((r) => ROUTINES[r].name));
  if (!parts.length) return;
  save('lastNotified', today);
  const reg = await navigator.serviceWorker?.ready;
  const opts = { body: parts.join(' · '), icon: 'icon.svg', tag: 'daily' };
  reg ? reg.showNotification('Au programme aujourd\'hui', opts) : new Notification('Au programme aujourd\'hui', opts);
}

// ---------- Démarrage ----------
(async function init() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  render();
  const { syncedAt, demo } = src.getCachedActivities();
  if (src.isConnected() && !demo && Date.now() - syncedAt > 3600e3) doSync();
  checkReminder();
  setInterval(checkReminder, 60e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { render(); checkReminder(); } });
})();
