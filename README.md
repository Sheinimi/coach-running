# Coach Running

Appli web mobile (PWA) qui construit un plan de course à pied adapté aux données de ta montre Garmin,
avec renfo spécifique (syndrome de l'essuie-glace, sciatique), étirements et rappels.

## Ce que fait l'appli
- **Objectif Backyard ultra** : nombre de boucles et temps par boucle visés ; simulations en boucles de 6,7 km
  (départ toutes les heures), côtes en marche active, sortie la veille pour courir sur jambes fatiguées, boucle test
  pendant l'affûtage, fiche du jour J (gestion des boucles, pauses, ravitaillement).
- **Questionnaire** (Réglages → « Refaire le questionnaire ») : objectif et date, volume habituel, plus grosse
  semaine jamais faite, plus longue sortie récente, vrais records, jours de course, nombre de séances dures max,
  autres sports (jours + intensité), priorité (course / équilibre / autres sports), fragilités, rythme de progression.
- **Volume maîtrisé** : départ = ton volume déclaré, progression de 5 à 10 %/semaine selon ton choix, une semaine
  allégée toutes les 4, et un plafond fixé à +20 % au-dessus de ta plus grosse semaine (et +15 km max par rapport au départ).
  S'il y a trop de jours pour le volume visé, des footings sont retirés plutôt que d'ajouter des km.
- **Allures** calculées d'après tes vrais records (méthode de Jack Daniels) ; à défaut, d'après tes entraînements.
- **Autres sports** : pas de fractionné le jour d'une séance intense ni le lendemain, footing de récupération ces
  jours-là, charge totale (tous sports, via intervals.icu) surveillée, renfo coureur remplacé par ta muscu si tu en fais.
- **Semaine chargée** : pour chaque semaine, choisis « Allégée » (−25 %) ou « Très chargée » (−50 %, que de
  l'endurance) ; le plan se recalcule sans rattrapage.
- **Ressenti quotidien** (douleur genou externe, sciatique, fatigue) : douleur ≥ 3/10 → moins d'intensité ;
  ≥ 5/10 → mode protection.
- **Renfo et mobilité** : hanches/essuie-glace, routine dos/sciatique quotidienne, étirements, exercices cochables.
- **Fiche détaillée de chaque séance** : échauffement, éducatifs, corps de séance, récupération, retour au calme,
  avec allure, zone cardiaque (bpm si ta FC max est connue), effort ressenti, terrain (pente et D+ pour les côtes)
  et conseils pour programmer la séance sur la montre. Aussi incluse dans l'export agenda.
- **Retour après séance** : après la synchro, une note sur 10 compare ta séance au plan (distance, allure,
  fréquence cardiaque, nombre et régularité des fractions), avec 1 à 3 conseils. Tu indiques ton ressenti
  (facile → trop dur) ; deux séances « trop dur » en 10 jours font baisser l'intensité.
  Astuce : appuie sur « Tour » à chaque fraction pour une analyse précise des fractionnés.
- **Écran « Aujourd'hui »** : bande des 7 jours (touche un jour pour le voir), la journée dans l'ordre
  (activation, séance, étirements, renfo, routine dos), retour de la dernière séance en tête.
- **Mode guidé** pour le renfo : un exercice à la fois, minuteur, 1 vibration au départ d'un effort et 2 à la fin, écran gardé allumé.
- **Déplacer ou sauter une séance** (bouton ⋯) : jours proposés selon ta semaine, remplacement par
  30 min faciles, « Journée off » (ni course, ni renfo, renfo reporté si possible), et « Fatigué » ou
  « Malade » allègent les jours suivants.
- **Pause** (Réglages ou bouton ⋯) : 1 à 3 semaines ou sans date de fin, sans course ni renfo (routine dos douce
  optionnelle), puis reprise progressive (70 % puis 85 % du volume) ; les semaines de pause ne freinent pas la suite.
- **Haut du corps** (Réglages, puis onglet Exercices) : musculation à la maison sans matériel à acheter, 2 ou 3 séances
  par semaine qui alternent A (pousser, tirer, épaules, haut du dos) et B (pousser, tirer, biceps, triceps). Chaque
  mouvement suit une échelle d'étapes (des pompes au mur aux pompes pieds surélevés) : 2 séances « Réussi » font
  passer à l'étape suivante, « Trop facile » / « Trop dur » ajustent tout de suite. Placées les jours sans course ni
  autre renfo, jamais deux jours de suite ni pendant une pause ; exercices compatibles sciatique.
- **Test de fumée** : `node tests/fumee.mjs` (moteur du plan, `tests/moteur.mjs` pour la reprise sciatique, le haut du corps et les doses, cache hors ligne, onglets en clair et en sombre).
- **Courbe de gêne** (Stats) : sciatique et genou sur 4 ou 12 semaines, gêne qui descend dans la jambe, jours de
  course, périodes de pause et de reprise ; moyenne et tendance de la semaine, tableau des relevés, et résumé texte à
  envoyer à son kiné ou ostéo.
- **Sauvegarde** (Réglages) : export de toutes les données dans un fichier .json (feuille de partage sur téléphone),
  restauration sur un autre appareil, rappel discret si aucune sauvegarde depuis 30 jours. La clé intervals.icu n'est
  jamais dans le fichier.
- **Reprise sciatique** (Réglages) : le renfo dos / sciatique passe au premier plan et la course reprend selon la gêne
  notée chaque jour (intensité + « ça descend dans la jambe ? »). Niveau 1 « Apaiser » : marche et routine « Dos apaisé »,
  sans course. Niveau 2 « Renforcer et recourir » : footings très lents de 20 min, +5 min tous les 2 footings bien
  tolérés (≥ 15 min courues, gêne « Aucune » ou « Légère » notée le lendemain ; sans relevé, pas de progression ;
  jusqu'à 40 min), routine dos quotidienne et renfo de reprise 3 fois par semaine. Gêne forte ou sous le
  genou → niveau 1 automatique ; l'appli propose de passer au niveau 2, puis de revenir au plan normal (70 % puis 85 %).
- **Progression réelle** : le plan part de la date où tu as rempli le questionnaire. Chaque semaine, le volume
  progresse si tu as couru au moins 80 % du prévu, reste stable entre 50 et 80 %, baisse un peu en dessous.
- **Synchro automatique** à l'ouverture de l'appli (si la dernière date de plus de 10 min), avec l'heure de la
  dernière synchro dans l'en-tête.
- **Progression** (onglet Stats) : km de la semaine, séances et routines faites, courbe de ta forme.
- **Rappels** : export `.ics` vers ton agenda (le plus fiable) + notification quotidienne. Sur Android avec
  Chrome, appli installée, elle peut aussi arriver appli fermée : Chrome réveille l'appli de temps en temps,
  mais choisit lui-même le moment.
- **Notifications ntfy** (Réglages → Rappels, appli Android gratuite *ntfy*) : à chaque ouverture, l'appli programme
  sur ntfy.sh les rappels des 3 prochains jours (limite du service gratuit) : le matin à l'heure choisie, et le soir
  si la journée n'est pas cochée (annulé dès qu'elle l'est). Les textes sont neutres, rien sur la santé. Le sujet est
  tiré au hasard sur le téléphone et sert de mot de passe. Sans ouverture pendant 3 jours, un dernier rappel le signale.
- **Pas de zéro** : sauter une séance sans raison propose d'abord une version courte (15 min faciles, ou 1 série de
  chaque exercice, ≈ 8 min). Pour sauter quand même, il faut écrire « je sèche ». Un haut du corps séché revient une
  seule fois, le premier jour libre sans haut du corps la veille ni le lendemain. Aujourd'hui affiche les séances
  séchées du mois et les semaines complètes d'affilée. Jamais rien ne compte un jour de douleur, de maladie, de pause,
  ou si la gêne notée (sciatique ou genou) est « Gênante » ou plus, ce jour-là ou la veille.
- **« Pourquoi ce plan ? »** (onglet Stats) explique d'où viennent le volume de départ, le plafond et les allures.

Tout est stocké dans le navigateur (localStorage). Il n'y a pas de serveur.

## Mise en ligne (GitHub Pages, gratuit)
1. Crée un dépôt GitHub et pousse-y ce dossier.
2. Dans *Settings → Pages*, choisis la branche `main` et le dossier `/ (root)`.
3. L'appli est servie sur `https://<ton-pseudo>.github.io/<depot>/`.

Pour tester sur ton ordinateur : `python3 -m http.server 8000`, puis ouvre http://localhost:8000.

## Connexion à ta montre Garmin (via intervals.icu, gratuit)
L'API Strava est devenue payante en 2026, et Garmin ne propose pas d'API aux particuliers. L'appli passe donc
par [intervals.icu](https://intervals.icu), qui récupère automatiquement tes activités Garmin.

1. Crée un compte gratuit sur intervals.icu et relie Garmin Connect (*Settings → Connections → Garmin*).
2. Dans intervals.icu : *Settings → Developer Settings*, génère une **clé API**.
3. Dans l'appli : *Réglages*, colle la clé puis « Tester et connecter ».
4. Sur le téléphone, ouvre l'URL puis « Ajouter à l'écran d'accueil ».

### Sécurité
- La clé n'est **jamais** dans le code ni dans le dépôt : tu la saisis dans l'appli, elle est stockée
  uniquement dans le navigateur de ton appareil et envoyée seulement à intervals.icu (en HTTPS).
- La page interdit tout autre script ou destination réseau (Content-Security-Policy) et échappe tous les
  textes affichés.
- La clé donne accès à ton compte intervals.icu : ne la partage pas. En cas de doute (téléphone perdu…),
  régénère-la dans intervals.icu, l'ancienne cesse alors de fonctionner.
- « Déconnecter » efface la clé et les données de l'appareil.

## Avertissement
Les exercices sont des bases classiques de prévention et ne remplacent pas un kiné ou un médecin.
Consulte si la douleur sciatique descend sous le genou, s'accompagne d'engourdissement ou de perte de force,
ou si la douleur au genou persiste malgré l'allègement.
