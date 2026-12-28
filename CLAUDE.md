# Coach Running

Appli web installable, sans dépendance ni compilation, utilisée surtout sur téléphone Android. Données dans `localStorage`, activités lues depuis intervals.icu.

- `js/plan.js` : moteur du plan (pur, testable avec Node). `js/app.js` : écrans et état. `js/exercises.js` et `js/guide.js` : renfo et mode guidé.
- `main` est servie par GitHub Pages : **tout push sur `main` est une mise en ligne immédiate**.
- Dépôt public : aucune clé, aucune donnée de santé ou d'activité réelle, même dans un test.

## À chaque changement
1. `node tests/fumee.mjs` (3 s) : plan pour chaque objectif, fichiers hors ligne, les 5 onglets en clair et en sombre. Pour les captures : `--captures <dossier>`.
2. Augmenter `CACHE` dans `sw.js`. Un nouveau fichier `js/` va aussi dans `ASSETS`.
3. Un nouveau champ de `profile` a une valeur par défaut : les profils déjà enregistrés sur le téléphone doivent continuer à marcher.
4. Mettre le README à jour si l'usage change.
5. Rappeler dans la réponse de fermer puis rouvrir l'appli.

## Pièges connus
- Mode sombre : vérifier le contraste des choix sélectionnés.
- Chaque variante d'exercice décrit le mouvement en entier, jamais « même position » : en mode guidé, on ne voit pas la version de base.
- Un minuteur a un temps de mise en place, un signal de début et un signal de fin perceptibles sans regarder l'écran.
- Conseils de santé : rester prudent, ne pas ajouter d'exercice listé dans `SCIATIQUE_AVOID`.
