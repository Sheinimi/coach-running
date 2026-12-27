// Fiche détaillée d'une séance : étapes, allures, zones cardiaques, sensations, terrain, réglages montre.
import { fmtPace } from './vdot.js';

// Zones Garmin par défaut (% de la FC max) : Z1 50-60, Z2 60-70, Z3 70-80, Z4 80-90, Z5 90-100.
const zoneOf = (p) => (p < 0.6 ? 1 : p < 0.7 ? 2 : p < 0.8 ? 3 : p < 0.9 ? 4 : 5);

function hrTxt(lo, hi, hrMax) {
  const z1 = zoneOf(lo), z2 = zoneOf(Math.min(hi, 0.999) - 0.001);
  const zones = z1 === z2 ? `zone ${z1}` : `zones ${z1}-${z2}`;
  return hrMax ? `${Math.round(lo * hrMax)}-${Math.round(hi * hrMax)} bpm (${zones})` : `${Math.round(lo * 100)}-${Math.round(hi * 100)} % FC max (${zones})`;
}
const range = (a, b) => `${fmtPace(a)}-${fmtPace(b)}/km`;
const dur = (s) => (s >= 60 ? `${Math.floor(s / 60)}'${s % 60 ? String(Math.round(s % 60)).padStart(2, '0') : ''}` : `${Math.round(s)}"`);

const ZONES = {
  rec: { hr: [0.6, 0.7], rpe: '2/10', feel: 'Très facile, respiration totalement aisée.' },
  E: { hr: [0.65, 0.78], rpe: '3-4/10', feel: 'Tu peux tenir une conversation complète.' },
  wu: { hr: [0.6, 0.75], rpe: '3/10', feel: 'Progressif : commence très lentement.' },
  T: { hr: [0.86, 0.91], rpe: '6-7/10', feel: '« Confortablement difficile » : quelques phrases courtes.' },
  I: { hr: [0.92, 0.97], rpe: '8-9/10', feel: 'Difficile : quelques mots seulement. La FC monte en fin de fraction.' },
  R: { hr: null, rpe: '9/10', feel: 'Rapide mais relâché, foulée ample. Trop court pour se fier à la FC.' },
  hill: { hr: [0.88, 0.95], rpe: '8-9/10', feel: 'Dynamique, sur l\'avant du pied, bras actifs. FC atteinte en haut de côte.' },
  race5k: { hr: [0.93, 0.97], rpe: '8-9/10', feel: 'Difficile, tenable 20-30 min.' },
  race10k: { hr: [0.9, 0.94], rpe: '7-8/10', feel: 'Soutenu, tenable 45-60 min.' },
  racesemi: { hr: [0.86, 0.9], rpe: '6-7/10', feel: 'Soutenu mais contrôlé.' },
  racemarathon: { hr: [0.8, 0.86], rpe: '5-6/10', feel: 'Régulier, doit sembler presque facile au début.' },
};

function step(name, what, pace, zone, hrMax, note) {
  const z = ZONES[zone];
  return { name, what, pace, hr: z?.hr ? hrTxt(z.hr[0], z.hr[1], hrMax) : '–', rpe: z?.rpe || '', feel: z?.feel || '', note };
}

