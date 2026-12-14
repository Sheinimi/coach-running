// Retour après séance : compare ce qui a été fait (intervals.icu) avec ce qui était prévu.
// Règles simples et explicables, pas d'IA.
import { fmtPace } from './vdot.js';

export const FEELINGS = { 1: '😌 Facile', 2: '🙂 Correct', 3: '😤 Dur', 4: '🥵 Trop dur' };

const paceOf = (speed) => (speed > 0 ? 1000 / speed : null);
const pct = (x) => `${Math.round(x * 100)} %`;

/** Sépare une liste en deux groupes au plus grand écart de la valeur ; renvoie le groupe haut. */
function upperGroup(list, key) {
  const vals = list.map(key).sort((a, b) => a - b);
  let gap = 0, cut = null;
  for (let i = 1; i < vals.length; i++) if (vals[i] - vals[i - 1] > gap) { gap = vals[i] - vals[i - 1]; cut = (vals[i] + vals[i - 1]) / 2; }
  // Écart trop faible : ce sont toutes de vraies répétitions, on ne coupe pas.
  if (cut === null || gap < 0.25 * vals[vals.length - 1]) return list;
  return list.filter((x) => key(x) > cut);
}

/** Écarte les tours qui ont la bonne durée mais ne sont pas des efforts :
 *  en côte, ceux qui ne montent pas ; partout, ceux nettement plus lents que les autres efforts. */
function consistent(list, work) {
  let out = list;
  if (work?.kind === 'hill' && out.some((x) => x.elev >= 3)) out = out.filter((x) => x.elev >= 2);
  const speeds = out.map((x) => x.speed).filter((v) => v > 0).sort((a, b) => a - b);
  if (speeds.length >= 3) {
    const med = speeds[Math.floor(speeds.length / 2)];
    out = out.filter((x) => !x.speed || x.speed >= med * 0.8);
  }
  return out;
}

function workIntervals(detail, work) {
  const ivs = (detail?.intervals || []).filter((x) => x.time > 0);
  if (!ivs.length) return [];
  const typed = ivs.filter((x) => /WORK/i.test(x.type));
  const recTyped = ivs.some((x) => /REC|REST/i.test(x.type));
  let w = typed.length && recTyped ? typed : ivs; // si tout est « WORK », le typage ne nous apprend rien

  // Retire échauffement / retour au calme / tours Auto Lap : bien plus longs qu'une répétition.
  const repTime = work?.dur || (work?.dist && work?.pace ? (work.dist / 1000) * work.pace : 300);
  w = w.filter((x) => x.time <= Math.max(repTime * 2.5, 150));
  if (work?.kind === 'hill') w = w.filter((x) => x.time >= 10);

  // Tours manuels début/fin d'effort : efforts et récupérations alternent.
  if (w.length >= 3 && work?.reps && w.length >= work.reps * 1.4) {
    // 1) Chaque tour proche de la répétition prévue (durée ou distance) est un effort.
    const near = (x) => (work.dist ? Math.abs(x.dist - work.dist) / work.dist < 0.3 : Math.abs(x.time - repTime) / repTime < 0.5);
    const byTarget = consistent(w.filter(near), work);
    if (byTarget.length >= work.reps * 0.5 && byTarget.length <= work.reps * 1.4) return byTarget;
    // 2) Alternance stricte : on garde la moitié (paire ou impaire) la plus proche de la cible.
    const even = w.filter((_, i) => i % 2 === 0), odd = w.filter((_, i) => i % 2 === 1);
    const miss = (g) => g.reduce((s, x) => s + (work.dist ? Math.abs(x.dist - work.dist) / work.dist : Math.abs(x.time - repTime) / repTime), 0) / g.length;
    const best = miss(even) <= miss(odd) ? even : odd;
    if (Math.abs(miss(even) - miss(odd)) > 0.3) return best;
    // 3) Dernier recours : le groupe qui monte le plus (côtes) ou qui va le plus vite.
    const climbs = work.kind === 'hill' && w.some((x) => x.elev > 2);
    w = climbs ? upperGroup(w, (x) => x.elev / x.time) : upperGroup(w, (x) => x.speed);
  } else if (!(typed.length && recTyped) && w.length >= 4) {
    const avg = w.reduce((s, x) => s + x.speed, 0) / w.length;
    const fast = w.filter((x) => x.speed > avg * 1.08);
    if (fast.length >= 2) w = fast;
  }
  return w;
}

/**
 * @param planned  séance prévue ({ type, title, km, pace, work })
 * @param runs     courses du jour
 * @param detail   détail intervals.icu de la course principale (peut être null)
 * @param P        allures d'entraînement
 * @param feeling  ressenti 1-4 (peut être null)
 */
