// « Pas de zéro » et alertes de l'agenda : logique pure. Données fictives.
import assert from 'node:assert/strict';
import { shortDose, painExcuse, missedOn, ledger, newDebts } from '../js/discipline.js';
import { analyze, buildPlan } from '../js/plan.js';
import { demoActivities } from './demo.mjs';
import { planToIcs } from '../js/ics.js';

let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepEqual(a, b, m); n++; };

// Doses courtes
eq(shortDose('3 × 8-12'), '1 × 8-12');
eq(shortDose('3 séries de 5 × 10 s'), '1 série de 5 × 10 s');
eq(shortDose('30 s'), '30 s');
eq(shortDose(undefined), '');

// Excuses
ok(painExcuse({ '2027-01-04': { sciatique: 4 } }, '2027-01-04'), 'Gênante excuse');
ok(painExcuse({ '2027-01-03': { itb: 6 } }, '2027-01-04'), 'la veille excuse');
ok(painExcuse({ '2027-01-04': { sciatique: 0, irr: 2 } }, '2027-01-04'), 'sous le genou excuse');
ok(!painExcuse({ '2027-01-04': { sciatique: 2, irr: 1 } }, '2027-01-04'), 'Légère n\'excuse pas');
ok(!painExcuse(undefined, '2027-01-04'));

const ex = ['push', 'pull'];
const snap = { km: 5, r: { haut_a: ex, mobilite: ['x'] }, debt: [] };
const ctx = (o = {}) => ({ done: {}, ranKm: {}, checkins: {}, skips: {}, ...o });
eq(missedOn('2027-01-04', snap, ctx()), ['course', 'haut_a'], 'tout séché ; mobilité non comptée');
eq(missedOn('2027-01-04', snap, ctx({ ranKm: { '2027-01-04': 5.2 }, done: { '2027-01-04': { haut_a: { push: true, pull: true } } } })), [], 'tout fait');
eq(missedOn('2027-01-04', snap, ctx({ done: { '2027-01-04': { haut_a: { push: true } } }, ranKm: { '2027-01-04': 3 } })), ['haut_a'], 'à moitié = séché');
eq(missedOn('2027-01-04', snap, ctx({ skips: { '2027-01-04': { mode: 'skip', reason: 'malade' } } })), [], 'malade : rien');
eq(missedOn('2027-01-04', snap, ctx({ checkins: { '2027-01-04': { sciatique: 4 } } })), [], 'gêne : rien');
eq(missedOn('2027-01-04', { ...snap, paused: true }, ctx()), [], 'pause : rien');
eq(missedOn('2027-01-04', { km: 0, r: {} }, ctx({ skips: { '2027-01-04': { mode: 'skip', sechee: true } } })), ['séance'], 'je sèche compte');
eq(missedOn('2027-01-04', undefined, ctx()), [], 'ancien jour sans relevé');

// Compteur : lundi 2027-01-11 ; semaines du 28/12 et du 04/01 complètes
const snaps = {};
for (let i = 0; i < 14; i++) { const d = new Date('2026-12-28T12:00'); d.setDate(d.getDate() + i); snaps[d.toISOString().slice(0, 10)] = { km: i % 2 ? 0 : 4, r: {} }; }
const ran = Object.fromEntries(Object.entries(snaps).filter(([, s]) => s.km).map(([d]) => [d, 4]));
eq(ledger(snaps, ctx({ ranKm: ran }), '2027-01-11', '2026-12-28'), { monthMissed: 0, streak: 2 });
const ran2 = { ...ran }; delete ran2['2027-01-05'] ; delete ran2['2027-01-04'];
const L = ledger(snaps, ctx({ ranKm: ran2 }), '2027-01-11', '2026-12-28');
ok(L.streak === 0, 'semaine dernière ratée → série à 0');
ok(L.monthMissed === 1, 'seul le 4 janvier (jour de course) compte : ' + L.monthMissed);
eq(ledger(snaps, ctx({ ranKm: ran }), '2027-01-11', '2027-01-05'), { monthMissed: 0, streak: 0 }, 'avant le départ du compteur : rien');
eq(ledger({}, ctx(), '2027-01-11', '2027-01-11'), { monthMissed: 0, streak: 0 }, 'profil neuf');

// Dette
const day = (ymd, routines = [], session = { km: 0 }) => ({ ymd, routines, session });
const days = [day('2027-01-11'), day('2027-01-12', ['haut_b']), day('2027-01-13'), day('2027-01-14'), day('2027-01-15')];
const s10 = { '2027-01-10': { km: 0, r: { haut_a: ex }, debt: [] } };
// 11 = veille de haut_b, 12 = haut_b, 13 = lendemain de haut_b → 14
eq(newDebts(s10, {}, days, ctx(), '2027-01-11', '2027-01-01'), { '2027-01-10': { rid: 'haut_a', to: '2027-01-14' } });
const free = [day('2027-01-10', ['haut_a']), day('2027-01-11'), day('2027-01-12'), day('2027-01-13', ['haut_b'])];
eq(newDebts(s10, {}, free, ctx(), '2027-01-11', '2027-01-01'), { '2027-01-10': { rid: 'haut_a', to: '2027-01-11' } }, 'revient le lendemain, la veille séchée ne bloque pas');
eq(newDebts(s10, {}, free, ctx({ skips: { '2027-01-10': { mode: 'skip', reason: 'douleur' } } }), '2027-01-11', '2027-01-01'), {}, 'douleur : pas de dette');
eq(newDebts({ '2027-01-10': { ...s10['2027-01-10'], debt: ['haut_a'] } }, {}, free, ctx(), '2027-01-11', '2027-01-01'), {}, 'une dette séchée ne revient pas');
eq(newDebts(s10, { '2027-01-10': { rid: 'haut_a', to: '2027-01-11' } }, free, ctx(), '2027-01-11', '2027-01-01'), {}, 'déjà en dette');
eq(newDebts(s10, { '2027-01-08': { rid: 'haut_b', to: '2027-01-12' } }, free, ctx(), '2027-01-11', '2027-01-01'), {}, 'une seule dette à la fois');
eq(newDebts(s10, {}, free, ctx(), '2027-01-11', '2027-01-11'), {}, 'avant le départ : rien');
eq(newDebts(s10, {}, [day('2027-01-11', [], { paused: true }), day('2027-01-12', [], { off: true })], ctx(), '2027-01-11', '2027-01-01'), {}, 'pause / off : pas de place');

// Agenda : une alerte le matin et une le soir par jour prévu (le soir seulement s'il est après le matin)
const pr = { goal: '10k', days: [1, 3, 6], longDay: 6, onboarded: true, otherSports: [], weekModes: {}, currentWeeklyKm: 20 };
const ip = buildPlan(pr, analyze(demoActivities().items), {});
const cnt = (t, re) => (t.match(re) || []).length;
const ics1 = planToIcs(ip, '07:30', null, pr, '19:00');
ok(cnt(ics1, /BEGIN:VALARM/g) === 2 * cnt(ics1, /BEGIN:VEVENT/g) && ics1.includes('TRIGGER;RELATED=START:PT690M'), 'agenda : 2 alertes');
const ics2 = planToIcs(ip, '20:00', null, pr, '19:00');
ok(cnt(ics2, /BEGIN:VALARM/g) === cnt(ics2, /BEGIN:VEVENT/g), 'agenda : soir avant matin ignoré');
ok(planToIcs(ip, '07:30', null, pr).includes('PT690M'), 'agenda : soir par défaut 19 h');

console.log(`Discipline et agenda OK (${n} vérifications)`);
