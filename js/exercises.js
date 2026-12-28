// Bibliothèque d'exercices et routines.
// Ces routines sont des bases classiques de prévention ; elles ne remplacent pas l'avis
// d'un kiné ou d'un médecin, surtout en cas de douleur qui irradie, d'engourdissement ou de faiblesse.

import { UPPER_EX, LADDERS, ladderStep } from './upper.js';

export const EXERCISES = {
  // --- Hanches / syndrome de l'essuie-glace (bandelette ilio-tibiale) ---
  clamshell: {
    name: 'Clamshell avec élastique',
    dose: '3 × 15 par côté',
    how: 'Allongé sur le côté, genoux fléchis à 45°, élastique au-dessus des genoux. Ouvre le genou du dessus sans faire basculer le bassin vers l\'arrière, puis redescends lentement.',
    tip: 'Pieds collés, bassin immobile : tu dois sentir le côté de la fesse travailler.',
  },
  abduction_couche: {
    name: 'Abduction de hanche allongé',
    dose: '3 × 12 par côté',
    how: 'Allongé sur le côté, jambe du dessous fléchie. Monte la jambe du dessus tendue, légèrement en arrière du corps, pointe de pied vers l\'avant ou un peu vers le bas. 2 s en haut, descente en 3 s.',
    tip: 'Si tu sens surtout l\'avant de la hanche, recule davantage la jambe.',
  },
  planche_laterale_abd: {
    name: 'Planche latérale + levée de jambe',
    dose: '3 × 8 levées par côté',
    how: 'En planche latérale sur l\'avant-bras (genoux au sol pour commencer), corps aligné. Lève la jambe du dessus de 20-30 cm puis redescends.',
    tip: 'Hanches hautes et alignées, ne pas basculer vers l\'avant.',
  },
  pont_unilateral: {
    name: 'Pont fessier unipodal',
    dose: '3 × 10 par côté',
    how: 'Sur le dos, un pied au sol, l\'autre jambe tendue. Pousse dans le talon pour monter le bassin, 2 s en haut, descends lentement.',
    tip: 'Le bassin reste horizontal : il ne doit pas pencher du côté de la jambe levée.',
  },
  monster_walk: {
    name: 'Marche latérale élastique (monster walk)',
    dose: '3 × 10 pas dans chaque sens',
    how: 'Élastique autour des chevilles ou au-dessus des genoux, demi-flexion, dos droit. Pas chassés latéraux en gardant l\'élastique tendu.',
    tip: 'Genoux dans l\'axe des pieds, ne pas les laisser rentrer.',
  },
  hip_hike: {
    name: 'Élévation du bassin sur marche (hip hike)',
    dose: '3 × 12 par côté',
    how: 'Debout sur une marche sur une jambe, l\'autre dans le vide. Laisse descendre le bassin côté libre, puis remonte-le en contractant la fesse de la jambe d\'appui. Jambes tendues.',
    tip: 'Mouvement petit et contrôlé : c\'est le moyen fessier qui travaille.',
  },
  step_down: {
    name: 'Descente de marche contrôlée (step-down)',
    dose: '3 × 10 par côté',
    how: 'Debout sur une marche, descends lentement le talon libre vers le sol en fléchissant la jambe d\'appui, puis remonte.',
    tip: 'Regarde ton genou dans un miroir : il reste au-dessus du 2e orteil, sans rentrer vers l\'intérieur.',
  },
  squat_bulgare: {
    name: 'Squat bulgare',
    dose: '3 × 8 par côté',
    how: 'Pied arrière posé sur une chaise, descends verticalement jusqu\'à ce que la cuisse avant soit presque parallèle au sol, remonte en poussant dans le talon avant.',
    tip: 'Ajoute des haltères quand 3 × 12 devient facile.',
  },

  // --- Dos / sciatique ---
  glissement_sciatique: {
    name: 'Glissement neural du nerf sciatique',
    dose: '2 × 10 par côté, doucement',
    how: 'Assis au bord d\'une chaise, dos droit. Tends la jambe en ramenant la pointe de pied vers toi ET lève la tête (regard au plafond). Puis fléchis le genou en baissant la tête. Le nerf « glisse » sans être mis en tension.',
    tip: 'Une légère sensation de tiraillement est acceptable ; arrête si les symptômes augmentent ou persistent après.',
    caution: true,
  },
  chat_vache: {
    name: 'Chat-vache',
    dose: '10 cycles lents',
    how: 'À quatre pattes, arrondis le dos en expirant puis creuse-le doucement en inspirant, sans forcer en fin d\'amplitude.',
    tip: 'Il s\'agit de mobiliser, pas d\'étirer.',
  },
  curl_up_mcgill: {
    name: 'Curl-up McGill',
    dose: '3 séries de 5 × 10 s',
    how: 'Sur le dos, une jambe fléchie, l\'autre tendue, mains sous le creux des reins. Décolle à peine la tête et les épaules du sol, en bloc, maintiens 10 s.',
    tip: 'La nuque ne bouge pas : imagine que ta tête repose sur une balance.',
  },
  bird_dog: {
    name: 'Bird dog',
    dose: '3 × 8 par côté, 5 s de maintien',
    how: 'À quatre pattes, tends le bras et la jambe opposés jusqu\'à l\'horizontale, maintiens 5 s, reviens sans poser puis repars.',
    tip: 'Dos neutre : un verre d\'eau posé sur tes lombaires ne doit pas tomber.',
  },
  planche_laterale_mcgill: {
    name: 'Planche latérale (McGill)',
    dose: '3 × 15-20 s par côté',
    how: 'Sur l\'avant-bras, genoux fléchis (ou jambes tendues si facile), bassin aligné avec les épaules.',
    tip: 'Plusieurs maintiens courts valent mieux qu\'un long maintien tremblant.',
  },
  dead_bug: {
    name: 'Dead bug',
    dose: '3 × 8 par côté',
    how: 'Sur le dos, bras vers le plafond, hanches et genoux à 90°. Allonge lentement un bras et la jambe opposée sans que le bas du dos ne décolle du sol.',
    tip: 'Expire pendant l\'extension.',
  },
  piriforme: {
    name: 'Étirement du piriforme (figure 4)',
    dose: '2 × 30 s par côté',
    how: 'Sur le dos, cheville posée sur le genou opposé. Attrape l\'arrière de la cuisse d\'appui et ramène-la vers toi.',
    tip: 'Étirement doux dans la fesse. S\'il déclenche une douleur qui descend dans la jambe, réduis l\'amplitude.',
    caution: true,
  },
  extension_couche: {
    name: 'Extension sur les coudes (McKenzie)',
    dose: '1 × 10, ou 1-2 min maintenu',
    how: 'Allongé sur le ventre, monte doucement sur les avant-bras en laissant le ventre et le bassin au sol.',
    tip: 'À garder seulement si la douleur dans la jambe diminue ou remonte vers le dos. Si elle descend ou augmente : stop.',
    caution: true,
  },

  // --- Renfo coureur général ---
  mollets_excentriques: {
    name: 'Montées de mollets unipodales',
    dose: '3 × 15 par côté',
    how: 'Sur le bord d\'une marche, monte sur la pointe d\'un pied, puis descends lentement (3 s) sous le niveau de la marche.',
    tip: 'Fais une série genou tendu et une série genou légèrement fléchi.',
  },
  fentes_marchees: {
    name: 'Fentes avant',
    dose: '3 × 10 par côté',
    how: 'Grand pas en avant, descends le genou arrière près du sol, buste droit, repousse pour revenir.',
    tip: 'Genou avant dans l\'axe du pied.',
  },
  pont_iso: {
    name: 'Pont fessier isométrique',
    dose: '3 × 30 s',
    how: 'Sur le dos, genoux fléchis, pieds à plat. Monte le bassin jusqu\'à aligner genoux, hanches et épaules, puis tiens la position sans bouger en serrant les fesses.',
    tip: 'Respire normalement pendant le maintien. L\'isométrie (effort sans mouvement) est idéale pour construire de la force sans irriter le genou ni le dos.',
  },
  ischio_iso: {
    name: 'Ischios isométriques sur chaise',
    dose: '3 × 30 s',
    how: 'Sur le dos, talons posés sur une chaise, genoux pliés à environ 90°. Appuie les talons vers le bas et vers toi (comme pour les ramener vers tes fesses), sans bouger, en serrant l\'arrière des cuisses.',
    tip: 'Monte le bassin de quelques centimètres pour intensifier. Genoux pliés, le nerf sciatique n\'est pas mis en tension : c\'est compatible avec ta sciatique.',
    caution: true,
  },
  planche: {
    name: 'Planche ventrale',
    dose: '3 × 30-45 s',
    how: 'Sur les avant-bras et les pointes de pied, corps aligné, fessiers et abdos contractés.',
    tip: 'Ne laisse pas les hanches s\'affaisser.',
  },
  equilibre: {
    name: 'Équilibre unipodal',
    dose: '3 × 30 s par côté',
    how: 'Debout sur une jambe, genou légèrement fléchi. Progression : yeux fermés, ou sur coussin.',
    tip: 'Pied « actif » : arche du pied remontée.',
  },

  // --- Activation avant séance (dose légère) ---
  act_pont: {
    name: 'Pont fessier (activation)',
    dose: '2 × 10',
    how: 'Sur le dos, pieds au sol, monte le bassin en serrant les fessiers, 2 s en haut.',
    tip: 'Léger : on réveille les fessiers, on ne les fatigue pas.',
  },
  act_clamshell: {
    name: 'Clamshell (activation)',
    dose: '1 × 15 par côté',
    how: 'Comme dans la routine hanches, sans élastique ou avec un élastique léger.',
    tip: 'Tu dois sentir le côté de la fesse chauffer, sans brûlure.',
  },
  act_monster: {
    name: 'Pas latéraux élastique (activation)',
    dose: '1 × 10 pas dans chaque sens',
    how: 'Demi-flexion, élastique aux chevilles ou au-dessus des genoux, pas chassés lents.',
    tip: 'Genoux dans l\'axe des pieds.',
  },

  // --- Étirements / mobilité après course ---
  etirement_mollets: {
    name: 'Étirement des mollets',
    dose: '30 s par côté (jambe tendue puis fléchie)',
    how: 'Mains contre un mur, jambe arrière tendue talon au sol, puis genou arrière fléchi.',
    tip: 'Sans à-coups.',
  },
  etirement_quadri: {
    name: 'Étirement des quadriceps',
    dose: '30 s par côté',
    how: 'Debout, attrape ta cheville et ramène le talon vers la fesse, genoux serrés, bassin en rétroversion.',
    tip: 'Tiens-toi à un mur si besoin.',
  },
  etirement_flechisseurs: {
    name: 'Fléchisseurs de hanche (fente basse)',
    dose: '30 s par côté',
    how: 'Un genou au sol, l\'autre pied devant. Serre la fesse du côté du genou au sol et avance doucement le bassin.',
    tip: 'Bras du côté étiré vers le haut et légère inclinaison opposée pour cibler le TFL.',
  },
  etirement_ischios: {
    name: 'Étirement des ischio-jambiers (doux)',
    dose: '30 s par côté',
    how: 'Talon posé sur une marche basse, jambe tendue, penche-toi en avant dos droit en basculant le bassin.',
    tip: 'Garde le dos droit : c\'est le bassin qui bascule, pas le dos qui s\'enroule.',
    avoid: ['sciatique'],
    avoidWhy: 'Un étirement maintenu des ischio-jambiers met aussi le nerf sciatique en tension : il est retiré de tes routines. Les glissements neuraux de la routine dos le remplacent.',
  },
  etirement_tfl: {
    name: 'Étirement fessier / TFL debout',
    dose: '30 s par côté',
    how: 'Croise la jambe à étirer derrière l\'autre, pousse la hanche vers l\'extérieur et penche le buste du côté opposé, bras au-dessus de la tête.',
    tip: 'La bandelette elle-même s\'étire très peu : on vise surtout le TFL et le fessier.',
  },
  rouleau_fessiers: {
    name: 'Rouleau de massage : fessiers et TFL',
    dose: '1 min par zone',
    how: 'Rouleau sous la fesse (cheville sur le genou opposé), puis sous l\'avant-côté de la hanche (TFL).',
    tip: 'Éviter de rouler fort directement sur la bandelette ou l\'extérieur du genou douloureux.',
  },
};

