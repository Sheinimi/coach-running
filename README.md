# Coach Running

Appli web mobile (PWA) qui construit un plan de course à pied adapté aux données de ta montre Garmin,
avec renfo spécifique (syndrome de l'essuie-glace, sciatique), étirements et rappels.

## Ce que fait l'appli
- **Analyse de tes courses** (120 derniers jours) : volume/semaine, sortie la plus longue, charge 7 j vs moyenne 28 j,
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
