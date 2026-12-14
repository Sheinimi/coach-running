// Analyse des données de course et génération d'un plan adaptatif.
import { vdotFrom, predictTime, paces, fmtPace, fmtTime } from './vdot.js';

export const GOALS = {
  none: { label: 'Forme générale', dist: 0, cap: 40, longCap: 16, taper: 0 },
  '5k': { label: '5 km', dist: 5000, cap: 45, longCap: 14, taper: 1 },
  '10k': { label: '10 km', dist: 10000, cap: 55, longCap: 17, taper: 1 },
  semi: { label: 'Semi-marathon', dist: 21097, cap: 65, longCap: 22, taper: 2 },
  marathon: { label: 'Marathon', dist: 42195, cap: 85, longCap: 32, taper: 3 },
};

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

/** Métriques actuelles calculées à partir des activités Strava. */
export function analyze(activities, now = new Date()) {
  const runs = activities.filter(isRun).map((a) => ({ ...a, date: actDate(a) }));
  const wk0 = startOfWeek(now);
  const weeks = [];
  for (let i = 11; i >= 0; i--) {
    const start = addDays(wk0, -7 * i);
    const end = addDays(start, 7);
    const w = runs.filter((r) => r.date >= start && r.date < end);
    weeks.push({
      start,
      km: w.reduce((s, r) => s + r.distance, 0) / 1000,
      count: w.length,
      current: i === 0,
    });
  }
  const full = weeks.slice(-5, -1); // 4 dernières semaines complètes
  const avg4 = full.reduce((s, w) => s + w.km, 0) / 4;
  const since = (days) => runs.filter((r) => r.date > new Date(now - days * DAY) && r.date <= now);
  const km = (list) => list.reduce((s, r) => s + r.distance, 0) / 1000;
  const r28 = since(28);
  const acute = km(since(7));
  const chronic = km(r28) / 4;
  const longest = r28.reduce((m, r) => Math.max(m, r.distance / 1000), 0);

  // VDOT : meilleure performance des 8 dernières semaines (courses ≥ 3 km, peu de dénivelé).
  let vdot = null, vdotSource = null;
  for (const r of since(56)) {
    if (r.distance < 3000 || !r.moving_time) continue;
    if ((r.total_elevation_gain || 0) / (r.distance / 1000) > 20) continue;
    const v = vdotFrom(r.distance, r.moving_time);
    if (v > 20 && v < 85 && (!vdot || v > vdot)) { vdot = v; vdotSource = r; }
  }

  return {
    weeks, avg4, acute, chronic,
    acwr: chronic > 0 ? acute / chronic : null,
    longest, runsPerWeek: r28.length / 4,
    vdot, vdotSource,
    runs,
    lastRun: runs.sort((a, b) => b.date - a.date)[0] || null,
  };
}

