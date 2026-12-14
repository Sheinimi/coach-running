// Bibliothèque d'exercices et routines.
// Ces routines sont des bases classiques de prévention ; elles ne remplacent pas l'avis
// d'un kiné ou d'un médecin, surtout en cas de douleur qui irradie, d'engourdissement ou de faiblesse.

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
  core: {
    name: 'Renfo coureur',
    duration: '20 min',
    icon: '💪',
    when: 'Après ton footing ou plus tard dans la journée, jamais juste avant une séance. Un jour de repos, quand tu veux.',
    ex: ['mollets_excentriques', 'fentes_marchees', 'squat_bulgare', 'planche', 'dead_bug', 'equilibre'],
  },
};

/** Exercices d'une routine, sans ceux déconseillés pour les fragilités du profil. */
export function routineEx(rid, profile = {}) {
  return ROUTINES[rid].ex.filter((e) => !(EXERCISES[e].avoid || []).some((k) => profile[k]));
}

export const SCIATIQUE_AVOID = [
  'Les étirements maintenus des ischio-jambiers (toucher ses pieds jambes tendues, jambe tendue sur une marche) : ils tirent sur le nerf.',
  'Les positions assises jambe tendue et dos enroulé tenues longtemps.',
  'Les flexions du dos répétées ou chargées : crunchs, sit-ups, soulevé de terre lourd, surtout le matin.',
  'Tout exercice qui fait descendre la douleur plus bas dans la jambe : stop immédiat. Une douleur qui remonte vers le bas du dos est au contraire plutôt bon signe.',
];
