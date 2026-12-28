// Haut du corps à la maison : une échelle de progression par mouvement, du plus facile au plus dur.
// Sans matériel à acheter : mur, plan de travail, chaise, cadre de porte, bouteilles d'eau, sac à dos lesté.
// Compatible sciatique : pas de position qui tend le nerf (jambes tendues hanches pliées),
// les charges au-dessus de la tête se font assis, dos appuyé, et on soulève le sac du sol en pliant les genoux.

const REPS = '3 × 8-12';
const REST = 60; // récupération entre deux séries, en secondes
const RULE = 'Commence à 8 répétitions propres par série et ajoute-en 1 par série à chaque séance. Quand tu fais 3 × 12 propres, touche « Réussi ».';

export const LADDERS = {
  push: {
    name: 'Pousser', muscles: 'pectoraux, avant des épaules, triceps', icon: '🤸',
    steps: [
      { id: 'up_push_0', name: 'Pompes au mur', how: 'Debout face à un mur, mains posées à hauteur et largeur d\'épaules, pieds reculés d\'un grand pas. Corps droit et gainé de la tête aux talons, descends la poitrine vers le mur en pliant les coudes, puis repousse.', video: 'pompes au mur débutant' },
      { id: 'up_push_1', name: 'Pompes sur plan de travail', how: 'Mains sur le bord d\'un plan de travail ou d\'une table lourde (hauteur des hanches), pieds reculés jusqu\'à ce que le corps soit bien incliné. Même mouvement qu\'au mur : la poitrine descend vers le bord, le corps reste droit.', video: 'pompes inclinées table débutant' },
      { id: 'up_push_2', name: 'Pompes sur une chaise', how: 'Mains sur l\'assise d\'une chaise calée contre un mur (elle ne doit pas pouvoir glisser), ou sur la 3e marche d\'un escalier. Corps en planche, poitrine vers l\'assise.', video: 'pompes inclinées chaise' },
      { id: 'up_push_3', name: 'Pompes sur les genoux', how: 'Au sol, genoux sur un coussin, mains un peu plus larges que les épaules. Ligne droite des genoux à la tête : les fesses ne restent pas en l\'air. Descends la poitrine jusqu\'à un poing du sol.', video: 'pompes sur les genoux bonne technique' },
      { id: 'up_push_4', name: 'Pompes négatives', dose: '3 × 5', how: 'En position de pompe complète (sur les pieds), descends le plus lentement possible, en 3 à 5 secondes, jusqu\'au sol. Pose les genoux pour remonter, et recommence. C\'est la descente qui construit la force de la vraie pompe.', video: 'pompes négatives débutant' },
      { id: 'up_push_5', name: 'Pompes complètes', dose: '3 × 5-10', how: 'Sur les pieds, mains sous les épaules, corps gainé. Descends jusqu\'à un poing du sol, remonte sans casser le bassin. Commence à 5 par série.', rule: 'Commence à 5 répétitions propres par série et ajoute-en 1 par série à chaque séance. Quand tu fais 3 × 10, touche « Réussi ».', video: 'pompe parfaite technique' },
      { id: 'up_push_6', name: 'Pompes pieds surélevés', how: 'Pieds sur une chaise ou une marche, mains au sol. Plus les pieds sont hauts, plus le haut des pectoraux et les épaules travaillent. Garde le ventre serré pour ne pas creuser le bas du dos.', video: 'pompes pieds surélevés' },
    ],
    feel: 'Les pectoraux, l\'avant des épaules et l\'arrière des bras.',
    notFeel: 'Le bas du dos qui se creuse : serre les fesses et le ventre, ou reviens à l\'étape d\'avant.',
    mistakes: ['Les coudes écartés à 90°, en croix : garde-les à environ 45° du corps.', 'Le bassin qui tombe ou les fesses en l\'air : le corps reste une planche.', 'La tête qui avance vers le support : c\'est la poitrine qui y va.'],
  },
  pull: {
    name: 'Tirer', muscles: 'dos, arrière des épaules, biceps', icon: '🚣',
    steps: [
      { id: 'up_pull_0', name: 'Tirage au cadre de porte', how: 'Face au montant d\'une porte ouverte, attrape-le à deux mains à hauteur de poitrine, une main au-dessus de l\'autre. Pieds de part et d\'autre du montant, à 20-30 cm de sa base : penche-toi en arrière bras tendus, corps droit, puis ramène la poitrine vers le montant en serrant les omoplates. Plus tes pieds sont près de la base du montant, plus tu es penché et plus c\'est dur.', video: 'door frame row' },
      { id: 'up_pull_1', name: 'Tirage au cadre de porte, plus penché', how: 'Même mouvement, pieds collés à la base du montant pour que le corps soit nettement incliné. Monte et descends lentement, sans à-coup, et garde le corps droit des chevilles aux épaules.', video: 'door frame row' },
      { id: 'up_pull_2', name: 'Rowing un bras avec sac à dos', dose: '3 × 8-12 par côté', how: 'Sac à dos chargé de 3 à 5 kg (livres, bouteilles). Une main et un genou appuyés sur une chaise ou le bord du lit, dos plat comme une table. Tire le sac vers la hanche en gardant le coude près du corps, puis redescends lentement.', video: 'rowing un bras haltère appui banc' },
      { id: 'up_pull_3', name: 'Rowing un bras, sac lourd', dose: '3 × 8-12 par côté', how: 'Même mouvement avec 6 à 10 kg dans le sac. Le dos reste plat et immobile : seul le bras bouge. Pour prendre le sac au sol, plie les genoux, ne te penche pas dos rond.', video: 'rowing un bras haltère appui banc' },
      { id: 'up_pull_4', name: 'Rowing inversé sous une table, genoux pliés', how: 'Allongé sous une table très solide (bois massif, ni pliante ni en verre : teste-la d\'abord en tirant fort dessus). Mains au bord, talons au sol, genoux pliés. Tire la poitrine vers le bord en gardant le corps droit des genoux aux épaules.', video: 'rowing inversé sous une table' },
      { id: 'up_pull_5', name: 'Rowing inversé sous une table, jambes tendues', how: 'Même mouvement, jambes tendues et talons au sol. Le corps reste gainé comme une planche du début à la fin. Garde-le seulement s\'il ne réveille pas ta gêne à l\'arrière de la jambe ; sinon, reste genoux pliés et ralentis la descente.', caution: true, video: 'rowing inversé sous une table' },
    ],
    feel: 'Entre les omoplates, sur les côtés du dos, et un peu dans les biceps.',
    notFeel: 'Le bas du dos ou la nuque : garde le corps droit et la tête dans l\'alignement.',
    mistakes: ['Tirer avec les bras seulement : commence chaque répétition en serrant les omoplates.', 'Hausser les épaules vers les oreilles.', 'Se laisser retomber : la descente est lente, 2 secondes.'],
  },
  shoulders: {
    name: 'Épaules', muscles: 'deltoïdes, haut du dos', icon: '🙆',
    steps: [
      { id: 'up_sho_0', name: 'Élévations latérales assis, bouteilles 0,5 L', dose: '3 × 10-15', how: 'Assis sur une chaise, dos appuyé au dossier, une petite bouteille pleine dans chaque main, bras le long du corps, coudes très légèrement pliés. Monte les bras sur les côtés jusqu\'à hauteur d\'épaules (pas plus haut), comme pour faire un « T », puis redescends en 2 secondes. Les épaules restent basses, loin des oreilles.', video: 'élévations latérales assis débutant' },
      { id: 'up_sho_1', name: 'Développé assis, bouteilles 1,5 L', how: 'Assis sur une chaise, dos bien appuyé au dossier, une bouteille pleine dans chaque main à hauteur d\'épaules. Pousse vers le plafond jusqu\'à bras presque tendus, puis redescends lentement. Le bas du dos ne se cambre pas.', video: 'développé épaules assis haltères' },
      { id: 'up_sho_2', name: 'Développé assis, 2-3 kg par main', how: 'Assis sur une chaise, dos bien appuyé au dossier, une bouteille de 2 L ou un petit sac de 2 à 3 kg dans chaque main, à hauteur d\'épaules. Pousse vers le plafond jusqu\'à bras presque tendus, puis redescends lentement. Toujours assis, dos appuyé : avec ta sciatique, pas de charge au-dessus de la tête debout.', video: 'développé épaules assis haltères' },
      { id: 'up_sho_3', name: 'Développé assis un bras, 4-5 kg', dose: '3 × 8-12 par côté', how: 'Assis sur une chaise, dos appuyé, un bidon de 5 L ou un sac à dos léger tenu par la poignée à hauteur d\'épaule. Pousse vers le plafond jusqu\'à bras presque tendu, redescends lentement. L\'autre main posée sur le ventre vérifie qu\'il reste serré et que le dos ne se cambre pas.', video: 'développé un bras assis' },
      { id: 'up_sho_4', name: 'Développé assis lent, 4-5 kg', dose: '3 × 8-12 par côté', how: 'Assis sur une chaise, dos appuyé, un bidon de 5 L ou un sac à dos léger tenu par la poignée à hauteur d\'épaule. Pousse vers le plafond en 3 secondes, redescends en 3 secondes, l\'autre main sur le ventre. Plus lent = plus de travail sans charger davantage le dos.', video: 'développé un bras assis' },
    ],
    feel: 'Le dessus et l\'avant des épaules.',
    notFeel: 'Un pincement dans l\'épaule : réduis l\'amplitude, ne monte pas les bras plus haut que ce qui est confortable.',
    mistakes: ['Cambrer le bas du dos pour pousser : garde-le collé au dossier.', 'Hausser les épaules vers les oreilles.', 'Descendre trop vite.'],
  },
  posture: {
    name: 'Haut du dos', muscles: 'trapèzes moyens et bas, arrière des épaules (posture)', icon: '🧍',
    steps: [
      { id: 'up_pos_0', name: '« T » à plat ventre', dose: '3 × 10', how: 'Allongé sur le ventre, front posé sur une serviette pliée, bras en croix, pouces vers le plafond. Décolle les bras de quelques centimètres en serrant les omoplates, tiens 2 secondes, repose.', video: 'prone T raise' },
      { id: 'up_pos_1', name: '« Y » et « T » à plat ventre', dose: '3 × 10', how: 'Même position. Alterne : une répétition bras en « Y » (au-dessus de la tête, en diagonale), une en « T » (en croix). Pouces vers le plafond, 2 secondes en haut.', video: 'prone Y T raise' },
      { id: 'up_pos_2', name: '« Y-T-W » à plat ventre', dose: '3 × 8', how: 'Enchaîne Y, puis T, puis W (coudes pliés, que tu ramènes vers les côtes en serrant les omoplates) : 1 répétition = les 3 lettres.', video: 'prone Y T W' },
      { id: 'up_pos_3', name: '« Y-T-W » avec bouteilles 0,5 L', dose: '3 × 8', how: 'Même enchaînement avec une petite bouteille d\'eau dans chaque main. Lentement : c\'est un exercice de précision, pas de force.', video: 'prone Y T W dumbbells' },
    ],
    feel: 'Entre et sous les omoplates.',
    notFeel: 'Le bas du dos ou la nuque : ne lève que les bras, le buste et la tête restent posés. Si la position à plat ventre réveille ta gêne, glisse un coussin sous le ventre.',
    mistakes: ['Relever la tête pour regarder devant.', 'Hausser les épaules.', 'Faire de grands mouvements rapides : quelques centimètres suffisent.'],
    caution: true,
  },
  biceps: {
    name: 'Biceps', muscles: 'avant des bras', icon: '💪',
    steps: [
      { id: 'up_bic_0', name: 'Curl avec bouteilles 1,5 L', how: 'Debout ou assis, une bouteille pleine dans chaque main, bras le long du corps. Plie les coudes pour monter les bouteilles vers les épaules, coudes collés aux côtes, puis redescends en 2 secondes.', video: 'curl biceps débutant maison' },
      { id: 'up_bic_1', name: 'Curl avec sac à dos, 4-5 kg', how: 'Sac à dos chargé tenu par les bretelles à deux mains, paumes vers le haut. Même mouvement, sans balancer le buste.', video: 'curl biceps sac à dos' },
      { id: 'up_bic_2', name: 'Curl un bras, 5 kg', dose: '3 × 8-12 par côté', how: 'Un bidon de 5 L ou le sac tenu par la poignée, un bras à la fois, assis, le coude posé contre l\'intérieur de la cuisse (curl concentré).', video: 'curl concentré' },
      { id: 'up_bic_3', name: 'Curl un bras lent, 5-8 kg', dose: '3 × 8-12 par côté', how: 'Même position, 3 secondes pour redescendre. Ajoute du poids dans le sac quand 3 × 12 deviennent faciles.', video: 'curl concentré' },
    ],
    feel: 'L\'avant du bras.',
    notFeel: 'Le bas du dos : tu balances le buste, prends moins lourd.',
    mistakes: ['Balancer le corps pour monter la charge.', 'Les coudes qui avancent.', 'Lâcher la descente.'],
  },
  triceps: {
    name: 'Triceps', muscles: 'arrière des bras', icon: '🦾',
    steps: [
      { id: 'up_tri_0', name: 'Extension triceps assis, bouteille 1,5 L', how: 'Assis, dos appuyé, une bouteille tenue à deux mains au-dessus de la tête. Plie les coudes pour descendre la bouteille derrière la tête, coudes pointés vers le plafond, puis tends les bras.', video: 'extension triceps assis haltère' },
      { id: 'up_tri_1', name: 'Pompes serrées sur plan de travail', how: 'Comme les pompes sur plan de travail, mais mains rapprochées (largeur des épaules ou moins) et coudes qui frôlent les côtes en descendant.', video: 'pompes serrées inclinées' },
      { id: 'up_tri_2', name: 'Dips sur chaise, genoux pliés', dose: '3 × 6-10', how: 'Dos à une chaise calée contre un mur, mains sur le bord de l\'assise, doigts vers l\'avant, pieds à plat et genoux pliés à 90°. Descends en pliant les coudes jusqu\'à 90° maximum, pas plus bas, puis remonte. Les épaules restent loin des oreilles.', rule: 'Commence à 6 par série et ajoute-en 1 par série à chaque séance. Quand tu fais 3 × 10, touche « Réussi ».', video: 'dips chaise genoux pliés' },
      { id: 'up_tri_3', name: 'Pompes serrées sur les genoux', how: 'Pompes sur les genoux, mains sous les épaules et coudes le long du corps. La poitrine descend entre les mains.', video: 'pompes serrées genoux' },
      { id: 'up_tri_4', name: 'Pompes serrées complètes', dose: '3 × 5-10', how: 'Sur les pieds, mains sous les épaules, coudes collés aux côtes. Plus dur que la pompe classique : n\'y passe qu\'une fois les pompes complètes maîtrisées.', rule: 'Commence à 5 par série, ajoute-en 1 par série à chaque séance. Quand tu fais 3 × 10, touche « Réussi ».', video: 'pompes diamant' },
    ],
    feel: 'L\'arrière des bras.',
    notFeel: 'L\'avant de l\'épaule (dips) : réduis l\'amplitude ou reviens à l\'étape d\'avant.',
    mistakes: ['Écarter les coudes.', 'Descendre trop bas sur les dips.', 'Hausser les épaules.'],
  },
};

/** Exercices de chaque étape, au même format que les autres exercices de l'appli. */
export const UPPER_EX = Object.fromEntries(Object.entries(LADDERS).flatMap(([key, L]) => L.steps.map((st, i) => [st.id, {
  name: st.name,
  dose: st.dose || REPS,
  how: st.how,
  tip: st.rule || RULE,
  feel: L.feel, notFeel: L.notFeel, mistakes: L.mistakes, video: st.video,
  caution: st.caution || L.caution || false,
  rest: REST,
  ladder: key, step: i,
}])));

/** Étape en cours d'un mouvement (0 par défaut, bornée à l'échelle). */
export function ladderStep(profile, key) {
  const n = LADDERS[key].steps.length;
  const i = Number(profile?.upper?.steps?.[key]?.i) || 0;
  return Math.max(0, Math.min(n - 1, i));
}