export const ROUTINES = {
  activation: {
    name: 'Activation hanches',
    duration: '5 min',
    icon: '⚡',
    when: 'Juste avant l\'échauffement de ta séance.',
    ex: ['act_pont', 'act_clamshell', 'act_monster'],
  },
  post_run: {
    name: 'Étirements après la course',
    duration: '8 min',
    icon: '🧘',
    when: 'Juste après la course. Après une séance dure ou une sortie longue : étirements courts (20-30 s) et doux, sans forcer.',
    ex: ['etirement_mollets', 'etirement_quadri', 'etirement_flechisseurs', 'etirement_ischios', 'etirement_tfl'],
  },
  itb: {
    name: 'Renfo hanches (essuie-glace)',
    duration: '20 min',
    icon: '🦵',
    when: 'Après ton footing ou plus tard dans la journée, jamais juste avant une séance. Un jour de repos, quand tu veux.',
    ex: ['clamshell', 'abduction_couche', 'planche_laterale_abd', 'pont_unilateral', 'monster_walk', 'hip_hike', 'step_down', 'rouleau_fessiers'],
  },
  sciatique: {
    name: 'Routine dos / sciatique',
    duration: '12 min',
    icon: '🌿',
    when: 'Quand tu veux, sauf dans l\'heure qui suit le réveil (les disques sont alors plus gonflés et plus sensibles).',
    ex: ['glissement_sciatique', 'chat_vache', 'curl_up_mcgill', 'bird_dog', 'planche_laterale_mcgill', 'piriforme'],
  },
  sciatique_doux: {
    name: 'Dos apaisé (reprise sciatique)',
    duration: '10 min',
    icon: '🩹',
    when: 'Chaque jour, idéalement 2 fois (matin et soir), mais pas dans l\'heure qui suit le réveil. Toujours sans douleur : un exercice qui fait descendre la gêne dans la jambe est mis de côté.',
    ex: ['glissement_sciatique', 'chat_vache', 'curl_up_mcgill', 'bird_dog', 'pont_iso'],
  },
  sciatique_renfo: {
    name: 'Renfo reprise sciatique',
    duration: '20 min',
    icon: '🏋️',
    when: 'Un jour sans course de préférence, ou plusieurs heures après ton footing. Effort modéré : la gêne ne doit pas dépasser « Légère » pendant ni le lendemain.',
    ex: ['pont_iso', 'ischio_iso', 'clamshell', 'dead_bug', 'mollets_excentriques'],
  },
  haut_a: {
    name: 'Haut du corps A',
    duration: '25 min',
    icon: '🏋️',
    when: 'Quand tu veux dans la journée, même un jour de footing. 60 s de récupération entre les séries.',
    ex: ['push', 'pull', 'shoulders', 'posture'],
    ladders: true,
  },
  haut_b: {
    name: 'Haut du corps B',
    duration: '25 min',
    icon: '🏋️',
    when: 'Quand tu veux dans la journée, même un jour de footing. 60 s de récupération entre les séries.',
    ex: ['push', 'pull', 'biceps', 'triceps'],
    ladders: true,
  },
  core: {
    name: 'Renfo coureur',
    duration: '25 min',
    icon: '💪',
    when: 'Après ton footing ou plus tard dans la journée, jamais juste avant une séance. Un jour de repos, quand tu veux.',
    ex: ['mollets_excentriques', 'fentes_marchees', 'squat_bulgare', 'pont_iso', 'ischio_iso', 'planche', 'dead_bug', 'equilibre'],
  },
};

