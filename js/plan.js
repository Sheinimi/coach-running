// Analyse des données de course et génération d'un plan adaptatif.
import { vdotFrom, predictTime, paces, fmtPace, fmtTime } from './vdot.js';

export const GOALS = {
  none: { label: 'Forme générale', dist: 0, cap: 40, longCap: 16, taper: 0 },
  '5k': { label: '5 km', dist: 5000, cap: 45, longCap: 14, taper: 1 },
  '10k': { label: '10 km', dist: 10000, cap: 55, longCap: 17, taper: 1 },
  semi: { label: 'Semi-marathon', dist: 21097, cap: 65, longCap: 22, taper: 2 },
  marathon: { label: 'Marathon', dist: 42195, cap: 85, longCap: 32, taper: 3 },
  backyard: { label: 'Backyard ultra', dist: 6706, cap: 90, longCap: 40, taper: 2, loop: true },
};
export const LOOP_KM = 6.706;

export const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const DAY = 86400000;

export function startOfWeek(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const weekday = (d) => (d.getDay() + 6) % 7; // lundi = 0


export const isRun = (a) => ['Run', 'TrailRun', 'VirtualRun'].includes(a.sport_type || a.type);
const actDate = (a) => new Date(a.start_date_local.replace('Z', ''));

export const SPORT_LABELS = {
  Ride: 'Vélo', VirtualRide: 'Home trainer', GravelRide: 'Gravel', MountainBikeRide: 'VTT', EBikeRide: 'Vélo électrique',
  Swim: 'Natation', WeightTraining: 'Musculation', Workout: 'Entraînement', Walk: 'Marche', Hike: 'Randonnée',
  Yoga: 'Yoga', RockClimbing: 'Escalade', Soccer: 'Football', Tennis: 'Tennis', Rowing: 'Aviron', Crossfit: 'CrossFit',
};
export const sportLabel = (t) => SPORT_LABELS[t] || t || 'Autre sport';

/** Charge d'une activité : celle d'intervals.icu si dispo, sinon estimation à partir de la durée. */
const loadOf = (a) => (a.load != null ? a.load : ((a.moving_time || 0) / 3600) * (isRun(a) ? 60 : 45));

/** Convertit « 25:30 », « 1:52:10 », « 1h52 », « 52'30 » en secondes. */
export function parseTime(str) {
  if (!str) return null;
  const s = String(str).trim().toLowerCase().replace(/\s/g, '');
  let m = s.match(/^(\d+)h(\d{1,2})?(?:[:'](\d{1,2}))?$/);
  if (m) return +m[1] * 3600 + +(m[2] || 0) * 60 + +(m[3] || 0);
  m = s.match(/^(\d+)[:'](\d{1,2})(?:[:'"](\d{1,2}))?"?$/);
  if (m) return m[3] != null ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2];
  return null;
}

/** Métriques actuelles calculées à partir des activités (course + autres sports). */
export function analyze(activities, now = new Date()) {
  // Dédoublonnage (même sport, même minute de départ)
  const seen = new Set();
  const all = activities
    .filter((a) => a.start_date_local && a.type)
    .filter((a) => { const k = (a.sport_type || a.type) + a.start_date_local.slice(0, 16); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((a) => ({ ...a, date: actDate(a), load: loadOf(a) }));
  const runs = all.filter(isRun);
  const others = all.filter((a) => !isRun(a));
  const wk0 = startOfWeek(now);
  const weeks = [];
  for (let i = 11; i >= 0; i--) {
    const start = addDays(wk0, -7 * i);
    const end = addDays(start, 7);
    const inW = (a) => a.date >= start && a.date < end;
    const w = runs.filter(inW);
    const o = others.filter(inW);
    weeks.push({
      start, current: i === 0,
      km: w.reduce((s, r) => s + r.distance, 0) / 1000,
      count: w.length,
      otherHours: o.reduce((s, a) => s + (a.moving_time || 0), 0) / 3600,
      load: [...w, ...o].reduce((s, a) => s + a.load, 0),
    });
  }
  const full = weeks.slice(-5, -1); // 4 dernières semaines complètes
  const avg4 = full.reduce((s, w) => s + w.km, 0) / 4;
  const since = (list, days) => list.filter((r) => r.date > new Date(now - days * DAY) && r.date <= now);
  const km = (list) => list.reduce((s, r) => s + r.distance, 0) / 1000;
  const ld = (list) => list.reduce((s, r) => s + r.load, 0);
  const r28 = since(runs, 28);
  const acute = km(since(runs, 7));
  const chronic = km(r28) / 4;
  const loadAcute = ld(since(all, 7));
  const loadChronic = ld(since(all, 28)) / 4;
  const longest = r28.reduce((m, r) => Math.max(m, r.distance / 1000), 0);
  const maxWeekKm = Math.max(0, ...weeks.map((w) => w.km));

  // VDOT d'après les entraînements : 2e meilleure perf (la meilleure peut être un bug GPS).
  const cands = [];
  for (const r of since(runs, 56)) {
    if (r.distance < 3000 || !r.moving_time) continue;
    if ((r.total_elevation_gain || 0) / (r.distance / 1000) > 20) continue;
    const pace = r.moving_time / (r.distance / 1000);
    if (pace < 150) continue; // < 2'30/km : sûrement un vélo mal classé
    const v = vdotFrom(r.distance, r.moving_time);
    if (v > 20 && v < 80) cands.push({ v, r });
  }
  cands.sort((a, b) => b.v - a.v);
  const pick = cands.length >= 3 ? cands[1] : cands[0];

  return {
    weeks, avg4, acute, chronic, maxWeekKm,
    acwr: chronic > 0 ? acute / chronic : null,
    loadAcute, loadChronic, loadAcwr: loadChronic > 0 ? loadAcute / loadChronic : null,
    otherHours28: others.filter((a) => a.date > new Date(now - 28 * DAY)).reduce((s, a) => s + (a.moving_time || 0), 0) / 3600,
    longest, runsPerWeek: r28.length / 4,
    vdot: pick?.v || null, vdotSource: pick?.r || null,
    runs, others,
  };
}

/** VDOT retenu et explication : saisie manuelle > records déclarés > entraînements. */
export function resolveVdot(profile, metrics, now = new Date()) {
  if (Number(profile.vdotOverride)) return { vdot: Number(profile.vdotOverride), source: 'Valeur saisie manuellement.' };
  let best = null;
  for (const [k, r] of Object.entries(profile.records || {})) {
    const t = parseTime(r?.time);
    if (!t || !GOALS[k]?.dist) continue;
    const age = Math.max(0, now.getFullYear() - (Number(r.year) || now.getFullYear()));
    const v = vdotFrom(GOALS[k].dist, t) - Math.max(0, age - 1) * 1.5; // un record ancien compte moins
    if (!best || v > best.v) best = { v, k, r, age };
  }
  if (best) {
    return { vdot: best.v, source: `D'après ton record sur ${GOALS[best.k].label} (${best.r.time}${best.r.year ? `, ${best.r.year}` : ''})${best.age > 1 ? ', ajusté car ancien' : ''}.` };
  }
  if (metrics.vdot) {
    const r = metrics.vdotSource;
    return { vdot: metrics.vdot, source: `Estimé d'après tes entraînements (« ${r.name} » du ${r.date.toLocaleDateString('fr-FR')}). Renseigne tes records dans le questionnaire pour plus de justesse.` };
  }
  return { vdot: 35, source: 'Valeur par défaut : renseigne tes records dans le questionnaire.' };
}

/** État de forme : douleurs / fatigue récentes et charge aiguë/chronique (tous sports). */
export function assessStatus(profile, metrics, checkins, today) {
  const reasons = [];
  let maxPain = 0, maxFatigue = 0, irr = false;
  for (let i = 0; i < 3; i++) {
    const c = checkins[ymd(addDays(today, -i))];
    if (!c) continue;
    if (profile.itb) maxPain = Math.max(maxPain, c.itb || 0);
    if (profile.sciatique) maxPain = Math.max(maxPain, c.sciatique || 0);
    maxFatigue = Math.max(maxFatigue, c.fatigue || 0);
    if (profile.sciatique && c.irr === 2) irr = true;
  }
  let level = 'ok';
  if (irr) {
    level = 'protection';
    reasons.push('Gêne qui descend sous le genou ces 3 derniers jours : pas d\'intensité, volume réduit, priorité aux exercices doux.');
  } else if (maxPain >= 5) {
    level = 'protection';
    reasons.push(`Douleur ${maxPain}/10 ces 3 derniers jours : pas d'intensité, volume réduit, priorité aux exercices.`);
  } else if (maxPain >= 3) {
    level = 'prudence';
    reasons.push(`Douleur ${maxPain}/10 : une séance de qualité remplacée par de l'endurance.`);
  }
  if (maxFatigue >= 4) {
    if (level === 'ok') level = 'prudence';
    reasons.push(`Fatigue élevée (${maxFatigue}/5) : allègement de la semaine.`);
  }
  const feel = profile._feelings || {};
  const hardFeel = Object.entries(feel).filter(([d, v]) => v >= 4 && new Date(d + 'T00:00') > addDays(today, -10)).length;
  if (hardFeel >= 2) {
    if (level === 'ok') level = 'prudence';
    reasons.push(`${hardFeel} séances ressenties « trop dur » ces 10 derniers jours : l'intensité baisse un peu.`);
  }
  const useLoad = metrics.loadChronic > 20;
  const ratio = useLoad ? metrics.loadAcwr : metrics.chronic > 5 ? metrics.acwr : null;
  const what = useLoad ? 'Charge totale (tous sports)' : 'Volume de course';
  if (ratio > 1.5) {
    if (level === 'ok') level = 'prudence';
    reasons.push(`${what} des 7 derniers jours à ${Math.round(ratio * 100)} % de ta moyenne : forte hausse, la course est allégée.`);
  } else if (ratio > 1.3) {
    reasons.push(`${what} en hausse (${Math.round(ratio * 100)} % de ta moyenne) : reste sur les allures prévues.`);
  }
  return { level, reasons, maxPain, maxFatigue, irr };
}

function phaseFor(i, nWeeks, goal, hasRace) {
  if (!hasRace) return goal.dist ? 'développement' : 'foncier';
  const fromEnd = nWeeks - 1 - i;
  if (fromEnd < goal.taper) return 'affûtage';
  const nonTaper = nWeeks - goal.taper;
  const specLen = Math.min(6, Math.round(nonTaper * 0.35));
  const buildLen = Math.round((nonTaper - specLen) / 2);
  if (i >= nonTaper - specLen) return 'spécifique';
  if (i >= nonTaper - specLen - buildLen) return 'développement';
  return 'foncier';
}

const TAPER = { 1: [0.6], 2: [0.55, 0.75], 3: [0.45, 0.65, 0.85] };
export const PROGRESSION = {
  prudente: { rate: 0.05, label: 'Prudente (+5 %/semaine)' },
  standard: { rate: 0.08, label: 'Standard (+8 %/semaine)' },
  ambitieuse: { rate: 0.1, label: 'Ambitieuse (+10 %/semaine)' },
};
export const WEEK_MODES = {
  normale: { label: 'Normale', factor: 1, qMax: 9, long: 1 },
  allegee: { label: 'Allégée', factor: 0.75, qMax: 1, long: 0.85 },
  chargee: { label: 'Très chargée', factor: 0.5, qMax: 0, long: 0.7 },
};

const circ = (a, b) => Math.min(Math.abs(a - b), 7 - Math.abs(a - b));

function pickQualityDays(days, longDay, n, hard, medium) {
  const chosen = [];
  for (let k = 0; k < n; k++) {
    let best = null, bestScore = -Infinity;
    for (const d of days) {
      if (d === longDay || chosen.includes(d)) continue;
      const ref = [longDay, ...chosen].filter((x) => x != null);
      let score = ref.length ? Math.min(...ref.map((o) => circ(d, o))) : 3;
      if (longDay != null && (d + 1) % 7 === longDay) score -= 0.5;
      if (hard.has(d)) score -= 3; // pas de fractionné le jour d'une séance dure ailleurs
      if (hard.has((d + 6) % 7)) score -= 1.5; // ni le lendemain
      if (medium.has(d)) score -= 0.5;
      if (score > bestScore) { bestScore = score; best = d; }
    }
    if (best === null) break;
    chosen.push(best);
  }
  return chosen;
}

function qualitySession(phase, goalKey, n, weekIdx, P, racePace, profile, lvl) {
  const L = (low, mid, high) => (lvl === 0 ? low : lvl === 1 ? mid : high);
  const wuKm = (17 * 60) / P.E + (10 * 60) / P.E; // échauffement + retour au calme
  const kmOf = (workKm, recSec) => Math.round(wuKm + workKm + recSec / P.Eslow);
  const wu = 'Échauffement 15-20 min en endurance + gammes';
  const cd = 'retour au calme 10 min';
  const itbNote = profile.itb ? ' Essuie-glace : évite de forcer en descente et sur les routes en dévers.' : '';
  const raceLabel = GOALS[goalKey]?.label;
  if (phase === 'affûtage' && goalKey === 'backyard') {
    return { title: 'Boucle test', km: 9, pace: racePace, desc: `${wu}, puis 1 boucle de 6,7 km à ton rythme de course (${fmtPace(racePace)}/km, côtes en marchant), en testant ta tenue et ton ravitaillement du jour J.` };
  }
  if (phase === 'affûtage') {
    const r = L(3, 4, 5);
    return { title: 'Rappel d\'allure', km: kmOf(r, r * 90), pace: racePace, work: { kind: 'pace', zone: 'race', reps: r, dist: 1000, pace: racePace, rec: 90, recType: 'trot' }, desc: `${wu}, puis ${r} × 1 km à allure objectif (${fmtPace(racePace)}/km), récup 1'30 en trottinant, ${cd}. On garde le rythme sans se fatiguer.` };
  }
  if (phase === 'foncier') {
    if ((weekIdx + n) % 2 === 0) {
      const r = L(6, 8, 10);
      return { title: 'Fartlek', km: kmOf(r * (60 / P.T), r * 90), pace: P.T, work: { kind: 'effort', zone: 'T', reps: r, dur: 60, pace: P.T, rec: 90, recType: 'trot' }, desc: `${wu}, puis ${r} × (1' vite ~${fmtPace(P.T)}/km / 1'30 lent), ${cd}.${itbNote}` };
    }
    const r = L(6, 8, 10);
    return { title: 'Côtes courtes', km: kmOf(r * (30 / P.I), r * 60), pace: P.I, work: { kind: 'hill', zone: 'hill', reps: r, dur: 30, recType: 'descente' }, desc: `${wu}, puis ${r} × 30" en côte (pente modérée) en montée dynamique, retour en marchant/trottinant, ${cd}.${profile.itb ? ' Redescends très tranquillement : la descente irrite la bandelette.' : ''}` };
  }
  const reps = Math.min(L(2, 3, 4), 2 + Math.floor(weekIdx / 3));
  const len = L(8, 10, 10);
  const seuil = { title: 'Seuil', km: kmOf((reps * len * 60) / P.T, reps * 120), pace: P.T, work: { kind: 'pace', zone: 'T', reps, dur: len * 60, pace: P.T, rec: 120, recType: 'trot' }, desc: `${wu}, puis ${reps} × ${len}' à allure seuil (${fmtPace(P.T)}/km), récup 2' trot, ${cd}. Effort « confortablement difficile ».${itbNote}` };
  const vl = L([4, 800], [5, 1000], [6, 1000]);
  const vc = L(8, 10, 12);
  const vma = weekIdx % 2 === 0
    ? { title: 'VMA longue', km: kmOf((vl[0] * vl[1]) / 1000, vl[0] * 150), pace: P.I, work: { kind: 'pace', zone: 'I', reps: vl[0], dist: vl[1], pace: P.I, rec: 150, recType: 'trot' }, desc: `${wu}, puis ${vl[0]} × ${vl[1]} m à ${fmtPace(P.I)}/km, récup 2'30 trot, ${cd}.${itbNote}` }
    : { title: 'VMA courte', km: kmOf(vc * 0.4, vc * 90), pace: P.R, work: { kind: 'pace', zone: 'R', reps: vc, dist: 400, pace: P.R, rec: 90, recType: 'trot' }, desc: `${wu}, puis ${vc} × 400 m à ${fmtPace(P.R)}/km, récup 1'30 trot, ${cd}.${itbNote}` };
  if (phase === 'développement') return n === 0 ? seuil : vma;
  if (goalKey === 'backyard') {
    if (n === 0) {
      const r = L(4, 6, 8);
      return { title: 'Côtes en marche active', km: kmOf(r * 0.25, r * 90), pace: null,
        work: { kind: 'hill', zone: 'hill', reps: r, dur: 120, recType: 'descente' },
        desc: `${wu}, puis ${r} × 2' de montée en marche rapide (mains sur les cuisses si la pente est raide), redescente en trottinant, ${cd}. En backyard, la marche en côte fait gagner beaucoup d'énergie.${itbNote}` };
    }
    return seuil;
  }
  const specs = {
    '5k': [L(4, 5, 6), 1, 120, 'allure 5 km'],
    '10k': [L(2, 3, 4), 2, 120, 'allure 10 km'],
    semi: [L(2, 3, 3), L(3, 3, 4), 120, 'allure semi'],
    marathon: [2, L(4, 5, 6), 180, 'allure marathon'],
  }[goalKey];
  if (n === 0 && specs) {
    const [r, d, rec, lbl] = specs;
    return { title: `Allure ${GOALS[goalKey].label}`, km: kmOf(r * d, r * rec), pace: racePace, work: { kind: 'pace', zone: 'race', goal: goalKey, reps: r, dist: d * 1000, pace: racePace, rec, recType: 'trot' }, desc: `${wu}, puis ${r} × ${d} km à ${lbl} (${fmtPace(racePace)}/km), récup ${rec / 60}' trot, ${cd}. Objectif ${raceLabel}.${itbNote}` };
  }
  return ['5k', '10k'].includes(goalKey) ? vma : seuil;
}

/** Séances d'autres sports prévues un jour donné (lundi = 0). */
export function othersOn(profile, d) {
  return (profile.otherSports || []).filter((o) => (o.days || []).includes(d));
}

// --- Pauses (repos volontaire, gêne) ---
const dayMs = 864e5;
/** Pause qui couvre ce jour (ymd), ou null. `to` vide = jusqu'à nouvel ordre. */
export function pauseOn(pauses, d) {
  return (pauses || []).find((p) => d >= p.from && (!p.to || d <= p.to)) || null;
}
/** Pauses et reprises collées ou qui se chevauchent, fusionnées en blocs continus. */
function pauseBlocks(pauses) {
  const ps = (pauses || []).filter((p) => p.from).map((p) => ({ from: p.from, to: p.to || null })).sort((a, b) => (a.from < b.from ? -1 : 1));
  const out = [];
  for (const p of ps) {
    const last = out[out.length - 1];
    if (last && (last.to == null || p.from <= ymd(addDays(new Date(last.to + 'T00:00'), 1)))) {
      if (last.to != null && (p.to == null || p.to > last.to)) last.to = p.to;
    } else out.push(p);
  }
  return out;
}
/** Effet des pauses sur une semaine : jours de pause, semaine sautée, reprise progressive. */
export function pauseWeek(pauses, start) {
  let pauseDays = 0;
  for (let k = 0; k < 7; k++) if (pauseOn(pauses, ymd(addDays(start, k)))) pauseDays++;
  let resume = null, factor = 1;
  // Une pause suivie d'une reprise sciatique compte comme un seul arrêt : la reprise du plan se fait à la fin du tout.
  for (const p of pauseBlocks(pauses)) {
    if (!p.to) continue;
    const back = addDays(new Date(p.to + 'T00:00'), 1);
    const len = Math.round((back - new Date(p.from + 'T00:00')) / dayMs);
    const r = Math.round((start - startOfWeek(back)) / (7 * dayMs));
    const steps = len >= 8 ? [0.7, 0.85] : [0.85];
    if (r >= 0 && r < steps.length) { resume = r; factor = steps[r]; }
  }
  return { pauseDays, skip: pauseDays >= 4 && resume == null, resume, factor };
}

// --- Reprise sciatique ---
// Niveau 1 « Apaiser » : pas de course, marche et routine dos douce chaque jour.
// Niveau 2 « Renforcer et recourir » : footings courts et lents qui s'allongent de semaine en semaine si la gêne le permet.
export const REHAB_LEVELS = {
  1: { name: 'Apaiser', short: 'pas de course, marche et dos doux chaque jour' },
  2: { name: 'Renforcer et recourir', short: 'footings courts qui s\'allongent quand ils sont bien tolérés, renfo 3 fois par semaine' },
};
export const REHAB_MINUTES = [20, 25, 30, 35, 40];
const isRed = (c) => !!c && ((c.sciatique || 0) >= 6 || c.irr === 2); // gêne forte ou qui descend sous le genou
const isOrange = (c) => !!c && (c.sciatique || 0) >= 4; // gêne « Gênante »
const dayAdd = (d, n) => ymd(addDays(new Date(d + 'T00:00'), n));

/** Niveau choisi pour un jour (historique des changements de niveau). */
function rehabNominal(p, d) {
  const lv = p.levels?.length ? p.levels : [{ from: p.from, level: p.level || 1 }];
  let cur = lv[0];
  for (const x of lv) if (x.from <= d) cur = x;
  return cur;
}

/** État de la reprise sciatique un jour donné, d'après les relevés de gêne. Les jours futurs suivent l'état d'aujourd'hui. */
export const REHAB_RUNS_PER_STEP = 2;
const MIN_RUN = 15; // minutes courues pour qu'un footing compte
/** Footing bien toléré : au moins 15 min courues, pas de gêne « Gênante » ce jour-là, et le lendemain une gêne notée « Aucune » ou « Légère », sans descente sous le genou. */
function runValidated(x, checkins, ranMin) {
  const c = checkins[dayAdd(x, 1)];
  return (ranMin[x] || 0) >= MIN_RUN && !isOrange(checkins[x]) && !!c && c.sciatique != null && c.sciatique <= 2 && c.irr !== 2;
}

/** État de la reprise sciatique un jour donné, d'après les footings faits et les relevés de gêne.
 *  Les jours futurs sont une projection : un palier de plus par semaine si tout se passe bien. */
export function rehabState(p, d, checkins = {}, todayYmd, ranMin = {}) {
  const ref = d < todayYmd ? d : todayYmd;
  const win = (end, n, f) => Array.from({ length: n }, (_, i) => dayAdd(end, -i)).some((x) => f(checkins[x]));
  const nom = rehabNominal(p, d);
  const red = win(ref, 3, isRed);
  const orange = !red && win(ref, 3, isOrange);
  const level = red ? 1 : nom.level;
  let k = 0, good = 0, needCheckin = null;
  if (level === 2) {
    // Point de départ : passage au niveau 2, ou lendemain de la dernière poussée.
    let anchor = nom.from;
    for (let x = ref; x >= nom.from; x = dayAdd(x, -1)) if (isRed(checkins[x])) { anchor = dayAdd(x, 1); break; }
    // Palier suivant (+5 min) tous les 2 footings bien tolérés : pas de footing ou pas de relevé, pas de progression.
    for (let x = anchor; x < ref; x = dayAdd(x, 1)) {
      if (runValidated(x, checkins, ranMin)) good++;
      else if ((ranMin[x] || 0) >= MIN_RUN && dayAdd(x, 1) === ref && checkins[ref]?.sciatique == null) needCheckin = x;
    }
    k = Math.floor(good / REHAB_RUNS_PER_STEP);
    if (d > todayYmd) k += Math.round((startOfWeek(new Date(d + 'T00:00')) - startOfWeek(new Date(todayYmd + 'T00:00'))) / (7 * dayMs));
    if (orange) k = Math.max(0, k - 1);
    k = Math.min(k, REHAB_MINUTES.length - 1);
  }
  return { level, nominal: nom.level, levelFrom: nom.from, red, orange, k, good, pending: good % REHAB_RUNS_PER_STEP, needCheckin, minutes: REHAB_MINUTES[k] };
}

/** Conseils du jour pendant la reprise sciatique. */
function rehabAdvice(p, st, checkins, todayYmd) {
  const last = (n) => Array.from({ length: n }, (_, i) => checkins[dayAdd(todayYmd, -i)]).filter((c) => c && c.sciatique != null);
  const l5 = last(5), l7 = last(7);
  const irr2 = [0, 1, 2].some((i) => checkins[dayAdd(todayYmd, -i)]?.irr === 2);
  const strong = [0, 1, 2].some((i) => (checkins[dayAdd(todayYmd, -i)]?.sciatique || 0) >= 6);
  const up = st.nominal === 1 && !st.red && l5.length >= 3 && l5.every((c) => c.sciatique <= 2 && c.irr !== 2);
  const normal = st.nominal === 2 && st.level === 2 && !st.orange && st.k >= 3 && l7.length >= 3 && l7.every((c) => c.sciatique <= 2 && (c.irr || 0) === 0);
  return { suggestUp: up, suggestNormal: normal, consult: irr2 || strong, irr2, strong };
}

/** Choisit n jours de course les plus espacés possible parmi ceux de l'athlète. */
function spacedDays(days, n) {
  if (days.length <= n) return [...days];
  let best = null, bestGap = -1;
  const combos = (from, k, acc) => {
    if (acc.length === k) {
      const gaps = acc.map((x, i) => (i ? x - acc[i - 1] : x + 7 - acc[acc.length - 1]));
      const g = Math.min(...gaps);
      if (g > bestGap) { bestGap = g; best = [...acc]; }
      return;
    }
    for (let i = from; i < days.length; i++) combos(i + 1, k, [...acc, days[i]]);
  };
  combos(0, n, []);
  return best;
}

/** Haut du corps : 2 ou 3 séances par semaine, jamais deux jours de suite si possible,
 *  de préférence un jour de repos sans autre renfo. Pas pendant une pause, ni le jour ou la veille d'une course.
 *  Les séances alternent A (pousser, tirer, épaules, haut du dos) et B (pousser, tirer, biceps, triceps). */
export function placeUpper(out, profile, weekStart, prevLast = null) {
  const U = profile.upper;
  if (!U?.on || !U.start) return [];
  const freq = Number(U.freq) === 3 ? 3 : 2;
  const raceIdx = out.findIndex((x) => x.session.type === 'race');
  const cand = out.map((x, d) => ({ x, d })).filter(({ x, d }) => x.ymd >= U.start && !x.session.paused && !x.session.off
    && x.session.type !== 'race' && !(raceIdx >= 0 && d === raceIdx - 1)
    && !(prevLast && x.ymd === ymd(addDays(new Date(prevLast + 'T00:00'), 1)))); // pas au lendemain de la dernière séance
  if (!cand.length) return [];
  const score = ({ x }) => (['quality', 'long'].includes(x.session.type) ? 3 : 0) + (x.session.km > 0 ? 1 : 0)
    + (x.routines.some((r) => ['itb', 'core', 'sciatique_renfo'].includes(r)) ? 2 : 0);
  let n = Math.min(freq, cand.length);
  let best = null;
  const pick = (from, acc) => {
    if (acc.length === n) {
      const gap = acc.length > 1 ? Math.min(...acc.slice(1).map((c, i) => c.d - acc[i].d)) : 7;
      const key = [gap >= 2 ? 0 : 1, acc.reduce((t, c) => t + score(c), 0), -gap];
      const better = !best || (() => { for (let i = 0; i < key.length; i++) if (key[i] !== best.key[i]) return key[i] < best.key[i]; return false; })();
      if (better) best = { key, acc: [...acc] };
      return;
    }
    for (let i = from; i < cand.length; i++) pick(i + 1, [...acc, cand[i]]);
  };
  // Pas assez de place pour espacer les séances (semaine incomplète) : une de moins plutôt que deux jours de suite.
  for (pick(0, []); n > 1 && best.key[0] === 1; ) { n--; best = null; pick(0, []); }
  const wk = Math.round((weekStart - startOfWeek(new Date(U.start + 'T00:00'))) / (7 * dayMs));
  return best.acc.map((c, k) => {
    const rid = (wk * freq + k) % 2 === 0 ? 'haut_a' : 'haut_b';
    c.x.routines.push(rid);
    return c.x;
  });
}

/** Remplace le contenu d'une semaine par la reprise sciatique, jour par jour. */
function applyRehab(out, profile, checkins, todayYmd, P, ranMin) {
  const runDays = [...(profile.days?.length ? profile.days : [1, 3, 6])].map(Number).sort((a, b) => a - b);
  // Jours de course de la semaine : 2 au premier palier, puis 3.
  const st0 = out.map((x) => { const p = pauseOn(profile.pauses, x.ymd); return p?.kind === 'rehab' ? rehabState(p, x.ymd, checkins, todayYmd, ranMin) : null; });
  const firstLvl2 = st0.find((s) => s && s.level === 2);
  const nRuns = firstLvl2 ? (firstLvl2.k === 0 ? 2 : 3) : 0;
  const runSet = new Set(spacedDays(runDays, nRuns));
  const renfoCands = [];
  out.forEach((x, d) => {
    const st = st0[d];
    if (!st) return;
    const others = x.others || [];
    const otherTxt = others.length ? ' Ton autre sport : seulement s\'il ne réveille pas la gêne, en version tranquille.' : '';
    x.rehab = st;
    if (st.level === 1) {
      x.session = { type: 'rest', rehab: true, title: 'Marche 20-30 min', km: 0,
        desc: `Reprise sciatique, niveau 1 (Apaiser) : pas de course. Marche 20 à 30 min à allure confortable, en une ou deux fois : bouger aide le nerf à se calmer, rester assis longtemps l'irrite. Change de position toutes les 30-45 min dans la journée.${otherTxt}` };
      x.routines = ['sciatique_doux'];
    } else {
      const run = runSet.has(d);
      if (run) {
        const km = Math.round(((st.minutes * 60) / P.Eslow) * 2) / 2;
        x.session = { type: 'easy', recovery: true, rehab: true, minutes: st.minutes, title: `Footing de reprise ${st.minutes} min`, km, pace: P.Eslow,
          desc: `${st.minutes} min de footing très lent (${fmtPace(P.Eslow)}/km ou plus lent), sur du plat et un sol souple si possible, au temps et pas à la distance. Règle de la gêne : elle peut rester « Légère » pendant la course ; si elle devient « Gênante » ou descend dans la jambe, passe à la marche et rentre. Demain, note ta gêne : 2 footings bien tolérés (« Aucune » ou « Légère » le lendemain) font passer au palier suivant, +5 min.${otherTxt}` };
        x.routines = ['sciatique', 'post_run'];
      } else {
        x.session = { type: 'rest', rehab: true, title: 'Repos actif', km: 0,
          desc: `Pas de course aujourd'hui. Marche 20-30 min si tu en as envie, et évite de rester assis longtemps.${otherTxt}` };
        x.routines = ['sciatique'];
        renfoCands.push(x);
      }
    }
  });
  // Renfo de reprise jusqu'à 3 fois par semaine, un jour sans course et jamais deux jours de suite.
  {
    const picked = [];
    const ok = (x) => !picked.some((y) => Math.abs(out.indexOf(y) - out.indexOf(x)) <= 1);
    for (const x of renfoCands) if (picked.length < 3 && ok(x)) picked.push(x);
    picked.forEach((x) => x.routines.push('sciatique_renfo'));
  }
}

/** Génère le plan depuis la semaine en cours jusqu'à l'objectif (ou 4 semaines glissantes). */
export function buildPlan(profile, metrics, checkins, today = new Date()) {
  today = new Date(today);
  today.setHours(0, 0, 0, 0);
  const goalKey = profile.goal || 'none';
  const goal = GOALS[goalKey];
  const { vdot, source: vdotSource } = resolveVdot(profile, metrics, today);
  const P = paces(vdot);
  const warnings = [];
  const explain = [];
  const wk0 = startOfWeek(today);
  const todayYmd = ymd(today);
  checkins = checkins || {};
  const ranMin = {}; // minutes courues par jour
  for (const r of metrics.runs || []) { const k = ymd(r.date); ranMin[k] = (ranMin[k] || 0) + (r.moving_time || 0) / 60; }

  let raceDate = null, nWeeks = 4;
  if (goal.dist && profile.raceDate) {
    const rd = new Date(profile.raceDate + 'T00:00');
    const n = Math.round((startOfWeek(rd) - wk0) / (7 * DAY)) + 1;
    if (rd >= today) { raceDate = rd; nWeeks = n; }
    else warnings.push('La date de course est passée : choisis un nouvel objectif dans le questionnaire.');
  }
  if (nWeeks > 24) warnings.push('Course dans plus de 24 semaines : le plan affiche les 24 premières.');
  const shown = Math.min(nWeeks, 24);
  const loopMin = Number(profile.loopMinutes) || 50;
  const laps = Math.max(1, Number(profile.backyardLaps) || 6);
  const racePace = goal.loop ? (loopMin * 60) / LOOP_KM : goal.dist ? predictTime(vdot, goal.dist) / (goal.dist / 1000) : null;
  const status = assessStatus(profile, metrics, checkins, today);

  // --- Volume de départ et plafond ---
  const declared = Number(profile.currentWeeklyKm) || 0;
  const maxEver = Number(profile.maxWeeklyKmEver) || 0;
  let baseline;
  if (declared) {
    baseline = declared;
    explain.push(`Volume de départ : ${declared} km/semaine (ta réponse au questionnaire ; mesuré sur 4 semaines : ${metrics.avg4.toFixed(0)} km).`);
  } else {
    baseline = Math.max(metrics.avg4 || 0, 8);
    explain.push(`Volume de départ : ${baseline.toFixed(0)} km/semaine (moyenne mesurée des 4 dernières semaines).`);
  }
  const priority = profile.priority || 'equilibre';
  const prog = PROGRESSION[profile.progression] || PROGRESSION[(profile.runningYears === '<1') ? 'prudente' : 'standard'];
  let rate = prog.rate * (priority === 'autres' ? 0.6 : 1);
  const ref = maxEver ? Math.max(maxEver, baseline) : Math.max(metrics.maxWeekKm, baseline);
  let cap = Math.min(goal.cap, ref * 1.2, baseline + 15);
  if (profile.maxWeeklyKmCap) cap = Math.min(cap, Number(profile.maxWeeklyKmCap));
  cap = Math.max(cap, baseline);
  explain.push(`Progression : ${prog.label}${priority === 'autres' ? ', réduite car les autres sports sont prioritaires' : ''}, avec une semaine allégée toutes les 4.`);
  explain.push(`Plafond de ce plan : ${Math.round(cap)} km/semaine (au plus 20 % au-dessus de ta plus grosse semaine${maxEver ? ' déclarée' : ' mesurée'} : ${Math.round(ref)} km, et pas plus de +15 km par rapport au départ).`);
  if (goalKey === 'marathon' && cap < 35) warnings.push('Avec ce volume, un marathon sera difficile : envisage d\'abord un semi, ou une date plus lointaine.');
  if (goal.loop) {
    explain.push(`Backyard : objectif ${laps} boucle(s) de 6,7 km, chacune en ≈ ${loopMin} min (${fmtPace(racePace)}/km marche comprise), pour garder ${60 - loopMin} min de pause par heure.`);
    if (racePace < P.E) warnings.push(`Boucles en ${loopMin} min = ${fmtPace(racePace)}/km, plus rapide que ton endurance (${fmtPace(P.E)}/km) : vise plutôt 50-55 min par boucle.`);
    if (laps * LOOP_KM > cap * 2) warnings.push(`${laps} boucles (${Math.round(laps * LOOP_KM)} km) représentent plus de 2 fois ton plafond hebdomadaire (${Math.round(cap)} km) : c'est ambitieux, garde un objectif intermédiaire en tête.`);
  }
  if (goalKey === 'semi' && cap < 22) warnings.push('Volume un peu juste pour un semi : vise surtout de le finir confortablement.');

  const days = [...(profile.days?.length ? profile.days : [1, 3, 6])].map(Number).sort((a, b) => a - b);
  const baseLongDay = days.includes(Number(profile.longDay)) ? Number(profile.longDay) : days[days.length - 1];
  const hard = new Set(), medium = new Set();
  for (let d = 0; d < 7; d++) for (const o of othersOn(profile, d)) (o.intensity === 'dur' ? hard : o.intensity === 'modere' ? medium : new Set()).add(d);
  const hardCount = (profile.otherSports || []).reduce((s, o) => s + (o.intensity === 'dur' ? (o.days || []).length : 0), 0);
  const hasMuscu = (profile.otherSports || []).some((o) => /muscu|renfo|crossfit|weight/i.test(o.sport));
  const maxQ = profile.maxQuality === '' || profile.maxQuality == null || profile.maxQuality === 'auto' ? 9 : Number(profile.maxQuality);
  if (hardCount) explain.push(`${hardCount} séance(s) intense(s) d'autres sports par semaine : pas de fractionné ces jours-là ni le lendemain${priority === 'autres' || (priority === 'equilibre' && hardCount >= 3) ? ', et une séance de qualité en moins en course' : ''}.`);

  // --- Plan ancré sur sa date de départ : la progression suit le calendrier et ce que tu as vraiment couru ---
  const startWk = profile.planStart ? startOfWeek(new Date(profile.planStart + 'T00:00')) : wk0;
  const elapsed = Math.max(0, Math.min(104, Math.round((wk0 - startWk) / (7 * DAY))));
  const doneKm = Object.fromEntries((metrics.weeks || []).map((w) => [ymd(w.start), w.km]));
  /** Volume de la semaine suivante selon la part de l'objectif réellement courue. */
  const adapt = (vol, ratio) => (ratio >= 0.8 ? Math.min(cap, vol * (1 + rate)) : ratio >= 0.5 ? vol : Math.max(Math.min(8, baseline), vol * 0.9));
  const pw = (st) => pauseWeek(profile.pauses, st);
  let v = baseline;
  let prevRatio = 1;
  let lastPast = null;
  let eff = 0; // semaines « actives » (hors pause) : rythme des semaines allégées
  for (let g = 0; g < elapsed; g++) {
    const st = addDays(startWk, 7 * g);
    const pz = pw(st);
    if (pz.skip) { prevRatio = null; lastPast = null; continue; } // semaine de pause : ni progression, ni jugement
    const dl = eff % 4 === 3 && pz.resume == null;
    if (!dl && eff > 0 && pz.resume == null) v = adapt(v, prevRatio);
    const tgt = (dl ? v * 0.75 : v) * pz.factor * (WEEK_MODES[profile.weekModes?.[ymd(st)]]?.factor ?? 1);
    const done = doneKm[ymd(st)];
    // 1re semaine souvent partielle (questionnaire rempli en cours de semaine) : elle ne freine pas la progression.
    prevRatio = g === 0 || pz.pauseDays ? 1 : done == null || tgt <= 0 ? 1 : done / tgt;
    lastPast = { tgt, done, ratio: prevRatio, first: g === 0 || pz.pauseDays > 0, resume: pz.resume };
    if (pz.resume != null) eff = 0; else eff++; // après une reprise, le cycle des semaines allégées repart de zéro
  }
  if (elapsed) {
    explain.push(`Semaine ${elapsed + 1} de ton plan (commencé le ${startWk.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}).`);
    if (lastPast?.resume != null && pw(wk0).resume == null) explain.push('Reprise après ta pause terminée : retour à ton volume d\'avant la pause, puis la progression reprend.');
    else if (lastPast && !lastPast.first && lastPast.done != null) {
      const pct = Math.round(lastPast.ratio * 100);
      explain.push(`Semaine dernière : ${lastPast.done.toFixed(0)} km courus sur ${Math.round(lastPast.tgt)} prévus (${pct} %) → ${eff % 4 === 3 ? 'semaine allégée prévue de toute façon' : pct >= 80 ? 'le volume progresse' : pct >= 50 ? 'on garde le même volume' : 'le volume baisse un peu pour reprendre en douceur'}.`);
    }
  }
  let longPrev = Math.max(Number(profile.longestRecentKm) || metrics.longest || 0, 4);
  let peak = baseline;
  let maxSimLoops = 0;
  const weeks = [];
  let lastUpper = null; // dernière séance haut du corps placée

  for (let i = 0; i < shown; i++) {
    const start = addDays(wk0, 7 * i);
    const phase = phaseFor(i, nWeeks, goal, !!raceDate);
    const fromEnd = nWeeks - 1 - i;
    const mode = WEEK_MODES[profile.weekModes?.[ymd(start)]] ? profile.weekModes[ymd(start)] : 'normale';
    const M = WEEK_MODES[mode];
    const pz = pw(start);
    const gw = eff; // n° de semaine active depuis le début du plan (les semaines de pause ne comptent pas)
    if (pz.resume != null) eff = 0; else if (!pz.skip) eff++;
    const deload = phase !== 'affûtage' && !pz.skip && pz.resume == null && gw % 4 === 3;
    let target;
    if (phase === 'affûtage') target = peak * TAPER[goal.taper][fromEnd];
    else if (deload) target = v * 0.75;
    else { if (gw > 0 && !pz.skip && pz.resume == null) v = i === 0 ? adapt(v, prevRatio) : Math.min(cap, v * (1 + rate)); target = v; peak = Math.max(peak, v); }
    target *= M.factor * pz.factor;

    let qCount = phase === 'affûtage' ? 1 : days.length >= 5 ? 2 : 1;
    if (days.length <= 2) qCount = phase === 'foncier' ? 0 : 1;
    if (priority === 'equilibre' && hardCount >= 3) qCount -= 1;
    if (phase !== 'foncier' && priority !== 'autres') qCount = Math.max(qCount, 1);
    if (priority === 'autres') qCount = Math.min(qCount, hardCount >= 2 ? 0 : 1);
    if (deload) qCount = Math.min(qCount, 1);
    if (pz.resume === 0) qCount = 0; // reprise : que de l'endurance la 1re semaine
    else if (pz.resume != null) qCount = Math.min(qCount, 1);
    qCount = Math.max(0, Math.min(qCount, maxQ, M.qMax, days.length - 1));

    const weekStatus = i === 0 ? status : { level: 'ok' };
    if (weekStatus.level === 'protection') { target *= 0.6; qCount = 0; }
    else if (weekStatus.level === 'prudence') { target *= 0.85; qCount = Math.max(0, qCount - 1); }
    const lvl = target < 25 ? 0 : target < 40 ? 1 : 2;

    // Semaine de course
    let raceDay = null;
    let wDays = [...days];
    let longDay = baseLongDay;
    if (raceDate && fromEnd === 0) {
      raceDay = weekday(raceDate);
      if (!wDays.includes(raceDay)) wDays.push(raceDay);
      wDays = wDays.filter((d) => d <= raceDay || d - raceDay > 1).sort((a, b) => a - b);
      longDay = null;
    }

    let qDays;
    if (raceDay !== null) qDays = qCount ? wDays.filter((d) => d <= raceDay - 3 && !hard.has(d)).slice(0, 1) : [];
    else qDays = pickQualityDays(wDays, longDay, qCount, hard, medium);

    let longKm = 0;
    if (longDay !== null && wDays.includes(longDay)) {
      longKm = target * (wDays.length <= 3 ? 0.4 : wDays.length === 4 ? 0.35 : 0.3) * (goal.loop ? 1.3 : 1); // backyard : sortie longue plus importante, en course-marche
      const easyWeek = deload || weekStatus.level !== 'ok' || mode !== 'normale';
      longKm = Math.min(longKm, goal.longCap, easyWeek ? longPrev * 0.85 * M.long : longPrev + 1.5);
      longKm = Math.max(4, longKm);
      if (!easyWeek) longPrev = Math.max(longPrev, longKm);
    }

    const qualities = qDays.map((d, n) => ({ d, s: qualitySession(phase, goalKey, n, i, P, racePace, profile, lvl) }));
    const qKm = qualities.reduce((s, q) => s + q.s.km, 0);
    const raceKm = raceDay !== null ? (goal.loop ? Math.round(laps * LOOP_KM * 10) / 10 : Math.round(goal.dist / 100) / 10) : 0;
    let easyDays = wDays.filter((d) => d !== longDay && d !== raceDay && !qDays.includes(d));
    // Trop de jours pour le volume visé : on retire des footings (d'abord ceux qui tombent un jour d'autre sport).
    const minEasy = 4;
    easyDays.sort((a, b) => (hard.has(b) + medium.has(b) * 0.5) - (hard.has(a) + medium.has(a) * 0.5));
    while (easyDays.length && longKm + qKm + raceKm + easyDays.length * minEasy > target * 1.1) easyDays.shift();
    easyDays.sort((a, b) => a - b);
    let easyKm = easyDays.length ? Math.max(minEasy, (target - longKm - qKm - raceKm) / easyDays.length) : 0;
    if (longKm) easyKm = Math.min(easyKm, Math.max(minEasy, longKm * 0.75));

    const out = [];
    let stridesGiven = false;
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, d);
      const others = othersOn(profile, d);
      let session;
      if (d === raceDay) {
        session = goal.loop
          ? { type: 'race', loops: laps, loopMin, title: `Backyard : objectif ${laps} boucles`, km: raceKm, pace: racePace, desc: `Jour J ! Une boucle de 6,7 km toutes les heures, chacune en ≈ ${loopMin} min (${fmtPace(racePace)}/km). Marche toutes les côtes dès la première boucle, mange et bois à chaque pause. Objectif : ${laps} boucles (${raceKm} km), et pourquoi pas plus si tout va bien.` }
          : { type: 'race', title: `Course : ${goal.label}`, km: raceKm, pace: racePace, desc: `Jour J ! Échauffement 10-15 min (sauf marathon : 5 min), départ prudent puis allure cible ${fmtPace(racePace)}/km. Temps estimé : ${fmtTime(racePace * raceKm)}.` };
      } else if (qDays.includes(d)) {
        const q = qualities.find((x) => x.d === d).s;
        session = { type: 'quality', ...q };
      } else if (d === longDay && longKm) {
        let desc = `Sortie longue en endurance fondamentale (${fmtPace(P.E)}-${fmtPace(P.Eslow)}/km). Hydrate-toi.`;
        if (phase === 'spécifique' && ['semi', 'marathon'].includes(goalKey) && !deload && mode === 'normale')
          desc = `Sortie longue : ${Math.round(longKm * 0.7)} km en endurance puis les ${Math.round(longKm * 0.3)} derniers km à allure ${goalKey === 'semi' ? 'semi' : 'marathon'} (${fmtPace(racePace)}/km).`;
        if (hard.has((d + 6) % 7)) desc += ' Tu as une séance intense la veille : pars très doucement, quitte à raccourcir.';
        if (profile.itb) desc += ' Essuie-glace : change de côté de route, limite les longues descentes, cadence courte et rapide.';
        const finish = desc.startsWith('Sortie longue :') ? { km: Math.round(longKm * 0.3), pace: racePace, goal: goalKey } : null;
        session = { type: 'long', title: 'Sortie longue', km: Math.round(longKm), pace: P.E, desc, finish };
        // Backyard : à partir du développement, la sortie longue devient une simulation en boucles.
        const nLoops = longKm >= 10 ? Math.round(longKm / LOOP_KM) : 0;
        if (goal.loop && !['foncier', 'affûtage'].includes(phase) && nLoops >= 2 && !deload && mode === 'normale') {
          maxSimLoops = Math.max(maxSimLoops, nLoops);
          session = { type: 'long', loops: nLoops, loopMin, title: `Simulation backyard : ${nLoops} boucles`, km: Math.round(nLoops * LOOP_KM), pace: racePace,
            desc: `${nLoops} boucles d'environ 6,7 km, départ toutes les heures. Chaque boucle en ≈ ${loopMin} min (${fmtPace(racePace)}/km), en marchant les côtes. Pendant la pause : mange, bois, change ce qui te gêne, et repars à l'heure pile.${profile.itb ? ' Essuie-glace : descentes au pas si le genou tire.' : ''}` };
        } else if (goal.loop) {
          session.desc += ' Backyard : entraîne-toi à marcher 1 min toutes les 10 min et à manger en courant.';
        }
      } else if (easyDays.includes(d)) {
        const recovery = qDays.includes((d + 6) % 7) || hard.has(d) || hard.has((d + 6) % 7) || weekStatus.level === 'protection';
        const strides = !recovery && !stridesGiven && phase !== 'affûtage' && weekStatus.level === 'ok';
        if (strides) stridesGiven = true;
        const b2b = goal.loop && phase === 'spécifique' && !deload && mode === 'normale' && longDay != null && (d + 1) % 7 === longDay && !recovery;
        const km = Math.round(recovery ? Math.max(minEasy, easyKm * 0.8) : b2b ? Math.max(easyKm, Math.min(longKm * 0.5, easyKm * 1.5)) : easyKm);
        if (b2b) {
          session = { type: 'easy', title: 'Sortie veille (enchaînement)', km, pace: P.E, desc: `Footing long et facile (${fmtPace(P.E)}-${fmtPace(P.Eslow)}/km) la veille de ta simulation : tu apprends à courir sur des jambes déjà fatiguées, comme en backyard.` };
          out.push({ date, ymd: ymd(date), session, others, routines: [] });
          continue;
        }
        session = recovery
          ? { type: 'easy', recovery: true, title: 'Footing récupération', km, pace: P.Eslow, desc: `Très facile, en aisance respiratoire totale (${fmtPace(P.Eslow)}/km ou plus lent).` }
          : { type: 'easy', strides, title: 'Endurance fondamentale', km, pace: P.E, desc: `Footing en endurance fondamentale (${fmtPace(P.E)}-${fmtPace(P.Eslow)}/km), tu dois pouvoir parler.${strides ? ' Termine par 6 lignes droites de 80 m en accélération progressive.' : ''}` };
      } else {
        session = others.length
          ? { type: 'rest', title: 'Pas de course', km: 0, desc: 'Journée consacrée à ton autre sport.' }
          : { type: 'rest', title: 'Repos', km: 0, desc: 'Pas de course. Marche, vélo tranquille ou natation possibles.' };
      }
      out.push({ date, ymd: ymd(date), session, others, routines: [] });
    }

    // Routines de renfo / mobilité
    out.filter((x) => x.session.km > 0).forEach((x) => x.routines.push('post_run'));
    const light = out.filter((x) => ['rest', 'easy'].includes(x.session.type) && !hard.has(weekday(x.date)));
    const notBeforeHard = light.filter((x) => {
      const nd = weekday(x.date) + 1;
      const next = out[nd];
      return !next || (!['quality', 'long', 'race'].includes(next.session.type) && !hard.has(nd));
    });
    const rest2 = light.filter((x) => !notBeforeHard.includes(x));
    const spread = (pref, rest, n) => {
      // Jamais de renfo la veille d'une séance dure : s'il n'y a pas de créneau, on en fait moins.
      const pool = [...pref].sort((a, b) => a.date - b.date);
      if (pool.length <= n) return pool;
      return Array.from({ length: n }, (_, k) => pool[Math.round((k * (pool.length - 1)) / Math.max(1, n - 1))]);
    };
    const renfoN = raceDay !== null || mode === 'chargee' ? 1 : weekStatus.level === 'protection' ? 4 : hasMuscu ? 2 : 3;
    const itbDays = profile.itb ? spread(notBeforeHard, rest2, renfoN) : [];
    const coreDays = [];
    // Avec l'essuie-glace, un des créneaux renfo devient du renfo coureur (sinon il n'aurait jamais de place).
    if (!hasMuscu && itbDays.length >= 2) coreDays.push(itbDays.splice(Math.floor(itbDays.length / 2), 1)[0]);
    itbDays.forEach((x) => x.routines.push('itb'));
    if (profile.sciatique) out.forEach((x) => x.routines.unshift('sciatique')); // quotidien, court
    // Activation légère des hanches avant les séances exigeantes (pas de vrai renfo avant de courir).
    if (profile.itb) out.filter((x) => ['quality', 'long', 'race'].includes(x.session.type)).forEach((x) => x.routines.unshift('activation'));
    if (!hasMuscu) {
      const coreN = profile.itb || raceDay !== null || mode !== 'normale' ? 1 : 2;
      const free = notBeforeHard.filter((x) => !x.routines.includes('itb') && !coreDays.includes(x));
      coreDays.push(...spread(free, [], Math.max(0, coreN - coreDays.length)));
      coreDays.forEach((x) => x.routines.push('core'));
    }

    // Jours de pause : rien de prévu (routine dos douce si tu l'as gardée).
    for (const x of out) {
      const p = pauseOn(profile.pauses, x.ymd);
      if (!p || p.kind === 'rehab') continue;
      x.session = { type: 'rest', paused: true, title: 'Pause', km: 0, desc: 'Ton corps se repose : pas de course ni de renfo. Marche, vélo tranquille ou mobilité douce si ça te fait du bien, toujours sans douleur.' };
      x.routines = p.keepBack && profile.sciatique ? ['sciatique'] : [];
      x.others = x.others || [];
    }
    applyRehab(out, profile, checkins, todayYmd, P, ranMin);
    const up = placeUpper(out, profile, start, lastUpper);
    if (up.length) lastUpper = up[up.length - 1].ymd;
    const rehabDays = out.filter((x) => x.rehab);
    if (pz.resume != null) explain.push(`Semaine du ${start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} : reprise après ta pause, volume à ${Math.round(pz.factor * 100)} %${pz.resume === 0 ? ', uniquement de l\'endurance' : ', une séance de qualité au maximum'}.`);

    weeks.push({
      start, phase, deload, mode, status: rehabDays.length ? { level: 'ok' } : weekStatus, pause: pz,
      rehab: rehabDays.length ? { level: Math.max(...rehabDays.map((x) => x.rehab.level)), days: rehabDays.length } : null,
      targetKm: Math.round(out.reduce((s, x) => s + x.session.km, 0)),
      days: out,
    });
  }

  if (goal.loop && raceDate) {
    if (maxSimLoops) explain.push(`Ta plus longue simulation : ${maxSimLoops} boucles. En course, l'adrénaline et les pauses permettent souvent d'en faire 2 à 3 fois plus.`);
    if (laps > Math.max(maxSimLoops, 1) * 3) warnings.push(`Objectif de ${laps} boucles ambitieux : avec ton volume, ta plus longue simulation fera ${maxSimLoops || 1} boucle(s). Un objectif de ${Math.max(2, (maxSimLoops || 1) * 3)} boucles serait plus raisonnable pour une première.`);
  }
  if (profile.upper?.on) explain.push(`Haut du corps : ${Number(profile.upper.freq) === 3 ? 3 : 2} séances par semaine à partir du ${new Date(profile.upper.start + 'T00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}, en alternant A et B, de préférence les jours sans course ni autre renfo.`);
  // Reprise sciatique en cours : état et conseils du jour.
  let rehab = null;
  const rp = pauseOn(profile.pauses, todayYmd);
  if (rp?.kind === 'rehab') {
    const st = rehabState(rp, todayYmd, checkins, todayYmd, ranMin);
    rehab = { entry: rp, ...st, ...rehabAdvice(rp, st, checkins, todayYmd) };
    explain.unshift(`Reprise sciatique depuis le ${new Date(rp.from + 'T00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}, niveau ${st.level} (${REHAB_LEVELS[st.level].name}) : ${REHAB_LEVELS[st.level].short}. Ensuite, le plan normal reprendra progressivement depuis ton volume d'avant.`);
  }
  return { vdot, vdotSource, paces: P, racePace, goal, goalKey, raceDate, status, weeks, warnings, explain, baseline, cap, rehab };
}