/** État de forme : douleurs / fatigue récentes et charge aiguë/chronique. */
export function assessStatus(profile, metrics, checkins, today) {
  const reasons = [];
  let maxPain = 0, maxFatigue = 0;
  for (let i = 0; i < 3; i++) {
    const c = checkins[ymd(addDays(today, -i))];
    if (!c) continue;
    if (profile.itb) maxPain = Math.max(maxPain, c.itb || 0);
    if (profile.sciatique) maxPain = Math.max(maxPain, c.sciatique || 0);
    maxFatigue = Math.max(maxFatigue, c.fatigue || 0);
  }
  let level = 'ok';
  if (maxPain >= 5) {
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
  if (metrics.acwr && metrics.chronic > 5) {
    if (metrics.acwr > 1.5) {
      if (level === 'ok') level = 'prudence';
      reasons.push(`Charge des 7 derniers jours ${Math.round(metrics.acwr * 100)} % de ta moyenne : forte hausse, risque de blessure.`);
    } else if (metrics.acwr > 1.3) {
      reasons.push(`Charge en hausse (${Math.round(metrics.acwr * 100)} % de ta moyenne) : reste sur les allures prévues.`);
    }
  }
  return { level, reasons, maxPain, maxFatigue };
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

function pickQualityDays(days, longDay, n) {
  const dist = (a, b) => Math.min(Math.abs(a - b), 7 - Math.abs(a - b));
  const chosen = [];
  const pool = days.filter((d) => d !== longDay);
  for (let k = 0; k < n && pool.length; k++) {
    let best = null, bestScore = -1;
    for (const d of pool) {
      if (chosen.includes(d)) continue;
      const others = [longDay, ...chosen];
      let score = Math.min(...others.map((o) => dist(d, o)));
      if ((d + 1) % 7 === longDay) score -= 0.5; // éviter la veille de la sortie longue
      if (score > bestScore) { bestScore = score; best = d; }
    }
    if (best === null) break;
    chosen.push(best);
  }
  return chosen;
}

function qualitySession(phase, goalKey, n, weekIdx, P, racePace, profile) {
  const wu = 'Échauffement 15-20 min en endurance + gammes';
  const cd = 'retour au calme 10 min';
  const itbNote = profile.itb ? ' Essuie-glace : évite de forcer en descente et sur les routes en dévers.' : '';
  const raceLabel = GOALS[goalKey]?.label;
  if (phase === 'affûtage') {
    return { title: 'Rappel d\'allure', km: 8, pace: racePace, desc: `${wu}, puis 4 × 1 km à allure objectif (${fmtPace(racePace)}/km), récup 1'30 en trottinant, ${cd}. On garde le rythme sans se fatiguer.` };
  }
  if (phase === 'foncier') {
    if ((weekIdx + n) % 2 === 0) {
      return { title: 'Fartlek', km: 8, pace: P.T, desc: `${wu}, puis 8 × (1' vite ~${fmtPace(P.T)}/km / 1'30 lent), ${cd}.${itbNote}` };
    }
    return { title: 'Côtes courtes', km: 8, pace: P.I, desc: `${wu}, puis 8 × 30" en côte (pente modérée) en montée dynamique, retour en marchant/trottinant, ${cd}.${profile.itb ? ' Redescends très tranquillement : la descente irrite la bandelette.' : ''}` };
  }
  const reps = Math.min(4, 2 + Math.floor(weekIdx / 2));
  const seuil = { title: 'Seuil', km: 8 + reps * 1.5, pace: P.T, desc: `${wu}, puis ${reps} × 10' à allure seuil (${fmtPace(P.T)}/km), récup 2' trot, ${cd}. Effort « confortablement difficile ».${itbNote}` };
  const vma = weekIdx % 2 === 0
    ? { title: 'VMA longue', km: 10, pace: P.I, desc: `${wu}, puis 5 × 1000 m à ${fmtPace(P.I)}/km, récup 2'30 trot, ${cd}.${itbNote}` }
    : { title: 'VMA courte', km: 9, pace: P.R, desc: `${wu}, puis 10 × 400 m à ${fmtPace(P.R)}/km, récup 1'30 trot, ${cd}.${itbNote}` };
  if (phase === 'développement') return n === 0 ? seuil : vma;
  // spécifique
  const spec = {
    '5k': { title: 'Allure 5 km', km: 9, desc: `5 × 1000 m à allure 5 km (${fmtPace(racePace)}/km), récup 2'` },
    '10k': { title: 'Allure 10 km', km: 11, desc: `3 × 2 km à allure 10 km (${fmtPace(racePace)}/km), récup 2'` },
    semi: { title: 'Allure semi', km: 13, desc: `3 × 3 km à allure semi (${fmtPace(racePace)}/km), récup 2'` },
    marathon: { title: 'Allure marathon', km: 16, desc: `2 × 5 km à allure marathon (${fmtPace(racePace)}/km), récup 3' trot` },
  }[goalKey];
  if (n === 0 && spec) return { ...spec, pace: racePace, desc: `${wu}, puis ${spec.desc}, ${cd}. Objectif ${raceLabel}.${itbNote}` };
  return ['5k', '10k'].includes(goalKey) ? vma : seuil;
}

/** Génère le plan depuis la semaine en cours jusqu'à l'objectif (ou 4 semaines glissantes). */
export function buildPlan(profile, metrics, checkins, today = new Date()) {
  today = new Date(today);
  today.setHours(0, 0, 0, 0);
  const goalKey = profile.goal || 'none';
  const goal = GOALS[goalKey];
  const vdot = Number(profile.vdotOverride) || metrics.vdot || 35;
  const P = paces(vdot);
  const warnings = [];
  const wk0 = startOfWeek(today);

  let raceDate = null, nWeeks = 4;
  if (goal.dist && profile.raceDate) {
    const rd = new Date(profile.raceDate + 'T00:00');
    const n = Math.round((startOfWeek(rd) - wk0) / (7 * DAY)) + 1;
    if (rd >= today) { raceDate = rd; nWeeks = n; }
    else warnings.push('La date de course est passée : choisis un nouvel objectif dans les réglages.');
  }
  if (nWeeks > 24) { warnings.push('Course dans plus de 24 semaines : le plan affiche les 24 premières.'); }
  const shown = Math.min(nWeeks, 24);
  const racePace = goal.dist ? predictTime(vdot, goal.dist) / (goal.dist / 1000) : null;
  const status = assessStatus(profile, metrics, checkins, today);

  const baseline = Math.max(metrics.avg4 || 0, Number(profile.minWeeklyKm) || 12);
  const cap = Math.max(baseline, Math.min(goal.cap, Math.max(baseline * 1.4, baseline + 10), (profile.days?.length || 4) * 12));
  if (goalKey === 'marathon' && baseline < 30) warnings.push('Ton volume actuel est faible pour un marathon : vise d\'abord 30-40 km/semaine réguliers.');
  if (goalKey === 'semi' && baseline < 20) warnings.push('Volume actuel un peu juste pour un semi : la progression sera prudente.');

  let days = [...(profile.days?.length ? profile.days : [1, 3, 5, 6])].sort((a, b) => a - b);
  const baseLongDay = days.includes(Number(profile.longDay)) ? Number(profile.longDay) : days[days.length - 1];

  let v = baseline;
  let longPrev = Math.max(metrics.longest || 0, baseline * 0.3, 5);
  let peak = baseline;
  const weeks = [];

  for (let i = 0; i < shown; i++) {
    const start = addDays(wk0, 7 * i);
    const phase = phaseFor(i, nWeeks, goal, !!raceDate);
    const fromEnd = nWeeks - 1 - i;
    const deload = phase !== 'affûtage' && i % 4 === 3;
    let target;
    if (phase === 'affûtage') target = peak * TAPER[goal.taper][fromEnd];
    else if (deload) target = v * 0.75;
    else { if (i > 0) v = Math.min(cap, v * 1.07); target = v; peak = Math.max(peak, v); }

    let qCount = phase === 'foncier' ? (days.length >= 5 ? 2 : 1) : phase === 'affûtage' ? 1 : days.length >= 5 ? 2 : 1;
    if (deload) qCount = Math.min(qCount, 1);
    qCount = Math.min(qCount, days.length - 1);

    const weekStatus = i === 0 ? status : { level: 'ok' };
    if (weekStatus.level === 'protection') { target *= 0.6; qCount = 0; }
    else if (weekStatus.level === 'prudence') { target *= 0.85; qCount = Math.max(0, qCount - 1); }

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
    if (raceDay !== null) qDays = qCount ? wDays.filter((d) => d <= raceDay - 3).slice(0, 1) : [];
    else qDays = pickQualityDays(wDays, longDay, qCount);

    let longKm = 0;
    if (longDay !== null && wDays.includes(longDay)) {
      longKm = target * (wDays.length <= 3 ? 0.4 : wDays.length === 4 ? 0.35 : 0.3);
      longKm = Math.min(longKm, goal.longCap, deload || weekStatus.level !== 'ok' ? longPrev * 0.8 : longPrev + 2);
      longKm = Math.max(5, longKm);
      if (!deload && weekStatus.level === 'ok') longPrev = Math.max(longPrev, longKm);
    }

    const qualities = qDays.map((d, n) => ({ d, s: qualitySession(phase, goalKey, n, i, P, racePace, profile) }));
    const qKm = qualities.reduce((s, q) => s + q.s.km, 0);
    const easyDays = wDays.filter((d) => d !== longDay && d !== raceDay && !qDays.includes(d));
    const raceKm = raceDay !== null ? Math.round(goal.dist / 100) / 10 : 0;
    let easyKm = easyDays.length ? Math.max(4, (target - longKm - qKm - raceKm) / easyDays.length) : 0;
    if (longKm) easyKm = Math.min(easyKm, Math.max(4, longKm * 0.7));

    const out = [];
    let stridesGiven = false;
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, d);
      let session;
      if (d === raceDay) {
        session = { type: 'race', title: `Course : ${goal.label}`, km: raceKm, pace: racePace, desc: `Jour J ! Échauffement 10-15 min (sauf marathon : 5 min), départ prudent puis allure cible ${fmtPace(racePace)}/km. Temps estimé : ${fmtTime(racePace * raceKm)}.` };
      } else if (qDays.includes(d)) {
        const q = qualities.find((x) => x.d === d).s;
        session = { type: 'quality', ...q, km: Math.round(q.km) };
      } else if (d === longDay && longKm) {
        let desc = `Sortie longue en endurance fondamentale (${fmtPace(P.E)}-${fmtPace(P.Eslow)}/km). Hydrate-toi, teste ton ravitaillement.`;
        if (phase === 'spécifique' && ['semi', 'marathon'].includes(goalKey) && !deload)
          desc = `Sortie longue : ${Math.round(longKm * 0.65)} km en endurance puis les ${Math.round(longKm * 0.35)} derniers km à allure ${goalKey === 'semi' ? 'semi' : 'marathon'} (${fmtPace(racePace)}/km).`;
        if (profile.itb) desc += ' Essuie-glace : change de côté de route, limite les longues descentes, cadence courte et rapide.';
        session = { type: 'long', title: 'Sortie longue', km: Math.round(longKm), pace: P.E, desc };
      } else if (wDays.includes(d)) {
        const recovery = qDays.includes((d + 6) % 7) || (weekStatus.level === 'protection');
        const strides = !recovery && !stridesGiven && phase !== 'affûtage' && weekStatus.level === 'ok';
        if (strides) stridesGiven = true;
        const km = Math.round(recovery ? Math.max(4, easyKm * 0.8) : easyKm);
        session = recovery
          ? { type: 'easy', title: 'Footing récupération', km, pace: P.Eslow, desc: `Très facile, en aisance respiratoire totale (${fmtPace(P.Eslow)}/km ou plus lent).` }
          : { type: 'easy', title: 'Endurance fondamentale', km, pace: P.E, desc: `Footing en endurance fondamentale (${fmtPace(P.E)}-${fmtPace(P.Eslow)}/km), tu dois pouvoir parler.${strides ? ' Termine par 6 lignes droites de 80 m en accélération progressive.' : ''}` };
      } else {
        session = { type: 'rest', title: 'Repos', km: 0, desc: 'Pas de course. Marche, vélo tranquille ou natation possibles.' };
      }
      out.push({ date, ymd: ymd(date), session, routines: [] });
    }

    // Routines de renfo / mobilité
    const runDays = out.filter((x) => x.session.km > 0);
    runDays.forEach((x) => x.routines.push('post_run'));
    const light = out.filter((x) => ['rest', 'easy'].includes(x.session.type) && x.date.getTime() !== raceDate?.getTime());
    const notBeforeHard = light.filter((x) => {
      const next = out[weekday(x.date) + 1];
      return !next || !['quality', 'long', 'race'].includes(next.session.type);
    });
    const others = light.filter((x) => !notBeforeHard.includes(x));
    const spread = (pref, rest, n) => {
      const pool = (pref.length >= n ? pref : [...pref, ...rest.slice(0, n - pref.length)]).sort((a, b) => a.date - b.date);
      if (pool.length <= n) return pool;
      return Array.from({ length: n }, (_, k) => pool[Math.round((k * (pool.length - 1)) / Math.max(1, n - 1))]);
    };
    const renfoN = raceDay !== null ? 1 : weekStatus.level === 'protection' ? 4 : 3;
    if (profile.itb) spread(notBeforeHard, others, renfoN).forEach((x) => x.routines.push('itb'));
    if (profile.sciatique) out.forEach((x) => x.routines.unshift('sciatique')); // quotidien, court
    const coreN = profile.itb || raceDay !== null ? 1 : 2;
    spread(notBeforeHard.filter((x) => !x.routines.includes('itb')), others.filter((x) => !x.routines.includes('itb')), coreN).forEach((x) => x.routines.push('core'));

    weeks.push({
      start, phase, deload, status: weekStatus,
      targetKm: Math.round(out.reduce((s, x) => s + x.session.km, 0)),
      days: out,
    });
  }

  return { vdot, paces: P, racePace, goal, goalKey, raceDate, status, weeks, warnings, baseline };
}
