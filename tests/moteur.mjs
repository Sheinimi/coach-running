// Vérifications du moteur (sans navigateur), lancées par tests/fumee.mjs ou seules : node tests/moteur.mjs
// Reprise sciatique, haut du corps, lecture des doses. Sort en erreur au premier problème.
import { analyze, buildPlan, placeUpper } from '../js/plan.js';
import { routineEx, ROUTINES, EXERCISES } from '../js/exercises.js';
import { parseDose, buildPhases } from '../js/guide.js';
import { LADDERS } from '../js/upper.js';

let n = 0;
const ok = (cond, msg) => { n++; if (!cond) { console.error('ÉCHEC :', msg); process.exit(1); } };
const base = { goal: '10k', days: [1, 3, 6], longDay: 6, itb: true, sciatique: true, currentWeeklyKm: 20, otherSports: [], weekModes: {}, records: {}, planStart: '2026-12-14' };
const plan = (pr, t, runs = [], ck = {}) => { const today = new Date(t + 'T10:00'); return buildPlan({ ...base, ...pr }, analyze(runs, today), ck, today); };
const run = (d, min) => ({ id: d, type: 'Run', start_date_local: d + 'T08:00:00', distance: min * 150, moving_time: min * 60, elapsed_time: min * 60, name: 'Footing' });

// 1. Profils anciens et nouveaux : le plan se construit, toutes les routines existent.
for (const pr of [{}, { upper: undefined }, { upper: { on: true, start: '2027-01-01', freq: 2 } }, { upper: { on: true, start: '2027-01-01', freq: 3, steps: { push: { i: 99 } } } },
  { pauses: [{ from: '2026-12-18', to: '2027-01-07' }] }, { pauses: [{ kind: 'rehab', from: '2026-12-27', to: null, levels: [{ from: '2026-12-27', level: 1 }] }], upper: { on: true, start: '2026-12-28', freq: 3 } }]) {
  const p = plan(pr, '2026-12-28');
  ok(p.weeks.length >= 4, 'plan construit ' + JSON.stringify(pr));
  for (const d of p.weeks.flatMap((w) => w.days)) for (const r of d.routines) { ok(ROUTINES[r], 'routine inconnue ' + r); for (const e of routineEx(r, pr)) ok(EXERCISES[e], 'exercice inconnu ' + e); }
}

// 2. Haut du corps : jamais deux jours de suite, ni pendant une pause, ni avant la date de départ ; A et B présents.
for (const freq of [2, 3]) {
  const p = plan({ upper: { on: true, start: '2027-01-01', freq }, pauses: [{ from: '2027-01-18', to: '2027-01-24' }] }, '2026-12-28');
  const days = p.weeks.flatMap((w) => w.days);
  const up = days.filter((d) => d.routines.some((r) => r.startsWith('haut_')));
  ok(up.every((d) => d.ymd >= '2027-01-01'), 'pas avant la date de départ');
  ok(up.every((d) => !d.session.paused), 'pas pendant une pause');
  for (let i = 1; i < days.length; i++) ok(!(up.includes(days[i]) && up.includes(days[i - 1])), `pas deux jours de suite (${days[i].ymd}, ${freq}/sem)`);
  ok(up.some((d) => d.routines.includes('haut_a')) && up.some((d) => d.routines.includes('haut_b')), 'séances A et B');
  const full = p.weeks[2].days.filter((d) => up.includes(d)).length;
  ok(full === freq, `${freq} séances une semaine complète (trouvé ${full})`);
}
ok(placeUpper([], { upper: { on: false } }, new Date()).length === 0, 'désactivé : rien');

// 3. Progression par étapes : l'étape suit le profil, bornée à l'échelle.
ok(routineEx('haut_a', {})[0] === 'up_push_0', 'étape 1 par défaut');
ok(routineEx('haut_b', { upper: { steps: { push: { i: 3 } } } })[0] === 'up_push_3', 'étape choisie');
ok(routineEx('haut_b', { upper: { steps: { biceps: { i: 99 } } } })[2] === LADDERS.biceps.steps.at(-1).id, 'étape bornée');

// 4. Reprise sciatique : le palier ne monte qu'avec des footings bien tolérés.
const lv2 = { pauses: [{ kind: 'rehab', from: '2026-12-27', to: null, levels: [{ from: '2026-12-27', level: 2 }] }] };
const runs = [run('2026-12-27', 20), run('2026-12-29', 20)];
ok(plan(lv2, '2027-01-03', runs, {}).rehab.minutes === 20, 'sans relevé : pas de progression');
ok(plan(lv2, '2027-01-03', runs, { '2026-12-28': { sciatique: 2 }, '2026-12-30': { sciatique: 0 } }).rehab.minutes === 25, '2 footings tolérés : +5 min');
ok(plan(lv2, '2027-01-03', runs, { '2027-01-02': { sciatique: 6 } }).rehab.level === 1, 'gêne forte : niveau 1');

// 5. Doses lues par le mode guidé.
ok(parseDose('3 × 8-12').reps === '8-12', 'fourchette de répétitions');
ok(parseDose('3 × 15-20 s par côté').hold === 15, 'maintien chronométré');
ok(buildPhases('3 × 8-12', 60).filter((x) => x.kind === 'rest').every((x) => x.secs === 60), 'récupération 60 s');
for (const [id, x] of Object.entries(EXERCISES)) ok(x.name && x.dose && x.how, 'exercice complet ' + id);

console.log(`Moteur OK (${n} vérifications)`);