export function sessionFeedback(planned, runs, detail, P, profile, feeling) {
  if (!runs.length) return null;
  const km = runs.reduce((s, r) => s + r.distance, 0) / 1000;
  const main = runs.reduce((a, b) => (b.distance > a.distance ? b : a));
  const pace = main.moving_time / (main.distance / 1000);
  const hr = detail?.avgHr || main.average_heartrate || null;
  const lthr = detail?.lthr;
  const hrMax = detail?.maxHrAthlete;
  const good = [], warn = [], advice = [];
  let score = 10;

  // --- Séance non prévue ---
  if (!planned || planned.type === 'rest') {
    warn.push(`Sortie non prévue (${km.toFixed(1)} km).`);
    if (pace < P.Efast - 5) { score -= 2; advice.push('Un jour de repos sert à récupérer : si tu cours quand même, reste en endurance facile.'); }
    else advice.push('Pas de souci si c\'était facile ; la charge est prise en compte pour la suite du plan.');
    if (profile.itb && km > 8) advice.push('Avec l\'essuie-glace, évite d\'ajouter du volume non prévu.');
    return { ...finish(score - 2, good, warn, advice, feeling, planned), verdict: 'Sortie hors plan' };
  }

  // --- Distance ---
  if (planned.km) {
    const r = km / planned.km;
    if (r >= 0.85 && r <= 1.15) good.push(`Distance respectée : ${km.toFixed(1)} km pour ${planned.km} prévus.`);
    else if (r > 1.15) {
      score -= r > 1.3 ? 3 : 1;
      warn.push(`Plus long que prévu : ${km.toFixed(1)} km au lieu de ${planned.km} (${pct(r)}).`);
      advice.push(profile.itb ? 'Respecte la distance : c\'est l\'augmentation trop rapide du volume qui réveille l\'essuie-glace.' : 'Respecte la distance prévue : la progression est calculée pour limiter le risque de blessure.');
    } else {
      score -= r < 0.6 ? 2 : 1;
      warn.push(`Séance écourtée : ${km.toFixed(1)} km sur ${planned.km} prévus.`);
      advice.push('Pas grave ponctuellement. Si c\'était à cause d\'une douleur ou de la fatigue, note-le dans « Comment tu te sens » : le plan s\'adaptera.');
    }
  }

  // --- Intensité selon le type ---
  const hrTooHigh = (limitLthr, limitMax) => (hr && lthr ? hr > lthr * limitLthr : hr && hrMax ? hr > hrMax * limitMax : null);
  if (planned.type === 'easy' || planned.type === 'long') {
    const limit = (planned.title.includes('récup') ? P.E : P.Efast) - 5;
    if (pace < limit) {
      score -= pace < limit - 20 ? 3 : 2;
      warn.push(`Allure moyenne ${fmtPace(pace)}/km : trop rapide pour de l'endurance (vise ${fmtPace(P.Efast)}-${fmtPace(P.Eslow)}/km).`);
      advice.push('Ralentis tes footings : c\'est en restant vraiment facile qu\'on construit l\'endurance et qu\'on garde de la fraîcheur pour les séances dures.');
    } else good.push(`Allure ${fmtPace(pace)}/km : bien dans la zone d'endurance.`);
    const high = hrTooHigh(0.9, 0.8);
    if (high === true) { score -= 1; warn.push(`Fréquence cardiaque moyenne ${Math.round(hr)} bpm : un peu haute pour une sortie facile.`); }
    else if (high === false) good.push(`Fréquence cardiaque maîtrisée (${Math.round(hr)} bpm).`);
    if (planned.type === 'long' && (detail?.elev || main.total_elevation_gain || 0) / km > 25 && profile.itb)
      advice.push('Beaucoup de dénivelé sur cette sortie longue : attention aux descentes avec l\'essuie-glace.');
  } else if (planned.type === 'quality' && planned.work) {
    const w = planned.work;
    const reps = workIntervals(detail, w);
    if (!detail) {
      warn.push('Détail des fractions pas encore disponible : resynchronise dans quelques minutes.');
      score -= 1;
    } else if (!reps.length) {
      score -= 2;
      warn.push('Fractions non détectées dans l\'activité.');
      advice.push('Appuie sur le bouton « Tour » de ta montre au début et à la fin de chaque effort, ou programme la séance sur la montre : l\'analyse sera bien plus précise.');
    } else {
      const n = reps.length;
      if (Math.abs(n - w.reps) <= 1) good.push(`${n} répétitions réalisées (${w.reps} prévues).`);
      else if (n < w.reps) { score -= 2; warn.push(`${n} répétitions détectées sur ${w.reps} prévues.`); }
      else { score -= 1; warn.push(`${n} répétitions détectées, ${w.reps} étaient prévues.`); }

      if (w.kind === 'hill') {
        const avgDur = reps.reduce((s, x) => s + x.time, 0) / n;
        if (avgDur > w.dur * 1.6) { score -= 1; warn.push(`Efforts de ${Math.round(avgDur)} s en moyenne : plus longs que les ${w.dur} s prévues.`); advice.push('Des côtes courtes doivent rester courtes et explosives : stoppe l\'effort au bout de 30 s, même en milieu de pente.'); }
        else good.push(`Efforts courts comme prévu (${Math.round(avgDur)} s en moyenne).`);
      }
      if (n >= 4 && reps.every((x) => x.speed > 0)) {
        const first = (reps[0].speed + reps[1].speed) / 2;
        const last = (reps[n - 1].speed + reps[n - 2].speed) / 2;
        const drop = 1 - last / first;
        if (drop > 0.07) {
          score -= 2;
          warn.push(`Grosse baisse de vitesse sur la fin (−${pct(drop)} entre les premières et les dernières).`);
          advice.push(w.kind === 'hill' ? 'Pars moins vite sur les premières côtes : l\'objectif est de faire la dernière aussi bien que la première.' : `Pars plus prudemment sur les premières répétitions, ou fais-en ${Math.max(2, w.reps - 1)} la prochaine fois.`);
        } else if (drop < -0.07) {
          good.push('Tu as accéléré au fil des répétitions : bonne gestion, tu peux partir un peu plus vite la prochaine fois.');
        } else good.push('Répétitions régulières du début à la fin.');
      }
      if (w.kind === 'pace' && w.pace) {
        const avgPace = paceOf(reps.reduce((s, x) => s + x.speed, 0) / n);
        const diff = (avgPace - w.pace) / w.pace;
        if (Math.abs(diff) <= 0.03) good.push(`Allure des fractions ${fmtPace(avgPace)}/km : dans la cible (${fmtPace(w.pace)}).`);
        else if (diff < 0) {
          score -= diff < -0.06 ? 2 : 1;
          warn.push(`Fractions à ${fmtPace(avgPace)}/km : plus rapides que la cible (${fmtPace(w.pace)}).`);
          advice.push('Aller plus vite que prévu fatigue sans apporter plus : respecte l\'allure cible. Si tout te semble facile, renseigne un record plus récent dans le questionnaire.');
        } else {
          score -= diff > 0.06 ? 2 : 1;
          warn.push(`Fractions à ${fmtPace(avgPace)}/km : plus lentes que la cible (${fmtPace(w.pace)}).`);
          advice.push('Si c\'était un jour sans, pas d\'inquiétude. Si ça se répète, tes allures sont peut-être trop ambitieuses : ajuste tes records dans le questionnaire.');
        }
      }
      if (w.kind === 'hill' && n >= 3 && reps[0].hr && reps[n - 1].hr && Math.abs(reps[n - 1].hr - reps[0].hr) >= 3) {
        good.push(`Fréquence cardiaque : ${Math.round(reps[0].hr)} → ${Math.round(reps[n - 1].hr)} bpm de la première à la dernière côte.`);
      }
    }
    if (profile.itb && w.kind === 'hill') advice.push('Pense à redescendre en marchant ou en trottinant très doucement.');
  } else if (planned.type === 'race') {
    good.push(`Course terminée : ${km.toFixed(1)} km à ${fmtPace(pace)}/km de moyenne. Bravo !`);
    advice.push('Récupère : 2-3 jours sans intensité, et refais le questionnaire pour choisir ton prochain objectif.');
  }

  return { ...finish(score, good, warn, advice, feeling, planned), raw: detail?.intervals || [], used: planned.work ? workIntervals(detail, planned.work) : [] };
}

function finish(score, good, warn, advice, feeling, planned) {
  if (feeling === 4) {
    score -= 1;
    advice.push(planned?.type === 'quality'
      ? 'Séance ressentie trop dure : si ça se répète, le plan baissera l\'intensité automatiquement.'
      : 'Une sortie facile ne devrait pas être ressentie trop dure : fatigue, sommeil, autres sports ? Lève le pied demain si besoin.');
  } else if (feeling === 3 && planned && ['easy', 'long'].includes(planned.type)) {
    advice.push('Ressentie dure alors qu\'elle devait être facile : ralentis la prochaine fois.');
  }
  if (warn.length) score = Math.min(score, 8);
  score = Math.max(0, Math.min(10, Math.round(score)));
  const verdict = score >= 9 ? 'Séance parfaitement respectée' : score >= 7 ? 'Bonne séance' : score >= 5 ? 'Séance correcte, à ajuster' : 'Séance éloignée du plan';
  return { score, verdict, good, warn, advice: [...new Set(advice)].slice(0, 3) };
}
