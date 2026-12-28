// « Pas de zéro » et rappels ntfy : logique pure, sans réseau (fetch simulé). Données fictives.
import assert from 'node:assert/strict';
import { shortDose, painExcuse, missedOn, ledger, newDebts } from '../js/discipline.js';
import { newTopic, desiredSchedule, syncSchedule } from '../js/push.js';
import { analyze, buildPlan } from '../js/plan.js';
import { demoActivities } from '../js/demo.js';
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

// ntfy : sujet, programme, synchro
const t1 = newTopic(), t2 = newTopic();
ok(/^coach-[a-z2-9]{22}$/.test(t1) && t1 !== t2, 'sujet aléatoire');
const now = new Date('2027-01-11T08:00');
const plan = [{ ymd: '2027-01-11', planned: true, complete: false }, { ymd: '2027-01-12', planned: false }, { ymd: '2027-01-13', planned: true, complete: false }, { ymd: '2027-01-14', planned: true, complete: false }];
let want = desiredSchedule(plan, now, '07:30', '19:00');
eq(want.map((w) => w.seq), ['s-20270111', 'm-20270113', 's-20270113', 'm-20270114', 'absent'], 'matin passé sauté, jour sans rien sauté, au-delà de 3 jours exclu');
ok(!want.some((w) => w.seq === 's-20270114'), 's-14 à 19h > 3 jours');
eq(desiredSchedule([{ ymd: '2027-01-11', planned: true, complete: true }], now, '07:30', '19:00').map((w) => w.seq), ['absent'], 'journée faite : pas de rappel du soir');
eq(desiredSchedule([{ ymd: '2027-01-11', planned: true, complete: false }], now, '20:00', '19:00').map((w) => w.seq), ['m-20270111', 'absent'], 'soir avant le matin : ignoré');

const calls = [];
const fake = (fail) => async (url, o) => { assert.ok(!o.headers, 'requête simple, sans en-tête'); calls.push([o.method, url, o.body && JSON.parse(o.body)]); return { ok: !fail, status: fail ? 500 : 200 }; };
let r = await syncSchedule('coach-x', want, {}, now, 'https://app', fake());
ok(r.sent === 5 && r.deleted === 0 && !r.error, 'premier envoi');
const b = calls[0][2];
ok(b.topic === 'coach-x' && b.sequence_id === 's-20270111' && b.delay === String(new Date('2027-01-11T19:00').getTime() / 1000), 'corps ntfy');
ok(!/sciat|douleur|gêne|genou/i.test(JSON.stringify(calls)), 'aucun mot de santé envoyé');
calls.length = 0;
r = await syncSchedule('coach-x', want, r.stored, now, 'https://app', fake());
ok(r.sent === 0 && r.deleted === 0 && calls.length === 0, 'rien de changé : aucun appel');
const want2 = desiredSchedule([{ ...plan[0], complete: true }, ...plan.slice(1)], now, '07:30', '19:00');
r = await syncSchedule('coach-x', want2, r.stored, now, 'https://app', fake());
ok(r.deleted === 1 && calls[0][0] === 'GET' && calls[0][1] === 'https://ntfy.sh/coach-x/s-20270111/delete', 'soir annulé quand c\'est fait');
calls.length = 0;
r = await syncSchedule('coach-x', desiredSchedule(plan, now, '07:45', '19:00'), r.stored, now, 'https://app', fake());
ok(r.sent === 3 && calls.every((c) => c[0] === 'POST'), 'heure changée : matins + soir republiés, même identifiant');
const later = new Date(now.getTime() + 2 * 3600e3);
calls.length = 0;
r = await syncSchedule('coach-x', desiredSchedule(plan, later, '07:45', '19:00'), r.stored, later, 'https://app', fake());
ok(calls.length === 0, '« absent » pas repoussé toutes les 2 h');
const fail = await syncSchedule('coach-x', want, {}, now, 'https://app', fake(true));
ok(fail.error && Object.keys(fail.stored).length === 0, 'échec réseau : rien mémorisé, nouvel essai plus tard');
const off = await syncSchedule('coach-x', [], r.stored, later, 'https://app', fake());
ok(Object.keys(off.stored).length === 0, 'désactivé : tout annulé');
const gone = await syncSchedule('coach-x', [], { 'm-20270101': { at: now.getTime() - 1 } }, now, 'https://app', fake());
ok(gone.deleted === 0, 'rappels déjà délivrés oubliés sans appel');

// Agenda : une alerte le matin et une le soir par jour prévu (le soir seulement s'il est après le matin)
const pr = { goal: '10k', days: [1, 3, 6], longDay: 6, onboarded: true, otherSports: [], weekModes: {}, currentWeeklyKm: 20 };
const ip = buildPlan(pr, analyze(demoActivities().items), {});
const cnt = (t, re) => (t.match(re) || []).length;
const ics1 = planToIcs(ip, '07:30', null, pr, '19:00');
ok(cnt(ics1, /BEGIN:VALARM/g) === 2 * cnt(ics1, /BEGIN:VEVENT/g) && ics1.includes('TRIGGER;RELATED=START:PT690M'), 'agenda : 2 alertes');
const ics2 = planToIcs(ip, '20:00', null, pr, '19:00');
ok(cnt(ics2, /BEGIN:VALARM/g) === cnt(ics2, /BEGIN:VEVENT/g), 'agenda : soir avant matin ignoré');
ok(planToIcs(ip, '07:30', null, pr).includes('PT690M'), 'agenda : soir par défaut 19 h');

console.log(`Discipline et ntfy OK (${n} vérifications)`);