export function sessionDetail(s, P, hrMax, profile) {
  if (!s || s.type === 'rest') return null;
  const steps = [], terrain = [], watch = [];
  let total = 0;
  const itb = profile?.itb;
  const raceZone = (g) => ({ '5k': 'race5k', '10k': 'race10k', semi: 'racesemi', marathon: 'racemarathon' }[g] || 'race10k');

  if (s.loops) {
    // Simulation de backyard ou jour de course : une boucle toutes les heures.
    const loopKm = 6.7;
    const runMin = s.loopMin || 50;
    steps.push(step('Avant le départ', s.type === 'race' ? '10 min de marche + trot' : '5 min de marche', 'très facile', 'wu', hrMax, 'Pas de vrai échauffement : la première boucle en sert.'));
    steps.push(step(`Chaque boucle (× ${s.loops})`, `${loopKm} km en ≈ ${runMin} min`, `${fmtPace(s.pace)}/km de moyenne, marche comprise`, 'rec', hrMax, 'Cours le plat et les descentes douces, marche toutes les montées dès la 1re boucle. Si tu es en avance, ralentis : arriver trop tôt ne rapporte rien.'));
    steps.push({ name: 'Pause entre deux boucles', what: `≈ ${60 - runMin} min`, pace: '', hr: '', rpe: '', feel: '', note: 'Assieds-toi, bois 300-500 ml, mange 200-300 kcal (salé et sucré), règle tes affaires pour la boucle suivante, sois sur la ligne 2 min avant le départ.' });
    steps.push({ name: 'Après', what: '', pace: '', hr: '', rpe: '', feel: '', note: 'Mange dans l\'heure, étirements très doux, et une journée de repos ou de marche ensuite.' });
    total = s.loops * 60;
    terrain.push('Idéalement une boucle proche de celle de ta course (route ou trail, même dénivelé). Sinon une boucle de 6,7 km autour de chez toi, avec ta voiture ou ton sac comme « base » pour la pause.');
    if (itb) terrain.push('Essuie-glace : marche les descentes raides et change de côté de route à chaque boucle si la route est bombée.');
    watch.push('Lance une seule activité Course pour toute la séance et appuie sur Tour au départ de chaque boucle : tu verras ton temps par boucle. En course, active l\'économie de batterie si l\'épreuve dure plus de 10 h.');
    return { steps, terrain, watch, total };
  }

  if (s.rehab && s.minutes) {
    steps.push({ name: 'Avant', what: '5 min de marche rapide', pace: '', hr: '', rpe: '', feel: '', note: 'Pour chauffer le dos et les hanches en douceur.' });
    steps.push(step('Footing de reprise', `${s.minutes} min`, `${fmtPace(P.Eslow)}/km ou plus lent`, 'rec', hrMax, 'Au temps, pas à la distance. Petits pas, cadence rapide, buste droit. Gêne « Légère » acceptée ; si elle devient « Gênante » ou descend dans la jambe : marche et rentre.'));
    steps.push({ name: 'Après', what: '5-10 min', pace: '', hr: '', rpe: '', feel: '', note: 'Étirements doux (routine « après la course », sans étirer les ischios), puis note ta gêne demain matin.' });
    terrain.push('Plat et sol souple (chemin, parc) : pas de côtes ni de longues descentes, qui chargent le bas du dos.');
    watch.push('Activité Course, Auto Lap à 1 km. Regarde le chrono plutôt que l\'allure : le but est de tenir la durée, lentement.');
    return { steps, terrain, watch, total: s.minutes + 10 };
  }

  if (s.type === 'easy' || s.type === 'long') {
    const rec = s.recovery;
    const z = rec ? 'rec' : 'E';
    const pace = rec ? `${fmtPace(P.Eslow)}/km ou plus lent` : range(P.E, P.Eslow);
    const mainKm = s.finish ? s.km - s.finish.km : s.km;
    steps.push(step(rec ? 'Footing de récupération' : s.type === 'long' ? 'Sortie longue' : 'Footing', `${mainKm} km`, pace, z, hrMax, 'Les 10 premières minutes encore plus lentement.'));
    if (s.finish) steps.push(step('Fin de sortie à allure course', `${s.finish.km} derniers km`, `${fmtPace(s.finish.pace)}/km`, raceZone(s.finish.goal), hrMax, 'Seulement si les jambes sont bonnes ; sinon reste en endurance.'));
    if (s.strides) steps.push(step('Lignes droites', '6 × 80 m', `accélération jusqu'à ~${fmtPace(P.R)}/km`, 'R', hrMax, 'Retour en marchant entre chaque. Relâché, pas un sprint.'));
    steps.push({ name: 'Après', what: '5-10 min', pace: '', hr: '', rpe: '', feel: '', note: 'Étirements doux (routine « après la course »).' });
    total = s.km * (rec ? P.Eslow : (P.E + P.Eslow) / 2) / 60;
    terrain.push(s.type === 'long' ? 'Parcours plat ou légèrement vallonné, sans arrêts fréquents. Prévois de l\'eau au-delà d\'1h15.' : 'N\'importe quel terrain roulant ; le chemin est idéal pour les articulations.');
    watch.push('Auto Lap à 1 km : parfait pour ce type de séance, rien à changer.');
  } else if (s.type === 'quality' && s.work) {
    const w = s.work;
    steps.push(step('Échauffement', '15-20 min', range(P.E, P.Eslow), 'wu', hrMax, 'Commence au ralenti les 5 premières minutes.'));
    steps.push({ name: 'Éducatifs', what: '5 min', pace: '', hr: '', rpe: '', feel: '', note: 'Montées de genoux, talons-fesses, pas chassés (2 × 20 m chacun), puis 3 accélérations progressives de 80 m.' });
    total = 17 + 5 + 10;
    if (w.kind === 'hill' && w.dur >= 90) {
      steps.push(step('Corps de séance', `${w.reps} × ${dur(w.dur)} de montée en marche rapide`, 'marche la plus rapide possible, sans courir', 'T', hrMax, 'Buste légèrement penché, petits pas rapides, mains sur les cuisses si c\'est raide.'));
      steps.push(step('Récupération', 'redescente', 'trot très lent', 'rec', hrMax, 'Descentes au pas si le genou tire.'));
      total += (w.reps * (w.dur + 90)) / 60;
      terrain.push('Côte de 8 à 15 %, assez longue pour monter 2 min (≈ 25 à 40 m de D+). Un sentier ou une rue très pentue fait l\'affaire.');
    } else if (w.kind === 'hill') {
      const climbM = Math.round((w.dur * 1000) / (P.I * 1.25) / 10) * 10; // ~25 % plus lent qu'à plat
      const dplus = Math.round(climbM * 0.065);
      steps.push(step('Corps de séance', `${w.reps} × ${dur(w.dur)} en montée`, 'au ressenti : l\'allure ne compte pas en côte', 'hill', hrMax, `≈ ${climbM} m de montée par répétition.`));
      steps.push(step('Récupération', 'redescente', 'marche ou trot très lent', 'rec', hrMax, 'Repars quand le souffle est revenu (≈ 1\'-1\'30).'));
      total += (w.reps * (w.dur + 80)) / 60;
      terrain.push(`Côte régulière de 5 à 8 % de pente et d'au moins ${climbM + 30} m : environ ${dplus} m de D+ par répétition, ${dplus * w.reps} m au total. Une rue en pente ou un chemin roulant ; évite les pentes de plus de 10 % qui cassent la foulée.`);
      if (itb) terrain.push('Essuie-glace : la descente est le moment à risque. Redescends en marchant si le genou tire.');
    } else {
      const repTime = w.dur || ((w.dist / 1000) * w.pace);
      const what = w.dur ? `${w.reps} × ${dur(w.dur)}` : `${w.reps} × ${w.dist >= 1000 ? w.dist / 1000 + ' km' : w.dist + ' m'}`;
      const zone = w.zone === 'race' ? raceZone(w.goal) : w.zone;
      const label = w.kind === 'effort' ? 'Corps de séance (fartlek)' : 'Corps de séance';
      steps.push(step(label, what, `${fmtPace(w.pace)}/km${w.dist ? ` (≈ ${dur(Math.round(repTime))} par fraction)` : ''}`, zone, hrMax,
        w.zone === 'I' ? 'Les premières à la limite basse de l\'allure : la dernière doit être aussi rapide que la première.' : 'Allure régulière du début à la fin de chaque fraction.'));
      steps.push(step('Récupération entre fractions', dur(w.rec), `trot très lent (${fmtPace(P.Eslow + 30)}/km ou plus)`, 'rec', hrMax, 'Ne t\'arrête pas complètement ; marche si besoin.'));
      total += (w.reps * (repTime + w.rec)) / 60;
      terrain.push(w.kind === 'effort'
        ? 'Parc, chemin ou route peu fréquentée, plat ou légèrement vallonné. Pars au chrono, pas à la distance.'
        : 'Piste d\'athlétisme idéale (400 m le tour), sinon une portion plate et sans arrêts (feux, croisements) de 1 km au moins.');
      if (itb) terrain.push('Essuie-glace : sur piste, change de sens de rotation à chaque séance.');
    }
    steps.push(step('Retour au calme', '10 min', `${fmtPace(P.Eslow)}/km ou plus lent`, 'rec', hrMax, 'Puis la routine d\'étirements.'));
    watch.push('Le plus simple sur ta Venu 2 Plus : crée la séance dans Garmin Connect (Entraînement et planification → Entraînements → Créer → Course), avec une étape par bloc ci-dessus, puis envoie-la sur la montre. Elle te guide (bips, allure cible) et chaque étape devient un tour : l\'analyse sera parfaite.');
    watch.push('Sinon : désactive l\'Auto Lap pour cette séance et appuie sur le bouton du bas (B) au début et à la fin de chaque effort. Si aucun tour n\'est créé, active « Touche Lap » dans les paramètres de l\'activité Course.');
  } else if (s.type === 'race') {
    steps.push(step('Échauffement', s.km > 30 ? '5 min de trot' : '15 min + 3 accélérations', range(P.E, P.Eslow), 'wu', hrMax, 'Termine 10 min avant le départ.'));
    steps.push(step('Course', `${s.km} km`, `${fmtPace(s.pace)}/km`, raceZone(profile?.goal), hrMax, 'Premier km 5 s/km plus lent que l\'objectif, puis allure cible. Accélère seulement dans le dernier quart si tu te sens bien.'));
    total = (s.km * s.pace) / 60 + 15;
    terrain.push('Repère le parcours (dénivelé, ravitaillements) la veille.');
    watch.push('Auto Lap 1 km : chaque bip te donne ton allure du kilomètre, compare à la cible.');
  }

  return { steps, terrain, watch, total: Math.round(total / 5) * 5 };
}

export function detailText(d) {
  if (!d) return '';
  return [
    ...d.steps.map((x) => `• ${x.name}${x.what ? ` : ${x.what}` : ''}${x.pace ? `, ${x.pace}` : ''}${x.hr && x.hr !== '–' ? `, FC ${x.hr}` : ''}${x.note ? `. ${x.note}` : ''}`),
    d.terrain.length ? `Terrain : ${d.terrain.join(' ')}` : '',
    `Durée totale ≈ ${d.total} min`,
  ].filter(Boolean).join('\n');
}
