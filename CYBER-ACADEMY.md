# TSSR Academy · Cyber Academy

La version 3 reprend la branche academie, son catalogue et les clés locales de progression. Le prototype des trois styles reste dans design et ne fait pas partie du site exporté.

La bannière conserve le bleu nuit dans les deux thèmes. Le reste de la page suit le thème du système ou le dernier choix. Pause désactive les mouvements de la bannière. Le réglage système de réduction des animations est respecté au chargement. Les trois cartes affichent le taux de succès aux quiz par domaine. Sans résultat, elles proposent un premier cours.

## Publication et téléphone

Le dossier statique doit être servi depuis HTTPS ou localhost. Pour conserver les anciennes URL, publier à la racine du même site GitHub Pages. Conserver une sauvegarde JSON de progression avant changement. Ne pas publier les sauvegardes personnelles.

Après publication, sur iPhone ouvrir la page avec Safari puis Partager et Sur l’écran d’accueil. Sur Android utiliser Installer l’application ou Ajouter à l’écran d’accueil dans Chrome. L’apparence des raccourcis dépend du système. Une ancienne icône peut rester en cache. Exporter sa progression avant de supprimer une application installée.

Les tests Chromium en vue mobile ne remplacent pas une installation sur appareil physique. Les captures jointes correspondent au thème sombre.

## Mes premiers pas

Le parcours autonome `#/campus/debut` est proposé sur l’accueil et au-dessus du catalogue. Le bouton de reprise du dernier cours reste disponible pour les lecteurs déjà engagés. Six simulations introduisent le clavier, les fichiers, les dossiers, le Wi-Fi, le navigateur et la protection du compte. Aucun message n’est envoyé et aucun fichier réel n’est créé.

Le nombre d’étapes réussies est conservé dans `tssr-campus.basics` et inclus dans la sauvegarde locale. Une étape inachevée recommence à son début. Une fois les six étapes terminées, le parcours peut être rejoué sans effacer les acquis. Ces exercices guidés ne modifient pas les scores des examens.

Le test `test_premiers_pas` couvre le parcours mobile, les indices, les erreurs, le rechargement, le retour arrière, le passage au premier cours et la relecture.
