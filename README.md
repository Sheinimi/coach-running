# Coach Running

Appli web mobile (PWA) qui construit un plan de course à pied adapté à tes données Strava,
avec renfo spécifique (syndrome de l'essuie-glace, sciatique), étirements et rappels.

## Ce que fait l'appli
- **Analyse Strava** (120 derniers jours) : volume/semaine, sortie la plus longue, charge 7 j vs moyenne 28 j,
  estimation de la forme (VDOT de Daniels), puis tes allures d'entraînement et des temps estimés.
- **Plan adaptatif** jusqu'à ta course (5 km → marathon) : foncier → développement → spécifique → affûtage,
  +7 %/semaine maximum, une semaine d'allègement toutes les 4, sortie longue +2 km/semaine maximum.
- **Auto-ajustement** chaque jour selon ton ressenti (douleur genou externe, sciatique, fatigue) et ta charge :
  douleur ≥ 3/10 → moins d'intensité ; ≥ 5/10 → mode protection (volume −40 %, pas de fractionné, plus de renfo).
- **Renfo et mobilité** placés dans la semaine : hanches/essuie-glace 3×/sem (jamais la veille d'une séance dure),
  routine dos/sciatique courte chaque jour, étirements après chaque sortie, renfo coureur. Exercices cochables
  avec explications.
- **Rappels** : export `.ics` vers Google Agenda / Apple Calendrier (un rappel par jour à l'heure choisie),
  plus des notifications quand l'appli est ouverte.

Tout est stocké dans le navigateur (localStorage). Il n'y a pas de serveur.

## Mise en ligne (GitHub Pages, gratuit)
1. Crée un dépôt GitHub et pousse-y ce dossier.
2. Dans *Settings → Pages*, choisis la branche `main` et le dossier `/ (root)`.
3. L'appli est servie sur `https://<ton-pseudo>.github.io/<depot>/`.

Pour tester sur ton ordinateur : `python3 -m http.server 8000`, puis ouvre http://localhost:8000.

## Connexion à Strava
1. Va sur https://www.strava.com/settings/api et crée une application.
   - *Authorization Callback Domain* : `<ton-pseudo>.github.io` (ou `localhost` pour tester en local).
2. Dans l'appli : *Réglages → Strava*, colle le **Client ID** et le **Client Secret**, puis « Se connecter ».
3. Sur le téléphone, ouvre l'URL puis « Ajouter à l'écran d'accueil » pour l'installer comme une appli.

Le Client Secret reste sur ton appareil. C'est acceptable pour une appli personnelle, mais ne partage pas
l'appli configurée.

## Avertissement
Les exercices sont des bases classiques de prévention et ne remplacent pas un kiné ou un médecin.
Consulte si la douleur sciatique descend sous le genou, s'accompagne d'engourdissement ou de perte de force,
ou si la douleur au genou persiste malgré l'allègement.
