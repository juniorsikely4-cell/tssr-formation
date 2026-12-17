# TSSR Academy · Cyber Academy

La version 3 reprend la branche academie, son catalogue et les clés locales de progression. Le prototype des trois styles reste dans design et ne fait pas partie du site exporté.

La bannière conserve le bleu nuit dans les deux thèmes. Le reste de la page suit le thème du système ou le dernier choix. Pause désactive les mouvements de la bannière. Le réglage système de réduction des animations est respecté au chargement. Les trois cartes affichent le taux de succès aux quiz par domaine. Sans résultat, elles proposent un premier cours.

## Publication et téléphone

Le dossier statique doit être servi depuis HTTPS ou localhost. Pour conserver les anciennes URL, publier à la racine du même site GitHub Pages. Conserver une sauvegarde JSON de progression avant changement. Ne pas publier les sauvegardes personnelles.

Après publication, sur iPhone ouvrir la page avec Safari puis Partager et Sur l’écran d’accueil. Sur Android utiliser Installer l’application ou Ajouter à l’écran d’accueil dans Chrome. L’apparence des raccourcis dépend du système. Une ancienne icône peut rester en cache. Exporter sa progression avant de supprimer une application installée.

Les tests Chromium en vue mobile ne remplacent pas une installation sur appareil physique. Les captures jointes correspondent au thème sombre.

## Mes premiers pas

Le parcours `#/campus/debut` comprend 60 simulations réparties en dix thèmes. Le menu « Choisir une simulation » permet de les ouvrir dans le désordre. Chaque réussite compte une fois. La suite propose la prochaine simulation non réussie. Après les 60, un lien ouvre les missions en entreprise.

Les six exercices initiaux restent dans `static/campus.js`. Les 54 autres sont décrits dans `static/simulations.js`. Chaque scénario guide une suite de gestes. Le préfixe > désigne une saisie à reproduire. Le navigateur compare le texte aux réponses du scénario sans exécuter de commande. Les sorties sont préparées pour le cas illustré. Les autres commandes, variantes de syntaxe et ordres pourtant possibles sur du vrai matériel ne sont pas tous reconnus. Aucun accès à une machine réelle, aucun mot de passe demandé.

La sauvegarde locale tssr-campus conserve la liste passed des simulations réussies et l’index resume. Les anciennes sauvegardes contenant seulement basics conservent leurs premières étapes. Un exercice interrompu reprend au premier geste. Le score des examens est indépendant.

Les tests mobiles test_premiers_pas et test_simulations_systemes_reseaux couvrent les 60 simulations, la reprise, les saisies incorrectes, la navigation libre et la migration. Pour modifier le catalogue, conserver les index enregistrés et vérifier la répartition des thèmes.