Object.assign(EXERCISES, UPPER_EX);

/** Exercices d'une routine, sans ceux déconseillés pour les fragilités du profil.
 *  Pour le haut du corps, chaque mouvement donne l'exercice de l'étape où tu en es. */
export function routineEx(rid, profile = {}) {
  const r = ROUTINES[rid];
  if (r.ladders) return r.ex.map((k) => LADDERS[k].steps[ladderStep(profile, k)].id);
  return r.ex.filter((e) => !(EXERCISES[e].avoid || []).some((k) => profile[k]));
}

export const SCIATIQUE_AVOID = [
  'Les étirements maintenus des ischio-jambiers (toucher ses pieds jambes tendues, jambe tendue sur une marche) : ils tirent sur le nerf.',
  'Les positions assises jambe tendue et dos enroulé tenues longtemps.',
  'Les flexions du dos répétées ou chargées : crunchs, sit-ups, soulevé de terre lourd, surtout le matin.',
  'Tout exercice qui fait descendre la douleur plus bas dans la jambe : stop immédiat. Une douleur qui remonte vers le bas du dos est au contraire plutôt bon signe.',
];

// ---------------------------------------------------------------------------
// Guide détaillé : où sentir l'effort, erreurs fréquentes, version facile / plus dure,
// recherche vidéo. « easy » est proposé par défaut si tu te déclares débutant en renfo.
const GUIDE = {
  clamshell: {
    feel: 'Sur le côté et l\'arrière de la fesse du dessus.',
    notFeel: 'Devant la hanche ou dans le bas du dos : tu fais basculer le bassin.',
    mistakes: ['Le bassin roule vers l\'arrière quand le genou s\'ouvre.', 'Ouvrir trop grand : un petit mouvement suffit.'],
    easy: { name: 'Clamshell sans élastique', dose: '2 × 10 par côté', how: 'Sans élastique, dos contre un mur pour sentir si le bassin bouge.' },
    hard: { dose: '3 × 20 par côté', how: 'Élastique plus résistant et 3 s de pause genou ouvert.' },
    video: 'clamshell exercice moyen fessier',
  },
  abduction_couche: {
    feel: 'Sur le côté de la hanche, juste sous l\'os du bassin.',
    notFeel: 'Devant de la hanche : ta jambe part vers l\'avant, ramène-la dans l\'axe du corps ou légèrement derrière.',
    mistakes: ['Lever trop haut (au-delà de 30-40°).', 'Rouler le bassin vers l\'arrière.'],
    easy: { dose: '2 × 8 par côté', how: 'Petite amplitude (20 cm), dos contre un mur pour garder l\'alignement.' },
    hard: { dose: '3 × 15 par côté', how: 'Avec un élastique aux chevilles ou un lest léger.' },
    video: 'abduction hanche allongé sur le côté',
  },
  planche_laterale_abd: {
    feel: 'Sur le côté du tronc et dans les deux fesses.',
    notFeel: 'Douleur dans l\'épaule d\'appui : coude bien sous l\'épaule, ou passe à la version facile.',
    mistakes: ['Les hanches s\'affaissent ou les fesses partent en arrière.'],
    easy: { name: 'Planche latérale sur les genoux', dose: '3 × 15 s par côté', how: 'Genoux fléchis au sol, sans lever la jambe : tiens juste la position, corps aligné des genoux à la tête.' },
    hard: { dose: '3 × 12 levées par côté', how: 'Jambes tendues, levées lentes.' },
    video: 'planche latérale abduction jambe',
  },
  pont_unilateral: {
    feel: 'Dans la fesse de la jambe d\'appui (un peu à l\'arrière de la cuisse, c\'est normal).',
    notFeel: 'Bas du dos (tu cambres : serre les abdos) ou crampe à l\'arrière de la cuisse (rapproche le talon des fesses).',
    mistakes: ['Cambrer en haut au lieu de serrer les fesses.', 'Le bassin penche du côté de la jambe levée.'],
    easy: { name: 'Pont fessier deux jambes', dose: '2 × 12', how: 'Les deux pieds au sol, monte en serrant les fesses, 2 s en haut.' },
    hard: { dose: '3 × 12 par côté', how: 'Pied d\'appui sur une marche ou 5 s de pause en haut.' },
    video: 'pont fessier unipodal',
  },
  monster_walk: {
    feel: 'Sur le côté des fesses, qui chauffe vite.',
    notFeel: 'Dans les genoux : garde-les au-dessus des pieds.',
    mistakes: ['Se redresser au fil des pas.', 'Laisser l\'élastique se détendre.'],
    easy: { dose: '2 × 8 pas dans chaque sens', how: 'Élastique au-dessus des genoux (plus facile qu\'aux chevilles), demi-flexion légère.' },
    hard: { dose: '3 × 15 pas dans chaque sens', how: 'Élastique aux pieds et position plus basse.' },
    video: 'monster walk élastique',
  },
  hip_hike: {
    feel: 'Dans la fesse de la jambe d\'appui (côté hanche).',
    notFeel: 'Dans le bas du dos ou la jambe dans le vide : c\'est la hanche d\'appui qui travaille.',
    mistakes: ['Plier le genou d\'appui.', 'Se pencher sur le côté avec le buste.'],
    easy: { dose: '2 × 8 par côté', how: 'Au sol, à côté d\'un mur pour l\'équilibre, petit mouvement.' },
    hard: { dose: '3 × 15 par côté', how: 'Sans appui, 2 s de pause bassin haut.' },
    video: 'hip hike exercice marche',
  },
  step_down: {
    feel: 'Dans la cuisse (devant) et la fesse de la jambe d\'appui.',
    notFeel: 'Douleur devant le genou : prends une marche plus basse.',
    mistakes: ['Le genou rentre vers l\'intérieur.', 'Se laisser tomber au lieu de descendre lentement.'],
    easy: { dose: '2 × 6 par côté', how: 'Marche basse (10 cm), une main au mur.' },
    hard: { dose: '3 × 12 par côté', how: 'Marche plus haute, descente en 3 s.' },
    video: 'step down exercice genou',
  },
  squat_bulgare: {
    feel: 'Cuisse avant et fesse de la jambe avant.',
    notFeel: 'Genou douloureux ou dos : réduis l\'amplitude.',
    mistakes: ['Pied avant trop près de la chaise.', 'Buste qui s\'effondre vers l\'avant.'],
    easy: { name: 'Fente statique', dose: '2 × 6 par côté', how: 'Pieds au sol en position de fente, une main au mur, descends et remonte sans bouger les pieds.' },
    hard: { dose: '3 × 10 par côté', how: 'Avec un haltère ou un sac lesté dans chaque main.' },
    video: 'squat bulgare débutant',
  },
  glissement_sciatique: {
    feel: 'Un léger mouvement ou tiraillement fugace derrière la jambe, qui disparaît dès que tu relâches.',
    notFeel: 'Douleur qui persiste, fourmillements qui augmentent : stop.',
    mistakes: ['Tenir la position : il faut un va-et-vient continu.', 'Aller jusqu\'à la douleur.'],
    easy: { dose: '1 × 8 par côté', how: 'Bouge seulement la jambe (tends, plie), la tête reste neutre.' },
    video: 'glissement neural nerf sciatique assis',
  },
  chat_vache: {
    feel: 'Le dos qui bouge doucement, vertèbre par vertèbre. Agréable.',
    notFeel: 'Douleur en fin de mouvement : réduis l\'amplitude.',
    mistakes: ['Aller vite ou forcer en position creusée.'],
    easy: { dose: '6 cycles', how: 'Petite amplitude, au rythme de la respiration.' },
    video: 'chat vache mobilité dos',
  },
  curl_up_mcgill: {
    feel: 'Une tension des abdos, devant, sous les côtes. Il n\'y a presque pas de mouvement.',
    notFeel: 'Dans la nuque : c\'est le signe que tu tires avec la tête. Garde la tête dans l\'alignement du dos, le cou ne bouge pas.',
    mistakes: [
      'Plier le cou (menton vers la poitrine) : la tête doit rester dans l\'alignement, comme posée sur une balance.',
      'Monter trop haut : 1 à 2 cm suffisent, c\'est la poitrine qui décolle, la tête suit.',
      'Oublier de contracter les abdos avant de monter.',
    ],
    steps: [
      'Avant de bouger, serre les abdos comme si quelqu\'un allait te pousser le ventre (sans rentrer le ventre).',
      'Colle la langue au palais et fixe un point au plafond : ça bloque la nuque.',
      'Décolle la poitrine de 1-2 cm, la tête et la nuque montent avec, d\'un bloc. Respire doucement pendant 10 s.',
    ],
    easy: { name: 'Gainage abdominal allongé', dose: '2 séries de 4 × 8 s', how: 'Allongé sur le dos, une jambe pliée, l\'autre tendue, mains à plat sous le creux du dos. La tête reste posée au sol : contracte seulement les abdos 8 s en respirant normalement. Quand c\'est facile, décolle juste la tête de 1 cm.' },
    hard: { dose: '3 séries de 6 × 10 s', how: 'Coudes décollés du sol pendant le maintien, et grande inspiration en position.' },
    video: 'curl up McGill',
  },
  bird_dog: {
    feel: 'Dans la fesse de la jambe tendue et le long du dos, sans douleur.',
    notFeel: 'Bas du dos qui se creuse : lève moins haut.',
    mistakes: ['Lever la jambe au-dessus de l\'horizontale.', 'Le bassin tourne vers le côté de la jambe levée.'],
    easy: { dose: '2 × 6 par côté', how: 'Seulement la jambe (les deux mains au sol), puis seulement le bras.' },
    hard: { dose: '3 × 10 par côté', how: 'Entre deux maintiens, ramène coude et genou sous le ventre sans les poser.' },
    video: 'bird dog exercice McGill',
  },
  planche_laterale_mcgill: {
    feel: 'Sur le côté du tronc (obliques).',
    notFeel: 'Dans l\'épaule : coude bien sous l\'épaule.',
    mistakes: ['Les hanches tombent.'],
    easy: { dose: '3 × 4 maintiens de 8 s par côté', how: 'Genoux fléchis au sol.' },
    hard: { dose: '3 × 30 s par côté', how: 'Jambes tendues, pieds l\'un devant l\'autre.' },
    video: 'planche latérale genoux McGill',
  },
  dead_bug: {
    feel: 'Les abdos, surtout en bas du ventre.',
    notFeel: 'Le bas du dos qui décolle du sol : réduis l\'amplitude.',
    mistakes: ['Aller vite.', 'Bloquer la respiration.'],
    easy: { dose: '2 × 6 par côté', how: 'Bras au sol : descends seulement un talon vers le sol, genou plié, puis remonte.' },
    hard: { dose: '3 × 10 par côté', how: 'Bras et jambe opposés tendus, très lentement (3 s).' },
    video: 'dead bug exercice débutant',
  },
  piriforme: {
    feel: 'Un étirement dans la fesse.',
    notFeel: 'Douleur qui descend dans la jambe : réduis ou arrête.',
    mistakes: ['Tirer fort sur la jambe.'],
    video: 'étirement piriforme allongé',
  },
  mollets_excentriques: {
    feel: 'Dans le mollet.',
    notFeel: 'Dans le tendon d\'Achille en douleur vive : réduis l\'amplitude.',
    mistakes: ['Descendre vite.'],
    easy: { dose: '2 × 12', how: 'Les deux pieds, au sol, une main au mur.' },
    hard: { dose: '3 × 15 par côté', how: 'Avec un sac à dos lesté.' },
    video: 'mollets excentriques marche',
  },
  fentes_marchees: {
    feel: 'Cuisse avant et fesse.',
    notFeel: 'Genou douloureux.',
    mistakes: ['Genou avant qui dépasse beaucoup les orteils ou rentre vers l\'intérieur.'],
    easy: { dose: '2 × 6 par côté', how: 'Fente statique avec une main au mur, descente partielle.' },
    hard: { dose: '3 × 12 par côté', how: 'Avec haltères.' },
    video: 'fentes avant débutant',
  },
  pont_iso: {
    feel: 'Les fessiers, puis l\'arrière des cuisses quand ça dure.',
    notFeel: 'Le bas du dos : baisse un peu le bassin et serre davantage les fesses. Des crampes à l\'arrière des cuisses : rapproche les pieds des fesses.',
    mistakes: ['Cambrer le dos pour monter plus haut.', 'Bloquer la respiration.', 'Laisser les genoux s\'écarter ou se rapprocher.'],
    easy: { dose: '3 × 20 s', how: 'Bassin à mi-hauteur, pieds bien proches des fesses. Augmente de 5 s par séance.' },
    hard: { name: 'Pont isométrique sur une jambe', dose: '3 × 30 s par côté', how: 'Une jambe tendue en l\'air, bassin bien horizontal (il ne doit pas pencher).' },
    video: 'pont fessier isométrique',
  },
  ischio_iso: {
    feel: 'L\'arrière des cuisses, près du genou et au milieu de la cuisse.',
    notFeel: 'Une douleur qui descend dans la jambe ou des fourmillements : arrête (signal du nerf). Une crampe : relâche, secoue la jambe et appuie moins fort.',
    mistakes: ['Pousser à fond dès la première seconde : monte progressivement en 3 s.', 'Cambrer le dos en montant le bassin.'],
    easy: { dose: '3 × 20 s', how: 'Bassin au sol, appuie seulement à 50 % de ta force. Augmente de 5 s par séance.' },
    hard: { name: 'Ischios isométriques sur une jambe', dose: '3 × 30 s par côté', how: 'Bassin décollé, un seul talon sur la chaise, l\'autre jambe en l\'air.' },
    video: 'isometric hamstring bridge chair',
  },
  planche: {
    feel: 'Les abdos et les fessiers.',
    notFeel: 'Le bas du dos (les hanches tombent) ou les épaules.',
    mistakes: ['Fesses trop hautes ou trop basses.', 'Bloquer la respiration.'],
    easy: { dose: '3 × 20 s', how: 'Genoux au sol, corps aligné des genoux à la tête.' },
    hard: { dose: '3 × 60 s', how: 'Lève un pied à tour de rôle.' },
    video: 'planche abdominale débutant genoux',
  },
  equilibre: {
    feel: 'Dans la cheville, le pied et la fesse.',
    mistakes: ['Genou verrouillé.'],
    easy: { dose: '2 × 20 s par côté', how: 'Une main à côté d\'un mur, prête à rattraper.' },
    hard: { dose: '3 × 30 s par côté', how: 'Yeux fermés ou sur un coussin.' },
    video: 'équilibre unipodal coureur',
  },
  etirement_mollets: { feel: 'Le mollet, sans douleur.', video: 'étirement mollet mur' },
  etirement_quadri: { feel: 'L\'avant de la cuisse.', video: 'étirement quadriceps debout' },
  etirement_flechisseurs: { feel: 'L\'avant de la hanche du genou au sol.', notFeel: 'Le bas du dos : serre davantage la fesse.', video: 'étirement psoas fente basse' },
  etirement_tfl: { feel: 'Le côté de la hanche.', video: 'étirement TFL debout' },
  rouleau_fessiers: { feel: 'Une pression « qui fait du bien » dans la fesse.', notFeel: 'Une douleur vive.', video: 'rouleau massage fessier TFL' },
  act_pont: { feel: 'Les fessiers qui se réveillent.', video: 'pont fessier' },
  act_clamshell: { feel: 'Le côté de la fesse.', video: 'clamshell exercice' },
  act_monster: { feel: 'Le côté des fesses.', video: 'monster walk élastique' },
  extension_couche: { feel: 'Le bas du dos qui s\'extend doucement.', notFeel: 'Douleur qui descend dans la jambe : stop.', video: 'extension McKenzie coudes' },
};
for (const [k, g] of Object.entries(GUIDE)) if (EXERCISES[k]) Object.assign(EXERCISES[k], g);

export const LEVELS = { '-1': 'Version facile', 0: 'Version normale', 1: 'Version plus dure' };

/** Version à afficher selon le niveau choisi pour cet exercice (−1, 0, +1). */
export function variant(id, level = 0) {
  const x = EXERCISES[id];
  // baseHow garde la description du mouvement de base : les versions facile / dure la complètent.
  if (level < 0 && x.easy) return { ...x, ...x.easy, name: x.easy.name || x.name, baseHow: x.how, baseName: x.name, level: -1 };
  if (level > 0 && x.hard) return { ...x, ...x.hard, name: x.hard.name || x.name, baseHow: x.how, baseName: x.name, level: 1 };
  return { ...x, level: 0 };
}
